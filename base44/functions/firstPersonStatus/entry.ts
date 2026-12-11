// firstPersonStatus {cutId} -> {cutId, state, videoUrl, label, jobId, pollSeconds, elapsedSec, message}
// One authoritative poll of the VEED Fabric job started by generateFirstPersonFormat, and the
// place where the result is written to the format record (Cut.videoUrl).
//
// state is what the format screen should show:
//   "generating" - VEED is still working; poll again in pollSeconds
//   "generated"  - done; videoUrl is the VEED render, label "Generated with VEED"
//   "fallback"   - failed, cancelled, or past the 3 minute deadline; play the recorded clip
//   "none"       - no VEED job was ever started for this format
// The label is only ever "Generated with VEED" when VEED actually produced the file.
//
// A render takes a minute or two, so the loop lives in the browser: it calls this every
// pollSeconds until state is no longer "generating". The deadline is decided here, server
// side, from Cut.veedStartedAt, so a page reload cannot reset it.
import { createClientFromRequest } from "npm:@base44/sdk";
import { secrets } from "base44:runtime";
import { byId, isId, json, readBody } from "../../shared/http.ts";
import { VEED_POLL_SECONDS, VeedClient, VeedError } from "../../shared/veed.ts";

/** Flinch's own rule: past this, stop waiting and play the recorded clip. */
export const DEADLINE_SEC = 180;

export const FALLBACK_VIDEO_URL = "/recorded/first_person.mp4";
export const GENERATED_LABEL = "Generated with VEED";
export const FALLBACK_LABEL = "recorded";

export default async function handler(req: Request): Promise<Response> {
  try {
    const body = await readBody(req);
    if (!body || !isId(body.cutId)) return json({ error: "cutId is required" }, 400);

    const db = createClientFromRequest(req).asServiceRole.entities;
    const cut = await byId(db.Cut, body.cutId);
    if (!cut) return json({ error: "cut not found" }, 404);

    const base = { cutId: cut.id, jobId: cut.veedJobId ?? null, pollSeconds: VEED_POLL_SECONDS };

    // Already settled on an earlier poll.
    if (cut.veedStatus === "COMPLETED" && cut.videoUrl) {
      return json({ ...base, state: "generated", videoUrl: cut.videoUrl, label: GENERATED_LABEL, message: "" });
    }
    if (cut.veedStatus === "FALLBACK") {
      return json({
        ...base,
        state: "fallback",
        videoUrl: FALLBACK_VIDEO_URL,
        label: FALLBACK_LABEL,
        message: cut.veedError || "",
      });
    }
    if (!isId(cut.veedJobId)) {
      return json({ ...base, state: "none", videoUrl: cut.videoUrl ?? null, label: "", message: "No VEED job was started for this format." });
    }

    const startedMs = Date.parse(cut.veedStartedAt ?? "");
    const elapsedSec = Number.isNaN(startedMs) ? 0 : Math.max(0, Math.round((Date.now() - startedMs) / 1000));

    const apiKey = await secrets.get("VEED_API_KEY");
    if (!apiKey) {
      const message = "VEED_API_KEY not set, so the VEED job cannot be checked.";
      await db.Cut.update(cut.id, { veedStatus: "FALLBACK", veedError: message, videoSource: "recorded" });
      return json({ ...base, state: "fallback", videoUrl: FALLBACK_VIDEO_URL, label: FALLBACK_LABEL, elapsedSec, message });
    }

    let job: Awaited<ReturnType<VeedClient["getFabricJob"]>>;
    try {
      job = await new VeedClient(apiKey).getFabricJob(cut.veedJobId);
    } catch (e) {
      if (!(e instanceof VeedError)) throw e;
      // A rate limit or a blip is not a failed render: keep waiting until the deadline.
      const transient = e.status === 0 || e.status === 429 || e.status >= 500;
      if (transient && elapsedSec < DEADLINE_SEC) {
        return json({
          ...base,
          state: "generating",
          videoUrl: null,
          label: "",
          elapsedSec,
          pollSeconds: e.retryAfterSec ?? VEED_POLL_SECONDS,
          message: e.message,
        });
      }
      await db.Cut.update(cut.id, { veedStatus: "FALLBACK", veedError: e.message, videoSource: "recorded" });
      return json({ ...base, state: "fallback", videoUrl: FALLBACK_VIDEO_URL, label: FALLBACK_LABEL, elapsedSec, message: e.message });
    }

    if (job.status === "COMPLETED" && job.videoUrl) {
      // VEED output URLs are presigned and expire (24 h by default), so this is the live link,
      // not an archive. Re-generate, or copy it into Base44 storage, if the demo is later.
      await db.Cut.update(cut.id, {
        videoUrl: job.videoUrl,
        veedStatus: "COMPLETED",
        videoSource: "veed",
        veedError: "",
      });
      return json({ ...base, state: "generated", videoUrl: job.videoUrl, label: GENERATED_LABEL, elapsedSec, message: "" });
    }

    if (job.status === "FAILED" || job.status === "CANCELLED" || (job.status === "COMPLETED" && !job.videoUrl)) {
      const message = job.status === "COMPLETED"
        ? "VEED reported the job complete but returned no video URL."
        : `VEED ${job.status.toLowerCase()}: ${job.errorCode ?? "no code"} ${job.errorMessage ?? ""}`.trim();
      await db.Cut.update(cut.id, { veedStatus: "FALLBACK", veedError: message, videoSource: "recorded" });
      return json({ ...base, state: "fallback", videoUrl: FALLBACK_VIDEO_URL, label: FALLBACK_LABEL, elapsedSec, message });
    }

    if (elapsedSec >= DEADLINE_SEC) {
      const message = `VEED was still rendering after ${DEADLINE_SEC}s, so this format plays the recorded clip.`;
      await db.Cut.update(cut.id, { veedStatus: "FALLBACK", veedError: message, videoSource: "recorded" });
      return json({ ...base, state: "fallback", videoUrl: FALLBACK_VIDEO_URL, label: FALLBACK_LABEL, elapsedSec, message });
    }

    await db.Cut.update(cut.id, { veedStatus: "PROCESSING" });
    return json({ ...base, state: "generating", videoUrl: null, label: "", elapsedSec, message: "" });
  } catch (e) {
    return json({ error: `firstPersonStatus failed: ${(e as Error).message}` }, 500);
  }
}
