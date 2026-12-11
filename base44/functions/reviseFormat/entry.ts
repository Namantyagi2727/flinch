// reviseFormat {briefId} -> {format, version, appliedChanges, rejectedLines}
//
// This is the step that closes the loop. Until now Flinch stopped at a recommendation: the room
// said which format to run and what to change about it, and a person approved that - but nothing
// ever acted on it. The approved changes sat in a record and the formats stayed exactly as the
// generator first wrote them.
//
// reviseFormat takes the APPROVED recommendation for a brief, applies its proposed changes to the
// format it recommended, and writes the result as a NEW VERSION of that format. The revised lines
// go through the same brand-rule checks as the first generation - the mechanical ones in
// shared/brandrules.ts and the model's rule-by-rule pass - so a change the room proposed that
// would break a rule is rejected and rewritten before anyone sees it, exactly as at generation.
//
// What it still does NOT do, and nothing here should be read as claiming otherwise: no video is
// rendered. A format is a shot list played by the sequence player, and a revision is a new shot
// list. The loop that is now closed is brief -> formats -> testers -> room -> approval -> revised
// format, not anything that produces an MP4.
import { createClientFromRequest } from "npm:@base44/sdk";
import { signedInUser } from "../../shared/auth.ts";
import { byId, isId, json, readBody, where, type Rec } from "../../shared/http.ts";
import { banned, MAX_LINE, violations } from "../../shared/brandrules.ts";

const SHOTS = 3;

Deno.serve(async (req: Request) => {
  try {
    const body = await readBody(req);
    if (!body || !isId(body.briefId)) return json({ error: "briefId is required" }, 400);
    const base44 = createClientFromRequest(req);
    if (!(await signedInUser(base44))) return json({ error: "Sign in to revise a format." }, 401);
    const db = base44.asServiceRole.entities;

    const brief = await byId(db.Brief, body.briefId);
    if (!brief) return json({ error: "brief not found" }, 404);

    // The decision this revision acts on: the newest APPROVED recommendation for this brief.
    // A rejected one is not a mandate, and an unapproved one has not been seen by a person.
    const recs = (await where(db.Recommendation, { briefId: brief.id })).filter((r) => r.status === "approved");
    if (!recs.length) {
      return json({ error: "No approved recommendation yet. A person approves the Scorer's recommendation first; this applies what they approved." }, 409);
    }
    const when = (r: Rec) => Date.parse(String(r.approvedAt ?? r.created_date ?? r.updated_date ?? "")) || 0;
    const rec = recs.sort((a, b) => when(b) - when(a))[0];

    const changes: string[] = (rec.proposedChanges ?? []).map((c: unknown) => String(c).trim()).filter(Boolean);
    if (!changes.length) {
      return json({ error: "The approved recommendation proposed no changes, so there is nothing to apply.", recommendationId: rec.id }, 409);
    }

    // The format it recommended, at its newest version.
    const all = await where(db.Format, { briefId: brief.id });
    if (!all.length) return json({ error: "this brief has no formats" }, 404);
    const norm = (s: string) => String(s).toLowerCase().replace(/[^a-z]/g, "");
    const family = all.filter((f) =>
      (rec.formatId && f.id === rec.formatId) ||
      (rec.formatName && norm(f.name) === norm(rec.formatName)) ||
      (rec.formatId && all.find((x) => x.id === rec.formatId) && f.key === all.find((x) => x.id === rec.formatId)!.key)
    );
    const pool = family.length ? family : all;
    const target = pool.sort((a, b) => (Number(b.version) || 0) - (Number(a.version) || 0))[0];
    const siblings = all.filter((f) => f.key === target.key);
    const current = siblings.sort((a, b) => (Number(b.version) || 0) - (Number(a.version) || 0))[0] ?? target;

    const rules: string[] = (brief.brandRules ?? []).map((r: unknown) => String(r)).filter((r: string) => r.trim());
    const ban = banned(rules);
    const assets: Rec[] = (brief.assets ?? []).filter((a: Rec) => a?.url);
    const assetList = assets.map((a, i) => `${i}: ${a.kind} "${a.label || "unlabelled"}"`).join("\n");
    const shotNow = (current.shots ?? []).map((s: Rec, i: number) => `shot ${i + 1}: asset "${s.assetLabel || "unlabelled"}", line "${s.line}"`).join("\n");

    const schema = {
      type: "object",
      properties: {
        shots: {
          type: "array",
          items: {
            type: "object",
            properties: { asset: { type: "integer" }, line: { type: "string" } },
            required: ["asset", "line"],
          },
        },
        applied: { type: "array", items: { type: "string" } },
      },
      required: ["shots", "applied"],
    };

    const basePrompt = `You revise one 6-second ad hook. It is exactly ${SHOTS} shots of 2 seconds, one short on-screen line per shot (max ${MAX_LINE} characters, no hashtags, no emoji).

This format was tested on real people. A research team studied how they reacted, proposed changes, and a person approved them. Apply those changes. Change only what they ask for: keep every line and every asset the changes do not touch, word for word.

Format: ${current.name}
Product: ${brief.product}
Benefit: ${brief.benefit}
Audience: ${brief.audience}
Call to action (shown on the last shot, do not repeat it in the lines): ${brief.cta}

The format as it stands:
${shotNow}

The approved changes:
${changes.map((c) => `- ${c}`).join("\n")}

Brand rules (every line must obey all of them):
${rules.map((r) => `- ${r}`).join("\n") || "- none given"}

Assets you may use, by index (use -1 for the brand logo):
${assetList}

Return all ${SHOTS} shots in order, and in "applied" one short sentence per change saying what you did about it. If a change cannot be made without breaking a brand rule, do not make it: say so in "applied" and leave that part as it was.`;

    const rejected: string[] = [];
    let prompt = basePrompt;
    let result: Rec | null = null;

    for (let attempt = 0; attempt < 3; attempt++) {
      const out = await base44.asServiceRole.integrations.Core.InvokeLLM({ prompt, response_json_schema: schema });
      const data: Rec = typeof out === "string" ? JSON.parse(out) : out;
      const problems: string[] = [];

      if (!Array.isArray(data.shots) || data.shots.length !== SHOTS) {
        problems.push(`must have exactly ${SHOTS} shots`);
      } else {
        for (const s of data.shots) {
          const v = violations(String(s.line ?? ""), ban, rules);
          if (v.length) {
            problems.push(`line "${s.line}" ${v.join("; ")}`);
            rejected.push(`"${s.line}" (${v.join("; ")})`);
          }
          if (!Number.isInteger(s.asset) || s.asset < -1 || s.asset >= assets.length) {
            problems.push(`asset index ${s.asset} does not exist`);
          }
        }
      }

      // The same second check the generator runs: the model reads every line against every rule
      // and quotes the rule it blocks on. A revision gets no easier ride than a first draft.
      if (problems.length === 0 && rules.length) {
        const lines = data.shots.map((s: Rec) => String(s.line));
        const checkOut = await base44.asServiceRole.integrations.Core.InvokeLLM({
          prompt: `You are a brand compliance checker. Check each on-screen ad line against every brand rule.
Brand rules:
${rules.map((r, i) => `${i + 1}. ${r}`).join("\n")}
Product benefit the brand itself states (lines may say this): ${brief.benefit}
Lines:
${lines.map((l: string, i: number) => `${i}: ${l}`).join("\n")}
For each line answer "pass" or "block". Block only a clear violation of a specific rule, and copy that rule's text exactly into "rule". A line that makes no product claim (a question, a scene, a situation) does not break a rule about which claims are allowed. Rules about the call to action or the assets do not apply to these lines. Return one result per line, same order.`,
          response_json_schema: { type: "object", properties: { results: { type: "array", items: { type: "object", properties: { index: { type: "integer" }, verdict: { type: "string", enum: ["pass", "block"] }, rule: { type: "string" } }, required: ["index", "verdict"] } } }, required: ["results"] },
        });
        const check: Rec = typeof checkOut === "string" ? JSON.parse(checkOut) : checkOut;
        for (const r of check.results ?? []) {
          const line = lines[r.index];
          if (line === undefined || r.verdict !== "block") continue;
          const why = `blocked by the brand rule: ${String(r.rule || "rule not quoted").slice(0, 160)}`;
          problems.push(`line "${line}" ${why}`);
          rejected.push(`"${line}" (${why})`);
        }
      }

      if (problems.length === 0) {
        result = data;
        break;
      }
      prompt = `${basePrompt}\n\nYour previous answer was rejected for these reasons. Rewrite and fix every one:\n${problems.map((p) => `- ${p}`).join("\n")}`;
    }

    if (!result) {
      return json({ error: "The approved changes could not be written inside the brand rules after 3 tries. Nothing was saved, and the format is unchanged.", rejected }, 422);
    }

    const version = Math.max(0, ...all.map((f) => Number(f.version) || 0)) + 1;
    const shots = result.shots.map((s: Rec) => {
      const a = s.asset === -1 ? { url: brief.logoUrl, kind: "image", label: "Logo" } : assets[s.asset];
      return { assetUrl: a.url, assetKind: a.kind, assetLabel: a.label ?? "", line: String(s.line).trim() };
    });
    const saved = await db.Format.create({
      briefId: brief.id,
      key: current.key,
      name: current.name,
      shots,
      cta: brief.cta,
      version,
      rejectedLines: rejected,
    });

    return json({
      format: saved,
      version,
      fromVersion: Number(current.version) || 1,
      recommendationId: rec.id,
      appliedChanges: (result.applied ?? []).map((a: unknown) => String(a)),
      rejectedLines: rejected,
    });
  } catch (e) {
    return json({ error: `reviseFormat failed: ${(e as Error).message}` }, 500);
  }
});
