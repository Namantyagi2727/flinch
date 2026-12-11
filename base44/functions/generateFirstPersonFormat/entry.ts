// generateFirstPersonFormat {cutId, imageUrl, audioUrl, resolution?} -> {cutId, jobId, creditsEstimated, resolution}
// Turns the First-person format into a real talking video with VEED's Fabric 1.0 model:
// one face still + one audio clip -> a person speaking to camera. Submit only; the browser
// then polls firstPersonStatus every 10 s (VEED's own advertised interval), because a render
// takes a minute or two and a Base44 function cannot stay open that long.
//
// imageUrl and audioUrl must be PUBLIC https URLs that VEED can fetch without a login:
// VEED has no upload endpoint. Files already uploaded through Base44's file integration
// (see uploadRenderedCut) are public URLs and work here.
//
// The key lives only in the VEED_API_KEY secret, server side. It never reaches the browser.
import { createClientFromRequest } from "npm:@base44/sdk";
import { secrets } from "base44:runtime";
import { byId, isId, json, readBody } from "../../shared/http.ts";
import { isPublicHttpsUrl, isResolution, VeedClient, VeedError, type VeedResolution } from "../../shared/veed.ts";

export default async function handler(req: Request): Promise<Response> {
  try {
    const body = await readBody(req);
    if (!body) return json({ error: "body must be JSON" }, 400);
    if (!isId(body.cutId)) return json({ error: "cutId is required" }, 400);
    if (!isPublicHttpsUrl(body.imageUrl)) {
      return json({ error: "imageUrl must be a public https URL that VEED can fetch without a login" }, 400);
    }
    if (!isPublicHttpsUrl(body.audioUrl)) {
      return json({ error: "audioUrl must be a public https URL that VEED can fetch without a login" }, 400);
    }
    const resolution: VeedResolution = body.resolution == null ? "720p" : body.resolution;
    if (!isResolution(resolution)) return json({ error: 'resolution must be "720p" or "480p"' }, 400);

    const apiKey = await secrets.get("VEED_API_KEY");
    if (!apiKey) {
      // No key: say so plainly. The format screen then falls back to the recorded clip.
      return json({ error: "VEED_API_KEY not set, so this format cannot be generated with VEED." }, 503);
    }

    const db = createClientFromRequest(req).asServiceRole.entities;
    const cut = await byId(db.Cut, body.cutId);
    if (!cut) return json({ error: "cut not found" }, 404);
    if (cut.videoUrl) {
      return json({ error: "this format already has a video", cutId: cut.id, videoUrl: cut.videoUrl }, 409);
    }
    if (cut.veedJobId && cut.veedStatus === "PROCESSING") {
      return json({ error: "a VEED job is already running for this format", cutId: cut.id, jobId: cut.veedJobId }, 409);
    }

    const { jobId, creditsEstimated } = await new VeedClient(apiKey).submitFabric({
      imageUrl: body.imageUrl.trim(),
      audioUrl: body.audioUrl.trim(),
      resolution,
    });

    await db.Cut.update(cut.id, {
      veedJobId: jobId,
      veedStatus: "PROCESSING",
      veedStartedAt: new Date().toISOString(),
      veedError: "",
    });

    return json({ cutId: cut.id, jobId, creditsEstimated, resolution });
  } catch (e) {
    if (e instanceof VeedError) return json({ error: e.message, veedStatus: e.status, veedCode: e.code }, e.status === 0 ? 504 : 502);
    return json({ error: `generateFirstPersonFormat failed: ${(e as Error).message}` }, 500);
  }
}
