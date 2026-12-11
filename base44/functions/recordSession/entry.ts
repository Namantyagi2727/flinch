// recordSession {sessionId, secondsWatched, completed, swipedAtSec, replays, recallAnswer, productAnswer} -> {ok: true}
// Rejects blank answers (400) and a second submit for the same session (409).
import { createClientFromRequest } from "npm:@base44/sdk";
import { validateSessionInput } from "../../shared/validate.ts";
import { byId, json, readBody } from "../../shared/http.ts";

const numOrNull = (x: unknown) => (typeof x === "number" && Number.isFinite(x) && x >= 0 ? x : null);

Deno.serve(async (req: Request) => {
  try {
    const body = await readBody(req);
    const check = validateSessionInput(body);
    if ("error" in check) return json({ error: check.error }, 400);
    const input = body!;
    const db = createClientFromRequest(req).asServiceRole.entities;

    const session = await byId(db.ViewerSession, input.sessionId);
    if (!session) return json({ error: "session not found" }, 404);
    if (typeof session.recallAnswer === "string" && session.recallAnswer.trim() !== "") {
      return json({ error: "already answered" }, 409);
    }

    await db.ViewerSession.update(session.id, {
      secondsWatched: input.secondsWatched,
      completed: input.completed === true,
      swipedAtSec: numOrNull(input.swipedAtSec),
      replays: Math.floor(numOrNull(input.replays) ?? 0),
      recallAnswer: input.recallAnswer.trim(),
      productAnswer: input.productAnswer.trim(),
    });
    return json({ ok: true });
  } catch (e) {
    return json({ error: `recordSession failed: ${(e as Error).message}` }, 500);
  }
});
