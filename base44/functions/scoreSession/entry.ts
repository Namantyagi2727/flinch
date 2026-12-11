// scoreSession {sessionId, recallScore, mainMeasureScore} -> {ok: true}
// A signed-in person applies the study's recall rule to one answer. Each score is 0, 1 or null (not scored).
import { createClientFromRequest } from "npm:@base44/sdk";
import { signedInUser } from "../../shared/auth.ts";
import { byId, isId, json, readBody } from "../../shared/http.ts";

const isScore = (x: unknown) => x === 0 || x === 1 || x === null;

Deno.serve(async (req: Request) => {
  try {
    const body = await readBody(req);
    if (!body || !isId(body.sessionId)) return json({ error: "sessionId is required" }, 400);
    if (!isScore(body.recallScore) || !isScore(body.mainMeasureScore)) {
      return json({ error: "recallScore and mainMeasureScore must each be 0, 1 or null" }, 400);
    }
    const base44 = createClientFromRequest(req);
    if (!(await signedInUser(base44))) return json({ error: "Sign in to the studio to score answers." }, 401);

    const db = base44.asServiceRole.entities;
    const session = await byId(db.ViewerSession, body.sessionId);
    if (!session) return json({ error: "session not found" }, 404);
    if (!String(session.recallAnswer ?? "").trim()) return json({ error: "this session has no answers to score" }, 400);

    await db.ViewerSession.update(session.id, { recallScore: body.recallScore, mainMeasureScore: body.mainMeasureScore });
    return json({ ok: true });
  } catch (e) {
    return json({ error: `scoreSession failed: ${(e as Error).message}` }, 500);
  }
});
