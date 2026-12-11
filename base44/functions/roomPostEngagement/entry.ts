// roomPostEngagement {briefId} -> {oasisMessageId, moments}
// Plan A of the Oasis bridge: posts the engagement table for every format into the room and hands it to the
// Signal Analyst. Also stores the flinch moments. Signed-in only.
import { createClientFromRequest } from "npm:@base44/sdk";
import { json, where } from "../../shared/http.ts";
import { OasisError } from "../../shared/oasis.ts";
import { roomContext } from "../../shared/room.ts";
import { loadEngagement } from "../../shared/study.ts";

Deno.serve(async (req: Request) => {
  try {
    const ctx = await roomContext(req, createClientFromRequest(req));
    if (ctx.fail) return ctx.fail;
    const { db, brief, oasis } = ctx;
    const data = await loadEngagement(db, brief.id);
    if (data.formats.length === 0) return json({ error: "Generate the formats first." }, 409);
    if (data.formats.every((f) => f.viewers === 0)) return json({ error: "No tester has watched yet, so there is nothing to send." }, 409);

    const lines: string[] = [`[brief:${brief.id}] ENGAGEMENT TABLE`];
    lines.push(`This is a NEW study. Use only what is in this message and in replies tagged [brief:${brief.id}]. Products, lines and results from earlier studies or test runs in this room do not apply.`);
    lines.push(`Product: ${brief.product}. Benefit: ${brief.benefit}. Audience: ${brief.audience}.`);
    lines.push(`Brand rules: ${(brief.brandRules ?? []).join(" | ") || "none given"}`);
    lines.push(`Testers: ${data.testers.completed} completed, ${data.testers.withCamera} with camera signals. Engagement is 0-100 from camera signals (looking at screen, facial movement, steady head). Small sample.`);
    for (const f of data.formats) {
      lines.push("");
      lines.push(`FORMAT "${f.name}": score ${f.score.toFixed(1)}, average engagement ${f.avgEngagement.toFixed(1)}, ${f.finished} of ${f.viewers} watched to the end, ${f.testers} testers with camera`);
      f.shots.forEach((s, i) => lines.push(`  shot ${i + 1} (seconds ${i * 2}-${i * 2 + 1}): ${s.assetLabel || s.assetKind}, line "${s.line}"${i === 2 ? `, call to action "${f.cta}"` : ""}`));
      for (const p of f.perSecond) lines.push(`  second ${p.second}: engagement ${p.engagement.toFixed(1)}, looked away or swiped ${Math.round(p.awayShare * 100)}%, testers ${p.testers}`);
      lines.push(`  flinch moments: ${f.moments.map((m) => `second ${m.second} (${m.reason})`).join("; ") || "none"}`);
    }
    lines.push("");
    lines.push("Signal Analyst: list every flinch moment, then hand to Scene Reader. Order: Signal Analyst, Scene Reader, Researcher, Format Strategist, Brand Guard, Scorer, then the human approver.");

    const analyst = brief.oasisAgents?.signal;
    if (!analyst) return json({ error: "This brief has no Signal Analyst teammate id. Add it on the Brief page." }, 400);
    const { id } = await oasis.postMessage(brief.oasisRoomId, lines.join("\n"), [String(analyst)], `table-${brief.id}-${Date.now()}`);

    for (const old of await where(db.Moment, { briefId: brief.id })) await db.Moment.delete(old.id);
    const moments = [];
    for (const f of data.formats) {
      for (const m of f.moments) moments.push(await db.Moment.create({ briefId: brief.id, formatId: f.formatId, formatName: f.name, ...m }));
    }
    return json({ oasisMessageId: id, moments: moments.length });
  } catch (e) {
    if (e instanceof OasisError) return json({ error: `Oasis did not accept the table (${e.message}). Nothing was changed in the room.` }, 502);
    return json({ error: `roomPostEngagement failed: ${(e as Error).message}` }, 500);
  }
});
