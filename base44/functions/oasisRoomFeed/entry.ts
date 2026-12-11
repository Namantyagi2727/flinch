import { createClientFromRequest } from "npm:@base44/sdk";
import { secrets } from "base44:runtime";
import { OasisClient, OasisError, lastJsonBlock, messageText } from "../../shared/oasis.ts";

const json = (body: unknown, status = 200) =>
  new Response(JSON.stringify(body), { status, headers: { "Content-Type": "application/json" } });

// filter({ id }) as a get-by-id is unconfirmed in Base44 docs.
async function byId(entity: any, id: string) {
  const rows = await entity.filter({ id });
  return rows?.[0] ?? null;
}

// Oasis list-item fields are undocumented (POST response has id, sender_type, content, sent_at); be tolerant.
function feedItem(m: any) {
  const text = messageText(m);
  const from =
    m.sender_name ?? m.sender?.name ?? m.sender?.display_name ?? m.author?.name ?? m.author_name ?? m.from ??
    m.sender_type ?? "";
  const createdAt = m.sent_at ?? m.created_at ?? m.createdAt ?? "";
  return { id: String(m.id ?? ""), from: String(from), text, createdAt: String(createdAt), json: lastJsonBlock(text) };
}

// {studyId, after?} -> {messages:[{id, from, text, createdAt, json}]}, oldest first.
// `after` may be an ISO time (messages strictly newer) or a message id (messages after it).
// Oasis has no `after` param, so this filters the latest 50 messages.
export default async function handler(req: Request): Promise<Response> {
  try {
    let input: any;
    try {
      input = await req.json();
    } catch {
      return json({ error: "body must be JSON" }, 400);
    }
    const studyId = typeof input?.studyId === "string" ? input.studyId.trim() : "";
    if (!studyId) return json({ error: "studyId is required" }, 400);
    const after = typeof input?.after === "string" ? input.after.trim() : "";

    const base44 = createClientFromRequest(req);
    const study = await byId(base44.asServiceRole.entities.Study, studyId);
    if (!study) return json({ error: "study not found" }, 404);
    if (!study.creativeRoomId) return json({ error: "study has no creativeRoomId" }, 400);

    const apiKey = await secrets.get("OASIS_API_KEY");
    if (!apiKey) return json({ error: "OASIS_API_KEY not set" }, 500);

    const raw = await new OasisClient(apiKey).listMessages(study.creativeRoomId, { limit: 50 });
    // List order is undocumented: sort oldest first.
    let messages = raw.map(feedItem).sort((a, b) => (Date.parse(a.createdAt) || 0) - (Date.parse(b.createdAt) || 0));

    if (after) {
      const idx = messages.findIndex((m) => m.id === after);
      const t = Date.parse(after);
      if (idx >= 0) messages = messages.slice(idx + 1);
      else if (!Number.isNaN(t)) messages = messages.filter((m) => (Date.parse(m.createdAt) || 0) > t);
    }
    return json({ messages });
  } catch (e) {
    if (e instanceof OasisError) return json({ error: e.message }, 502);
    return json({ error: e instanceof Error ? e.message : String(e) }, 500);
  }
}
