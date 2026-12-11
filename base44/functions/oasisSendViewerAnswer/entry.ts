import { createClientFromRequest } from "npm:@base44/sdk";
import { secrets } from "base44:runtime";
import { OasisClient, OasisError, viewerAnswerMessage } from "../../shared/oasis.ts";

const json = (body: unknown, status = 200) =>
  new Response(JSON.stringify(body), { status, headers: { "Content-Type": "application/json" } });

// filter({ id }) as a get-by-id is unconfirmed in Base44 docs.
async function byId(entity: any, id: string) {
  const rows = await entity.filter({ id });
  return rows?.[0] ?? null;
}

// {sessionId} -> {oasisMessageId}: posts the viewer's answers to the follow-up room, mentioning Audience.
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
    if (session.followupMessageId) return json({ oasisMessageId: session.followupMessageId });
    if (!String(session.recallAnswer ?? "").trim()) return json({ error: "session has no answers yet" }, 400);

    const study = await byId(db.Study, session.studyId);
    if (!study) return json({ error: "study not found" }, 404);
    if (!study.followupRoomId) return json({ error: "study has no followupRoomId" }, 400);
    const audience = study.oasisAgents?.audience;
    if (!audience) return json({ error: "study has no Audience teammate id (oasisAgents.audience)" }, 400);

    const cut = await byId(db.Cut, session.cutId);
    if (!cut) return json({ error: "cut not found" }, 404);

    const apiKey = await secrets.get("OASIS_API_KEY");
    if (!apiKey) return json({ error: "OASIS_API_KEY not set" }, 500);

    const content = viewerAnswerMessage({
      studyId: study.id,
      sessionId,
      cutName: cut.name,
      cutVersion: session.cutVersion ?? cut.version,
      secondsWatched: session.secondsWatched ?? 0,
      completed: Boolean(session.completed),
      recallAnswer: session.recallAnswer ?? "",
      productAnswer: session.productAnswer ?? "",
    });
    const oasis = new OasisClient(apiKey);
    const { id } = await oasis.postMessage(study.followupRoomId, content, [audience], `followup-${sessionId}`);

    await db.ViewerSession.update(sessionId, { followupSentAt: new Date().toISOString(), followupMessageId: id });
    return json({ oasisMessageId: id });
  } catch (e) {
    if (e instanceof OasisError) return json({ error: e.message }, 502);
    return json({ error: e instanceof Error ? e.message : String(e) }, 500);
  }
}
