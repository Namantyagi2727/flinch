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
    const base44 = createClientFromRequest(req);
    const ctx = await roomContext(req, base44);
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
    let format = data.formats.find((f) => norm(f.name) === norm(formatName)) ?? data.formats.find((f) => formatName && norm(text).includes(norm(f.name)) && norm(formatName).includes(norm(f.name)));
    if (!format) {
      // No structured "format" field: read the prose. Take the format named right after "run" or "recommend";
      // failing that, accept the text only if it names exactly one of this brief's formats.
      const plain = text.toLowerCase().replace(/[^a-z]+/g, " ");
      const names = data.formats.map((f) => ({ f, n: f.name.toLowerCase().replace(/[^a-z]+/g, " ").trim() }));
      const cue = plain.match(/\b(?:run|recommend(?:ed|ing|ation is|s)?)\b(.{0,60})/);
      format = (cue && names.find((x) => cue[1].includes(x.n))?.f) || (names.filter((x) => plain.includes(x.n)).length === 1 ? names.find((x) => plain.includes(x.n))!.f : undefined);
    }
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
    // The approval lives on the Recommendation, and that is where reviseFormat and the dashboard read it.
    // This used to also set the Brief's status to "approved", which quietly STOPPED THE QR CODE: testerStart
    // refuses anyone unless the brief's status is "testing", so approving a recommendation shut recruitment
    // off mid-test and a judge scanning the code got nothing. Recruitment is the person's switch, opened and
    // closed on the brief page ("testing" / "reviewed"); a decision about the creative must not touch it.

    // Email the report to the person who approved (Base44 SendEmail). Never to testers.
    let emailedTo = "";
    let emailError = "";
    if (body.approve) {
      if (!user.email) emailError = "no email address on the approver's account";
      else {
        try {
          const origin = req.headers.get("origin") || "https://flinch-df48fc76.base44.app";
          await base44.asServiceRole.integrations.Core.SendEmail({
            to: user.email,
            from_name: "Flinch",
            subject: `Flinch report: run ${format.name} (${brief.product})`,
            body: reportHtml({ product: String(brief.product ?? ""), formatName: format.name, changes, links, uncertain, source, approver: user.name, testers: data.testers, formats: data.formats, url: `${origin}/#/studio/${brief.id}/dashboard` }),
          });
          emailedTo = maskEmail(user.email);
        } catch (e) {
          emailError = (e as Error).message.slice(0, 200);
        }
      }
      await db.Recommendation.update(rec.id, { reportEmailedTo: emailedTo, reportEmailError: emailError });
    }
    const scorer = brief.oasisAgents?.scorer ? [String(brief.oasisAgents.scorer)] : [];
    let posted = true;
    try {
      await oasis.postMessage(brief.oasisRoomId, `[brief:${brief.id}] ${body.approve ? "APPROVED" : "REJECTED"} by ${user.name}: recommendation to run "${format.name}".${body.approve ? " Remember the lesson from this study for the next brief." : ""}`, scorer, `decision-${rec.id}`);
    } catch (e) {
      if (!(e instanceof OasisError)) throw e;
      posted = false;
    }
    return json({ recommendationId: rec.id, status: rec.status, postedToRoom: posted, reportEmailedTo: emailedTo, reportEmailError: emailError });
  } catch (e) {
    if (e instanceof OasisError) return json({ error: `Can't read the Oasis room (${e.message}). Nothing was saved. You can paste the recommendation by hand instead.` }, 502);
    return json({ error: `recommend failed: ${(e as Error).message}` }, 500);
  }
});

const esc = (s: unknown) => String(s ?? "").replace(/[&<>"]/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;" }[c] as string));
const maskEmail = (e: string) => e.replace(/^(.).*(@.*)$/, "$1•••$2");
// deno-lint-ignore no-explicit-any
function reportHtml(r: { product: string; formatName: string; changes: string[]; links: string[]; uncertain: string; source: string; approver: string; testers: any; formats: any[]; url: string }): string {
  const rows = r.formats.map((f) => `<tr><td style="padding:4px 12px 4px 0">${esc(f.name)}</td><td style="padding:4px 12px 4px 0">${Math.round(f.score * 10) / 10}</td><td style="padding:4px 12px 4px 0">${Math.round(f.finishedShare * 100)}% finished</td><td style="padding:4px 0">${f.testers} with camera</td></tr>`).join("");
  return `<div style="font-family:Georgia,serif;max-width:560px;color:#1a1a1a">
<h2 style="margin:0 0 4px">Flinch report: ${esc(r.product)}</h2>
<p style="margin:0 0 12px;color:#666">Approved by ${esc(r.approver)}. ${r.testers?.completed ?? 0} tester${r.testers?.completed === 1 ? "" : "s"} completed.</p>
<h1 style="margin:0 0 12px">Run ${esc(r.formatName)}.</h1>
${r.source === "transferred_by_hand" ? "<p><b>Transferred by hand from the Oasis room.</b></p>" : "<p>Recommendation read from the Oasis research room through the API.</p>"}
${r.changes.length ? `<h3 style="margin:14px 0 4px">Changes to make</h3><ul>${r.changes.map((c) => `<li>${esc(c)}</li>`).join("")}</ul>` : ""}
<h3 style="margin:14px 0 4px">Format scores (experimental)</h3>
<table style="border-collapse:collapse;font-size:14px">${rows}</table>
${r.uncertain ? `<p><b>Still uncertain:</b> ${esc(r.uncertain)}</p>` : ""}
${r.links.length ? `<h3 style="margin:14px 0 4px">Research the teammates cited</h3><ul>${r.links.map((l) => `<li><a href="${esc(l)}">${esc(l)}</a></li>`).join("")}</ul>` : ""}
<p><a href="${esc(r.url)}">Open the dashboard</a></p>
<p style="color:#666;font-size:13px">Experimental. The Neuro-Engagement Score is a simple starting formula from camera signals (looking at the screen, facial movement, steady head). It is not a validated measure, it does not read the brain, and it is not proven to raise sales. Small sample.</p>
</div>`;
}
