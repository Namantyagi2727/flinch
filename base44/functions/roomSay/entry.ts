// roomSay {briefId, text, mentions: role[]} -> {oasisMessageId}. A person speaks in the room, or hands work to a teammate.
import { createClientFromRequest } from "npm:@base44/sdk";
import { json } from "../../shared/http.ts";
import { OasisError } from "../../shared/oasis.ts";
import { roomContext } from "../../shared/room.ts";
import { ROLES } from "../../shared/study.ts";

Deno.serve(async (req: Request) => {
  try {
    const ctx = await roomContext(req, createClientFromRequest(req));
    if (ctx.fail) return ctx.fail;
    const { body, brief, oasis, user } = ctx;
    const text = typeof body.text === "string" ? body.text.trim() : "";
    if (!text) return json({ error: "Type a message first." }, 400);
    if (text.length > 4000) return json({ error: "Message is too long (max 4000 characters)." }, 400);
    const roles = Array.isArray(body.mentions) ? body.mentions : [];
    if (roles.some((r: unknown) => !ROLES.includes(r as typeof ROLES[number]))) return json({ error: `mentions must be from: ${ROLES.join(", ")}` }, 400);
    const ids: string[] = [];
    for (const r of new Set<string>(roles)) {
      const id = brief.oasisAgents?.[r];
      if (!id) return json({ error: `This brief has no teammate id for "${r}". Add it on the Brief page.` }, 400);
      ids.push(String(id));
    }
    const { id } = await oasis.postMessage(brief.oasisRoomId, `[brief:${brief.id}] ${user.name}: ${text}`, ids, `say-${crypto.randomUUID()}`);
    return json({ oasisMessageId: id });
  } catch (e) {
    if (e instanceof OasisError) return json({ error: `Oasis did not accept the message (${e.message}).` }, 502);
    return json({ error: `roomSay failed: ${(e as Error).message}` }, 500);
  }
});
