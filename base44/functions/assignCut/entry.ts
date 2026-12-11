// assignCut {studyId, deviceKey} -> {sessionId, cutId, cutVersion, shotUrls, caption}
// Sticky: a device that already has a session in this study gets the same session and cut back.
import { createClientFromRequest } from "npm:@base44/sdk";
import { chooseCut } from "../../shared/assign.ts";
import { byId, isId, json, readBody, where, type Rec } from "../../shared/http.ts";

const ROUND_BY_PHASE: Record<string, 1 | 2> = { round1: 1, retest: 2 };

Deno.serve(async (req: Request) => {
  try {
    const body = await readBody(req);
    if (!body || !isId(body.studyId) || !isId(body.deviceKey)) {
      return json({ error: "studyId and deviceKey are required" }, 400);
    }
    const { studyId, deviceKey } = body as { studyId: string; deviceKey: string };
    const db = createClientFromRequest(req).asServiceRole.entities;

    const study = await byId(db.Study, studyId);
    if (!study) return json({ error: "study not found" }, 404);
    const round = ROUND_BY_PHASE[study.phase];
    if (!round) return json({ error: "study is not collecting viewers" }, 400);

    const [sessions, cuts] = await Promise.all([
      where(db.ViewerSession, { studyId }),
      where(db.Cut, { studyId }),
    ]);
    // Round 1 cuts are the two competing openings (creator and client), not editor cuts.
    const round1CutIds = cuts.filter((c) => c.origin === "creator" || c.origin === "client").map((c) => c.id);

    const choice = chooseCut({
      round,
      deviceKey,
      existing: sessions.map((s) => ({ deviceKey: s.deviceKey, cutId: s.cutId, round: s.round })),
      round1CutIds,
      originalCutId: study.originalCutId ?? null,
      thirdCutId: study.thirdCutId ?? null,
    });
    if ("error" in choice) return json({ error: choice.error }, 409);

    const cut = cuts.find((c) => c.id === choice.cutId);
    if (!cut) return json({ error: "cut not found" }, 404);

    let session: Rec | undefined = choice.reused ? sessions.find((s) => s.deviceKey === deviceKey) : undefined;
    if (!session) {
      session = await db.ViewerSession.create({
        studyId,
        round,
        cutId: cut.id,
        cutVersion: cut.version,
        deviceKey,
        completed: false,
        replays: 0,
      });
    }

    const shots = await where(db.Shot, { studyId });
    const shotUrls: string[] = [];
    for (const shotId of cut.shotIds ?? []) {
      const shot = shots.find((s) => s.id === shotId);
      if (!shot) return json({ error: `shot ${shotId} not found` }, 404);
      shotUrls.push(shot.videoUrl);
    }

    return json({
      sessionId: session.id,
      cutId: session.cutId,
      cutVersion: session.cutVersion,
      shotUrls,
      videoUrl: cut.videoUrl ?? null, // rendered file, when the cut has one
      caption: cut.caption ?? "",
      round: session.round,
      alreadyAnswered: Boolean(session.recallAnswer), // returning viewer: skip to Thanks
    });
  } catch (e) {
    return json({ error: `assignCut failed: ${(e as Error).message}` }, 500);
  }
});
