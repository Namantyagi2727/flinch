// engagement {briefId} -> {formats: [{formatId, name, key, shots, cta, testers, viewers, finished, finishedShare,
//   perSecond: [{second, engagement, awayShare, testers}], avgEngagement, score, moments}], testers, recommendation}
// For the dashboard. Signed-in only. Formats are sorted by format score, best first.
import { createClientFromRequest } from "npm:@base44/sdk";
import { signedInUser } from "../../shared/auth.ts";
import { byId, isId, json, readBody, where } from "../../shared/http.ts";
import { loadEngagement } from "../../shared/study.ts";

Deno.serve(async (req: Request) => {
  try {
    const body = await readBody(req);
    if (!body || !isId(body.briefId)) return json({ error: "briefId is required" }, 400);
    const base44 = createClientFromRequest(req);
    if (!(await signedInUser(base44))) return json({ error: "Sign in to see results." }, 401);
    const db = base44.asServiceRole.entities;
    const brief = await byId(db.Brief, body.briefId);
    if (!brief) return json({ error: "brief not found" }, 404);
    const data = await loadEngagement(db, brief.id);
    const recs = await where(db.Recommendation, { briefId: brief.id });
    recs.sort((a, b) => String(b.approvedAt ?? "").localeCompare(String(a.approvedAt ?? "")));
    return json({ ...data, recommendation: recs[0] ?? null });
  } catch (e) {
    return json({ error: `engagement failed: ${(e as Error).message}` }, 500);
  }
});
