// testerSignals {sessionId, formatId, camera, finished, swipedAtSec, seconds: [{s, face_present, looking_at_screen,
//   blink, head_motion, expression_change, watched}], last} -> {ok}
// Public (tester's phone). Numbers only: this function accepts no image, video or text, and stores none.
import { createClientFromRequest } from "npm:@base44/sdk";
import { byId, isId, json, readBody, where } from "../../shared/http.ts";
import { SECONDS } from "../../shared/engagement.ts";

const KEYS = ["face_present", "looking_at_screen", "blink", "head_motion", "expression_change", "watched"] as const;
const num01 = (x: unknown) => (typeof x === "number" && Number.isFinite(x) ? Math.round(Math.min(1, Math.max(0, x)) * 1000) / 1000 : 0);

Deno.serve(async (req: Request) => {
  try {
    const body = await readBody(req);
    if (!body || !isId(body.sessionId) || !isId(body.formatId)) return json({ error: "sessionId and formatId are required" }, 400);
    if (!Array.isArray(body.seconds) || body.seconds.length > SECONDS) return json({ error: `seconds must be a list of at most ${SECONDS} entries` }, 400);
    const db = createClientFromRequest(req).asServiceRole.entities;
    const session = await byId(db.Session, body.sessionId).catch(() => null);
    if (!session) return json({ error: "session not found" }, 404);
    if (!(session.formatOrder ?? []).includes(body.formatId)) return json({ error: "this format is not part of the session" }, 400);

    // One clean row for every second 0..5; a second with no data (swiped away) is watched = 0.
    const seconds = [];
    for (let s = 0; s < SECONDS; s++) {
      const src = body.seconds.find((q: Record<string, unknown>) => q && q.s === s);
      const row: Record<string, number> = { s };
      for (const k of KEYS) row[k] = src ? num01(src[k]) : 0;
      seconds.push(row);
    }
    const data = {
      sessionId: session.id,
      briefId: session.briefId,
      formatId: body.formatId,
      camera: body.camera === true,
      finished: body.finished === true,
      swipedAtSec: typeof body.swipedAtSec === "number" && Number.isFinite(body.swipedAtSec) ? Math.max(0, Math.min(SECONDS, body.swipedAtSec)) : null,
      seconds,
    };
    const existing = (await where(db.Signal, { sessionId: session.id })).find((x) => x.formatId === body.formatId);
    if (existing) return json({ ok: true, duplicate: true }); // first viewing counts; a replayed send changes nothing
    await db.Signal.create(data);
    // Signal rows are closed to browsers; touching the brief gives open dashboards a realtime event.
    try { await db.Brief.update(session.briefId, { lastSignalAt: new Date().toISOString() }); } catch { /* the 5 s poll still picks it up */ }
    if (body.last === true) await db.Session.update(session.id, { completed: true, camera: body.camera === true });
    return json({ ok: true });
  } catch (e) {
    return json({ error: `testerSignals failed: ${(e as Error).message}` }, 500);
  }
});
