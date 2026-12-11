// recommend {briefId, approve, oasisMessageId} or {briefId, approve, manual: {formatName, text, changes[], links[]}}
//   -> {recommendationId, status}
// The human decision. Normally reads the Scorer's recommendation from the room (source "oasis_api"). If the bridge is
// down, a person can paste it in; that record is stored and shown as "transferred_by_hand". Signed-in only.
import { createClientFromRequest } from "npm:@base44/sdk";
import { json, type Rec } from "../../shared/http.ts";
import { lastJsonBlock, messageText, OasisError } from "../../shared/oasis.ts";
import { roomContext } from "../../shared/room.ts";
import { loadEngagement, urlsIn } from "../../shared/study.ts";

// A change may arrive as text or as an object ({format, lines, cta, reason}); show either as one readable line.
const asLine = (v: unknown): string => {
  if (v && typeof v === "object") {
    const o = v as Rec;
    const parts = [o.format && `${o.format}:`, Array.isArray(o.lines) && o.lines.length ? `lines "${o.lines.join('" / "')}"` : "", o.cta && `call to action "${o.cta}"`, o.reason && `(${o.reason})`].filter(Boolean);
    return parts.length ? parts.join(" ") : JSON.stringify(v);
  }
  return String(v ?? "").trim();
};
const strings = (x: unknown): string[] => (Array.isArray(x) ? x.map(asLine).filter(Boolean) : []);

Deno.serve(async (req: Request) => {
  try {
    const ctx = await roomContext(req, createClientFromRequest(req));
    if (ctx.fail) return ctx.fail;
    const { body, db, brief, oasis, user } = ctx;
    if (typeof body.approve !== "boolean") return json({ error: "approve must be true or false" }, 400);
    const data = await loadEngagement(db, brief.id);

    let text = "", formatName = "", changes: string[] = [], links: string[] = [], uncertain = "", source = "oasis_api", oasisMessageId = "";
    if (body.manual && typeof body.manual === "object") {
      const m = body.manual as Rec;
      text = String(m.text ?? "").trim();
      formatName = String(m.formatName ?? "").trim();
      changes = strings(m.changes);
      links = [...new Set([...strings(m.links), ...urlsIn(text)])];
      source = "transferred_by_hand";
      if (!text) return json({ error: "Paste the Scorer's recommendation text." }, 400);
    } else {
      if (typeof body.oasisMessageId !== "string" || !body.oasisMessageId) return json({ error: "oasisMessageId or manual is required" }, 400);
      const raw = await oasis.listMessages(brief.oasisRoomId, { limit: 50 });
      const msg = raw.find((m) => String(m.id ?? "") === body.oasisMessageId);
      if (!msg) return json({ error: "That message is not in the room's latest 50 messages." }, 404);
      text = messageText(msg);
      const j = lastJsonBlock(text);
      oasisMessageId = body.oasisMessageId;
      formatName = String(j?.format ?? "").trim();
      changes = strings(j?.changes);
      uncertain = String(j?.uncertain ?? "");
      // Evidence: every link a teammate posted in this brief's latest run (from its newest engagement table onward).
      const ordered = [...raw].sort((x, y) => (Date.parse(String(x.sent_at ?? "")) || 0) - (Date.parse(String(y.sent_at ?? "")) || 0));
      let start = 0;
      ordered.forEach((m, i) => { const c = messageText(m); if (c.includes(`[brief:${brief.id}]`) && c.includes("ENGAGEMENT TABLE")) start = i; });
      const run = ordered.slice(start).filter((m) => m.sender_type === "agent");
      links = [...new Set([...strings(j?.links), ...run.flatMap((m) => urlsIn(messageText(m)))])];
    }
    const norm = (s: string) => s.toLowerCase().replace(/[^a-z]/g, "");
    const format = data.formats.find((f) => norm(f.name) === norm(formatName)) ?? data.formats.find((f) => formatName && norm(text).includes(norm(f.name)) && norm(formatName).includes(norm(f.name)));
    if (!format) return json({ error: `The recommendation doesn't name one of this brief's formats (${data.formats.map((f) => f.name).join(", ")}).` }, 400);

    const now = new Date().toISOString();
    const rec = await db.Recommendation.create({
      briefId: brief.id,
      formatId: format.formatId,
      formatName: format.name,
      proposedChanges: changes,
      links,
      scores: data.formats.map((f) => ({ formatName: f.name, score: Math.round(f.score * 10) / 10, testers: f.testers, finishedShare: Math.round(f.finishedShare * 100) / 100 })),
      text: text.slice(0, 6000),
      uncertain,
      source,
      oasisMessageId,
      status: body.approve ? "approved" : "rejected",
      approver: user.name,
      approvedAt: now,
    });
    if (body.approve) await db.Brief.update(brief.id, { status: "approved" });
    const scorer = brief.oasisAgents?.scorer ? [String(brief.oasisAgents.scorer)] : [];
    let posted = true;
    try {
      await oasis.postMessage(brief.oasisRoomId, `[brief:${brief.id}] ${body.approve ? "APPROVED" : "REJECTED"} by ${user.name}: recommendation to run "${format.name}".${body.approve ? " Remember the lesson from this study for the next brief." : ""}`, scorer, `decision-${rec.id}`);
    } catch (e) {
      if (!(e instanceof OasisError)) throw e;
      posted = false;
    }
    return json({ recommendationId: rec.id, status: rec.status, postedToRoom: posted });
  } catch (e) {
    if (e instanceof OasisError) return json({ error: `Can't read the Oasis room (${e.message}). Nothing was saved. You can paste the recommendation by hand instead.` }, 502);
    return json({ error: `recommend failed: ${(e as Error).message}` }, 500);
  }
});
