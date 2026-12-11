// roomFeed {briefId} -> {messages: [{id, from, role, text, createdAt, json, links}]}  oldest first. Signed-in only.
import { createClientFromRequest } from "npm:@base44/sdk";
import { json } from "../../shared/http.ts";
import { lastJsonBlock, messageText, OasisError } from "../../shared/oasis.ts";
import { roomContext } from "../../shared/room.ts";
import { ROLES, urlsIn } from "../../shared/study.ts";

Deno.serve(async (req: Request) => {
  try {
    const ctx = await roomContext(req, createClientFromRequest(req));
    if (ctx.fail) return ctx.fail;
    const { brief, oasis } = ctx;
    const raw = await oasis.listMessages(brief.oasisRoomId, { limit: 50 });
    // deno-lint-ignore no-explicit-any
    const messages = raw.map((m: any) => {
      const text = messageText(m);
      const senderId = String(m.sender_id ?? m.agent_id ?? m.sender?.id ?? m.author?.id ?? "");
      const role = ROLES.find((r) => brief.oasisAgents?.[r] && brief.oasisAgents[r] === senderId) ?? "";
      const from = m.sender_name ?? m.sender?.name ?? m.sender?.display_name ?? m.author?.name ?? m.author_name ?? m.sender_type ?? "";
      return { id: String(m.id ?? ""), from: String(from), role, senderType: String(m.sender_type ?? ""), text, createdAt: String(m.sent_at ?? m.created_at ?? ""), json: lastJsonBlock(text), links: urlsIn(text) };
    }).sort((a, b) => (Date.parse(a.createdAt) || 0) - (Date.parse(b.createdAt) || 0));
    // The room is shared across runs: show this brief's latest run only, from its newest engagement table onward.
    const tag = `[brief:${brief.id}]`;
    let start = -1;
    messages.forEach((m, i) => { if (m.text.includes(tag) && m.text.includes("ENGAGEMENT TABLE")) start = i; });
    const mine = start >= 0 ? messages.slice(start) : messages.filter((m) => m.text.includes(tag));
    // A teammate first posts a short acknowledgement, then its real answer: mark the short ones.
    return json({ messages: mine.map((m) => ({ ...m, ack: Boolean(m.role) && !m.json && m.text.length < 140 })), started: start >= 0 });
  } catch (e) {
    if (e instanceof OasisError) return json({ error: `Can't reach the Oasis room (${e.message}).` }, 502);
    return json({ error: `roomFeed failed: ${(e as Error).message}` }, 500);
  }
});
