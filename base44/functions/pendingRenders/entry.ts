// pendingRenders {} -> {jobs: [{cutId, studyId, version, caption, shots: [{id, videoUrl, durationSec}]}], skipped}
// Called only by the laptop render worker (tools/render/worker.mjs, PLAN risk 1 option B).
// Header x-render-token must equal the RENDER_TOKEN secret.
// A job is a Cut with origin "editor", status "approved" and no videoUrl yet; shots are in shotIds order.
import { createClientFromRequest } from "npm:@base44/sdk";
import { secrets } from "base44:runtime";
import { json, type Rec, where } from "../../shared/http.ts";

function sameToken(a: string, b: string): boolean {
  if (a.length !== b.length) return false;
  let diff = 0;
  for (let i = 0; i < a.length; i++) diff |= a.charCodeAt(i) ^ b.charCodeAt(i);
  return diff === 0;
}

export default async function handler(req: Request): Promise<Response> {
  try {
    const expected = await secrets.get("RENDER_TOKEN");
    if (!expected) return json({ error: "RENDER_TOKEN not set" }, 500);
    if (!sameToken(req.headers.get("x-render-token") ?? "", expected)) return json({ error: "unauthorized" }, 401);

    const db = createClientFromRequest(req).asServiceRole.entities;
    const cuts = (await where(db.Cut, { origin: "editor", status: "approved" })).filter((c) => !c.videoUrl);

    const shotsByStudy = new Map<string, Rec[]>();
    const jobs: Rec[] = [];
    const skipped: Rec[] = [];
    for (const cut of cuts) {
      if (!shotsByStudy.has(cut.studyId)) shotsByStudy.set(cut.studyId, await where(db.Shot, { studyId: cut.studyId }));
      const studyShots = shotsByStudy.get(cut.studyId)!;
      const shotIds: string[] = Array.isArray(cut.shotIds) ? cut.shotIds : [];
      const shots = shotIds.map((id) => studyShots.find((s) => s.id === id));
      const missing = shotIds.filter((_, i) => !shots[i]?.videoUrl);
      if (shotIds.length === 0 || missing.length) {
        skipped.push({ cutId: cut.id, reason: shotIds.length ? `shots missing or without video: ${missing.join(", ")}` : "cut has no shots" });
        continue;
      }
      jobs.push({
        cutId: cut.id,
        studyId: cut.studyId,
        version: cut.version,
        caption: cut.caption ?? "",
        shots: shots.map((s) => ({ id: s!.id, videoUrl: s!.videoUrl, durationSec: s!.durationSec ?? null })),
      });
    }
    return json({ jobs, skipped });
  } catch (e) {
    return json({ error: `pendingRenders failed: ${(e as Error).message}` }, 500);
  }
}
