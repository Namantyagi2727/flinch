import { createClientFromRequest } from "npm:@base44/sdk";
import { secrets } from "base44:runtime";
import { OasisClient, OasisError } from "../../shared/oasis.ts";

const json = (body: unknown, status = 200) =>
  new Response(JSON.stringify(body), { status, headers: { "Content-Type": "application/json" } });

// filter({ id }) as a get-by-id is unconfirmed in Base44 docs.
async function byId(entity: any, id: string) {
  const rows = await entity.filter({ id });
  return rows?.[0] ?? null;
}

const ROLES = ["audience", "editor", "guard"];

// {studyId, text, mentions: ("audience"|"editor"|"guard")[]} -> {oasisMessageId}
// Posts a person's message (challenge / approve) from the Room window to the creative room.
export default async function handler(req: Request): Promise<Response> {
  try {
    let input: any;
    try {
      input = await req.json();
    } catch {
      return json({ error: "body must be JSON" }, 400);
    }
    const studyId = typeof input?.studyId === "string" ? input.studyId.trim() : "";
    const text = typeof input?.text === "string" ? input.text.trim() : "";
    const roles = input?.mentions ?? [];
    if (!studyId) return json({ error: "studyId is required" }, 400);
    if (!text) return json({ error: "text is required" }, 400);
    if (text.length > 4000) return json({ error: "text is too long (max 4000 characters)" }, 400);
    if (!Array.isArray(roles) || roles.some((r) => !ROLES.includes(r))) {
      return json({ error: "mentions must be a list of: audience, editor, guard" }, 400);
    }

    const base44 = createClientFromRequest(req);
    const study = await byId(base44.asServiceRole.entities.Study, studyId);
    if (!study) return json({ error: "study not found" }, 404);
    if (!study.creativeRoomId) return json({ error: "study has no creativeRoomId" }, 400);

    const mentionIds: string[] = [];
    for (const r of new Set<string>(roles)) {
      const id = study.oasisAgents?.[r];
      if (!id) return json({ error: `study has no ${r} teammate id (oasisAgents.${r})` }, 400);
      mentionIds.push(id);
    }

    const apiKey = await secrets.get("OASIS_API_KEY");
    if (!apiKey) return json({ error: "OASIS_API_KEY not set" }, 500);

    const tag = `[study:${studyId}]`;
    const content = text.startsWith(tag) ? text : `${tag} ${text}`;
    const { id } = await new OasisClient(apiKey).postMessage(
      study.creativeRoomId,
      content,
      mentionIds,
      `say-${crypto.randomUUID()}`,
    );
    return json({ oasisMessageId: id });
  } catch (e) {
    if (e instanceof OasisError) return json({ error: e.message }, 502);
    return json({ error: e instanceof Error ? e.message : String(e) }, 500);
  }
}
