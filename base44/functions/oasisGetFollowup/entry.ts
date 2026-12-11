import { createClientFromRequest } from "npm:@base44/sdk";
import { secrets } from "base44:runtime";
import { OasisClient, OasisError, followupStatus, messageText, parseFollowup } from "../../shared/oasis.ts";

const json = (body: unknown, status = 200) =>
  new Response(JSON.stringify(body), { status, headers: { "Content-Type": "application/json" } });

// filter({ id }) as a get-by-id is unconfirmed in Base44 docs.
async function byId(entity: any, id: string) {
  const rows = await entity.filter({ id });
  return rows?.[0] ?? null;
}

// {sessionId} -> {status: "waiting"|"ready"|"timeout", question?}
// Polled by the viewer page. If Oasis is slow or down this returns waiting, then timeout after 90 s (no 502),
// so the viewer never sees an error mid-flow.
export default async function handler(req: Request): Promise<Response> {
  try {
    let input: any;
    try {
      input = await req.json();
    } catch {
      return json({ error: "body must be JSON" }, 400);
    }
    const sessionId = typeof input?.sessionId === "string" ? input.sessionId.trim() : "";
    if (!sessionId) return json({ error: "sessionId is required" }, 400);

    const base44 = createClientFromRequest(req);
    const db = base44.asServiceRole.entities;

    const session = await byId(db.ViewerSession, sessionId);
    if (!session) return json({ error: "session not found" }, 404);
    if (session.followupQuestion) return json({ status: "ready", question: session.followupQuestion });
    if (!session.followupSentAt) return json({ error: "answers not sent to Oasis yet (call oasisSendViewerAnswer)" }, 400);

    const study = await byId(db.Study, session.studyId);
    if (!study) return json({ error: "study not found" }, 404);
    if (!study.followupRoomId) return json({ error: "study has no followupRoomId" }, 400);

    const apiKey = await secrets.get("OASIS_API_KEY");
    if (!apiKey) return json({ error: "OASIS_API_KEY not set" }, 500);

    let found: string | null = null;
    try {
      const messages = await new OasisClient(apiKey).listMessages(study.followupRoomId, { limit: 50 });
      for (const m of messages) {
        found = parseFollowup(messageText(m), sessionId);
        if (found) break;
      }
    } catch (e) {
      if (!(e instanceof OasisError)) throw e;
      console.warn(`oasisGetFollowup: ${e.message}`);
    }

    const status = followupStatus(session.followupSentAt, found, new Date());
    if (status === "ready" && found) {
      await db.ViewerSession.update(sessionId, { followupQuestion: found });
      return json({ status, question: found });
    }
    return json({ status });
  } catch (e) {
    if (e instanceof OasisError) return json({ error: e.message }, 502);
    return json({ error: e instanceof Error ? e.message : String(e) }, 500);
  }
}
