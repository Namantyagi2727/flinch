// testerStart {briefId, testerId, tier, camera} -> {sessionId, completed, formats: [{id, name, shots, cta}]}
// Public (tester's phone). One session per tester id per brief; the same random format order comes back on refresh.
import { createClientFromRequest } from "npm:@base44/sdk";
import { byId, isId, json, readBody, where, type Rec } from "../../shared/http.ts";
import { latestPerKey } from "../../shared/study.ts";

Deno.serve(async (req: Request) => {
  try {
    const body = await readBody(req);
    if (!body || !isId(body.briefId) || !isId(body.testerId)) return json({ error: "briefId and testerId are required" }, 400);
    const tier = body.tier === "phone_watch" ? "phone_watch" : "phone";
    const db = createClientFromRequest(req).asServiceRole.entities;
    const brief = await byId(db.Brief, body.briefId).catch(() => null);
    if (!brief) return json({ error: "test not found" }, 404);
    if (brief.status !== "testing") return json({ error: "this test is not open to testers" }, 409);

    const all = await where(db.Format, { briefId: brief.id });
    const formats = latestPerKey(all);
    if (formats.length === 0) return json({ error: "this test has no formats yet" }, 409);

    // A phone may take the test more than once, so this tester can have several sessions: work from the
    // newest. Each pass is its own Session row with the SAME testerId, which is what lets the dashboard
    // report people and passes as the different numbers they are, instead of counting one person as many.
    // A repeat pass only ever starts when the phone asks for one; a refresh still resumes where it left off.
    const mine = (await where(db.Session, { briefId: brief.id })).filter((s) => s.testerId === body.testerId);
    mine.sort((a, b) => String(b.created_date ?? "").localeCompare(String(a.created_date ?? "")));
    let session: Rec | undefined = mine[0];
    if (body.again === true && session?.completed === true) session = undefined;
    const ids = formats.map((f) => f.id);
    if (!session || !(session.formatOrder ?? []).every((id: string) => ids.includes(id)) || (session.formatOrder ?? []).length !== ids.length) {
      const order = [...ids];
      for (let i = order.length - 1; i > 0; i--) {
        const j = crypto.getRandomValues(new Uint32Array(1))[0] % (i + 1);
        [order[i], order[j]] = [order[j], order[i]];
      }
      session = session
        ? await db.Session.update(session.id, { formatOrder: order, completed: false, tier, camera: body.camera === true })
        : await db.Session.create({ briefId: brief.id, testerId: body.testerId, tier, formatOrder: order, camera: body.camera === true, completed: false });
    } else if (!session.completed) {
      await db.Session.update(session.id, { tier, camera: body.camera === true });
    }
    const ordered = (session!.formatOrder as string[]).map((id) => formats.find((f) => f.id === id)!).map((f) => ({ id: f.id, name: f.name, shots: f.shots, cta: f.cta }));
    // A tester who refreshed mid-way resumes at the first format they haven't sent yet.
    const sent = (await where(db.Signal, { sessionId: session!.id })).map((s) => String(s.formatId));
    let completed = session!.completed === true;
    if (!completed && ordered.every((f) => sent.includes(f.id))) {
      await db.Session.update(session!.id, { completed: true });
      completed = true;
    }
    return json({ sessionId: session!.id, completed, formats: ordered, sent });
  } catch (e) {
    return json({ error: `testerStart failed: ${(e as Error).message}` }, 500);
  }
});
