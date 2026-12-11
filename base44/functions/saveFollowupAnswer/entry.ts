// saveFollowupAnswer {sessionId, followupAnswer} -> {ok: true}
// The viewer's reply to the Audience teammate's follow-up. Rejects blank or too-long answers (400),
// a session with no follow-up question yet (400) and a second submit (409).
import { createClientFromRequest } from "npm:@base44/sdk";
import { MAX_ANSWER } from "../../shared/validate.ts";
import { byId, isId, json, readBody } from "../../shared/http.ts";

Deno.serve(async (req: Request) => {
  try {
    const body = await readBody(req);
    if (!body || !isId(body.sessionId)) return json({ error: "sessionId is required" }, 400);
    const answer = typeof body.followupAnswer === "string" ? body.followupAnswer.trim() : "";
    if (!answer) return json({ error: "Please type an answer, or skip the question." }, 400);
    if (answer.length > MAX_ANSWER) return json({ error: `Answer is too long (max ${MAX_ANSWER} characters)` }, 400);

    const db = createClientFromRequest(req).asServiceRole.entities;
    const session = await byId(db.ViewerSession, body.sessionId);
    if (!session) return json({ error: "session not found" }, 404);
    if (!String(session.followupQuestion ?? "").trim()) return json({ error: "this session has no follow-up question yet" }, 400);
    if (String(session.followupAnswer ?? "").trim()) return json({ error: "already answered" }, 409);

    await db.ViewerSession.update(session.id, { followupAnswer: answer });
    return json({ ok: true });
  } catch (e) {
    return json({ error: `saveFollowupAnswer failed: ${(e as Error).message}` }, 500);
  }
});
