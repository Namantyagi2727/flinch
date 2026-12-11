// generateFormats {briefId} -> {formats: [{id, key, name, shots, cta, version, rejectedLines}]}
// The Format Generator. An AI model fills the team-written format library (4 hook formats, 3 shots of 2 s each)
// from the brief: it picks an asset for each shot and writes one on-screen line per shot inside the brand rules.
// Lines that break a rule are rejected and rewritten before anything is stored. No video is generated.
import { createClientFromRequest } from "npm:@base44/sdk";
import { signedInUser } from "../../shared/auth.ts";
import { byId, isId, json, readBody, where, type Rec } from "../../shared/http.ts";

// The format library: written by the team, not a trained model.
const LIBRARY = [
  { key: "logo_first", name: "Logo-first", shots: ["the brand logo", "the product", "the product being used"], purpose: "The baseline most brands default to" },
  { key: "problem_first", name: "Problem-first", shots: ["the viewer's problem, with the line written as a question", "the product", "the result"], purpose: "Opens on the viewer, not the brand" },
  { key: "product_in_use", name: "Product-in-use", shots: ["the product being used", "the benefit", "the brand logo"], purpose: "Shows what it does immediately" },
  { key: "first_person", name: "First-person", shots: ["a person speaking to camera, line in first person", "the product", "the call to action"], purpose: "Looks like a creator post" },
];
const MAX_LINE = 48;

/** Words or phrases the brand rules put in double quotes are banned outright. */
function banned(rules: string[]): string[] {
  const out: string[] = [];
  // Only prohibitions ban their quoted words; a rule like: Only these claims are allowed: "..." lists permitted text.
  for (const r of rules) {
    if (!/^\s*(never|no\b|don'?t|do not|avoid|ban)/i.test(r)) continue;
    for (const m of r.matchAll(/["“]([^"”]{1,40})["”]/g)) out.push(m[1].toLowerCase());
  }
  return [...new Set(out)];
}
const NUMBER_WORDS: Record<string, number> = { three: 3, four: 4, five: 5, six: 6, seven: 7, eight: 8, nine: 9, ten: 10 };
/** A rule such as "Every on-screen line is six words or fewer" gives a word limit. */
function wordLimit(rules: string[]): number | null {
  for (const r of rules) {
    const m = r.match(/\b(\d+|three|four|five|six|seven|eight|nine|ten)\s+words\s+or\s+(fewer|less)/i);
    if (m) return NUMBER_WORDS[m[1].toLowerCase()] ?? Number(m[1]);
  }
  return null;
}
const hasWord = (line: string, term: string) => new RegExp(`(^|[^a-z0-9#])${term.replace(/[.*+?^${}()|[\]\\]/g, "\\$&")}($|[^a-z0-9])`, "i").test(line);
function violations(line: string, ban: string[], rules: string[]): string[] {
  const v: string[] = [];
  if (!line.trim()) v.push("empty line");
  if (line.length > MAX_LINE) v.push(`longer than ${MAX_LINE} characters`);
  for (const b of ban) if (hasWord(line, b)) v.push(`uses "${b}", which the brand rules forbid`);
  const limit = wordLimit(rules);
  const words = line.trim().split(/\s+/).filter(Boolean).length;
  if (limit && words > limit) v.push(`has ${words} words; the brand rules allow ${limit}`);
  if (rules.some((r) => /no exclamation/i.test(r)) && line.includes("!")) v.push("uses an exclamation mark, which the brand rules forbid");
  return v;
}

Deno.serve(async (req: Request) => {
  try {
    const body = await readBody(req);
    if (!body || !isId(body.briefId)) return json({ error: "briefId is required" }, 400);
    const base44 = createClientFromRequest(req);
    if (!(await signedInUser(base44))) return json({ error: "Sign in to generate formats." }, 401);
    const db = base44.asServiceRole.entities;
    const brief = await byId(db.Brief, body.briefId);
    if (!brief) return json({ error: "brief not found" }, 404);

    const assets: Rec[] = (brief.assets ?? []).filter((a: Rec) => a?.url);
    const missing = [];
    if (!String(brief.product ?? "").trim()) missing.push("product name");
    if (!String(brief.benefit ?? "").trim()) missing.push("one-line benefit");
    if (!String(brief.audience ?? "").trim()) missing.push("audience");
    if (!String(brief.cta ?? "").trim()) missing.push("call to action");
    if (!brief.logoUrl) missing.push("logo");
    if (assets.length < 3) missing.push("at least 3 assets (6 to 9 is the target)");
    if (missing.length) return json({ error: `The brief is missing: ${missing.join(", ")}.` }, 400);

    const rules: string[] = (brief.brandRules ?? []).map((r: unknown) => String(r)).filter((r: string) => r.trim());
    const ban = banned(rules);
    const assetList = assets.map((a, i) => `${i}: ${a.kind} "${a.label || "unlabelled"}"`).join("\n");
    const schema = {
      type: "object",
      properties: {
        formats: {
          type: "array",
          items: {
            type: "object",
            properties: {
              key: { type: "string" },
              shots: { type: "array", items: { type: "object", properties: { asset: { type: "integer" }, line: { type: "string" } }, required: ["asset", "line"] } },
            },
            required: ["key", "shots"],
          },
        },
      },
      required: ["formats"],
    };
    const basePrompt = `You write 6-second ad hooks. Each hook is exactly 3 shots of 2 seconds with one short on-screen line per shot (max ${MAX_LINE} characters, no hashtags, no emoji).
Product: ${brief.product}
Benefit: ${brief.benefit}
Audience: ${brief.audience}
Call to action (shown on the last shot, do not repeat it in the lines): ${brief.cta}
Brand rules (every line must obey all of them):
${rules.map((r) => `- ${r}`).join("\n") || "- none given"}
Assets you may use, by index (use -1 for the brand logo):
${assetList}
Write these four formats. For each shot choose the asset that best shows what the shot needs, and write its line:
${LIBRARY.map((f) => `- key "${f.key}" (${f.name}; ${f.purpose}): shot 1 = ${f.shots[0]}; shot 2 = ${f.shots[1]}; shot 3 = ${f.shots[2]}`).join("\n")}
Only claim what the benefit and brand rules allow. Return all four keys, 3 shots each.`;

    const rejected: Record<string, string[]> = {};
    let prompt = basePrompt;
    let result: Rec | null = null;
    for (let attempt = 0; attempt < 3; attempt++) {
      const out = await base44.asServiceRole.integrations.Core.InvokeLLM({ prompt, response_json_schema: schema });
      const data: Rec = typeof out === "string" ? JSON.parse(out) : out;
      const problems: string[] = [];
      for (const lib of LIBRARY) {
        const f = (data.formats ?? []).find((x: Rec) => x.key === lib.key);
        if (!f || !Array.isArray(f.shots) || f.shots.length !== 3) {
          problems.push(`${lib.key}: must have exactly 3 shots`);
          continue;
        }
        for (const s of f.shots) {
          const v = violations(String(s.line ?? ""), ban, rules);
          if (v.length) {
            problems.push(`${lib.key}: line "${s.line}" ${v.join("; ")}`);
            (rejected[lib.key] ??= []).push(`"${s.line}" (${v.join("; ")})`);
          }
          if (!Number.isInteger(s.asset) || s.asset < -1 || s.asset >= assets.length) problems.push(`${lib.key}: asset index ${s.asset} does not exist`);
        }
      }
      // Second check, by the model: every line against every brand rule, quoting the rule it blocks on.
      if (problems.length === 0 && rules.length) {
        const lines: { key: string; line: string }[] = [];
        for (const lib of LIBRARY) for (const s of data.formats.find((x: Rec) => x.key === lib.key).shots) lines.push({ key: lib.key, line: String(s.line) });
        const checkOut = await base44.asServiceRole.integrations.Core.InvokeLLM({
          prompt: `You are a brand compliance checker. Check each on-screen ad line against every brand rule.
Brand rules:
${rules.map((r, i) => `${i + 1}. ${r}`).join("\n")}
Product benefit the brand itself states (lines may say this): ${brief.benefit}
Lines:
${lines.map((l, i) => `${i}: ${l.line}`).join("\n")}
For each line answer "pass" or "block". Block only a clear violation of a specific rule, and copy that rule's text exactly into "rule". A line that makes no product claim (a question, a scene, a situation) does not break a rule about which claims are allowed. Rules about the call to action or the assets do not apply to these lines. Return one result per line, same order.`,
          response_json_schema: { type: "object", properties: { results: { type: "array", items: { type: "object", properties: { index: { type: "integer" }, verdict: { type: "string", enum: ["pass", "block"] }, rule: { type: "string" } }, required: ["index", "verdict"] } } }, required: ["results"] },
        });
        const check: Rec = typeof checkOut === "string" ? JSON.parse(checkOut) : checkOut;
        for (const r of check.results ?? []) {
          const l = lines[r.index];
          if (!l || r.verdict !== "block") continue;
          const why = `blocked by the brand rule: ${String(r.rule || "rule not quoted").slice(0, 160)}`;
          problems.push(`${l.key}: line "${l.line}" ${why}`);
          (rejected[l.key] ??= []).push(`"${l.line}" (${why})`);
        }
      }
      if (problems.length === 0) {
        result = data;
        break;
      }
      prompt = `${basePrompt}\n\nYour previous answer was rejected for these reasons. Rewrite and fix every one:\n${problems.map((p) => `- ${p}`).join("\n")}`;
    }
    if (!result) return json({ error: "The generator could not write lines inside the brand rules after 3 tries. Nothing was saved. Loosen a rule or try again.", rejected }, 422);

    const existing = await where(db.Format, { briefId: brief.id });
    const version = Math.max(0, ...existing.map((f) => Number(f.version) || 0)) + 1;
    const saved = [];
    for (const lib of LIBRARY) {
      const f = result.formats.find((x: Rec) => x.key === lib.key);
      const shots = f.shots.map((s: Rec) => {
        const a = s.asset === -1 ? { url: brief.logoUrl, kind: "image", label: "Logo" } : assets[s.asset];
        return { assetUrl: a.url, assetKind: a.kind, assetLabel: a.label ?? "", line: String(s.line).trim() };
      });
      saved.push(await db.Format.create({ briefId: brief.id, key: lib.key, name: lib.name, shots, cta: brief.cta, version, rejectedLines: rejected[lib.key] ?? [] }));
    }
    return json({ formats: saved, version });
  } catch (e) {
    return json({ error: `generateFormats failed: ${(e as Error).message}` }, 500);
  }
});
