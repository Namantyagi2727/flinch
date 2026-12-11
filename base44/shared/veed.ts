// VEED Fabric 1.0: a small REST client for the one endpoint Flinch uses.
// No npm or base44:runtime imports: runs under Deno (functions) and Node 23 (tests).
//
// Verified against https://api.veed.io/openapi.yaml:
//   POST /v1/fabric-1.0            -> 202 { data: { job_id, credits_estimated } }
//   GET  /v1/fabric-1.0/{job_id}   -> 200 { data: { status, result?: { video: { url } }, error? } }
// Request body is additionalProperties:false with exactly three required fields:
//   image_url, audio_url (public https URLs, no login), resolution ("720p" | "480p").
// There is no model-name field and no webhook field. Auth is "Authorization: Bearer vp_...".
// Errors come back as { error: { code, message, request_id, details } }.
// The spec advertises a 10 s poll interval (x-veed-poll-interval-seconds) and says a render
// usually takes a minute or two. Output URLs are presigned and expire (24 h by default).
//
// /v1/fabric-h3 is the other Fabric model; it caps audio at 14 s. Flinch does not use it.

export const VEED_BASE = "https://api.veed.io";
export const VEED_FABRIC_PATH = "/v1/fabric-1.0";
/** The spec's own advertised poll interval, x-veed-poll-interval-seconds. */
export const VEED_POLL_SECONDS = 10;

export type VeedResolution = "720p" | "480p";
export type VeedStatus = "PROCESSING" | "COMPLETED" | "FAILED" | "CANCELLED";

const RESOLUTIONS: VeedResolution[] = ["720p", "480p"];
const STATUSES: VeedStatus[] = ["PROCESSING", "COMPLETED", "FAILED", "CANCELLED"];

export const isResolution = (x: unknown): x is VeedResolution => RESOLUTIONS.includes(x as VeedResolution);
export const isStatus = (x: unknown): x is VeedStatus => STATUSES.includes(x as VeedStatus);

/** VEED needs a public https URL it can fetch without a login. */
export function isPublicHttpsUrl(x: unknown): x is string {
  if (typeof x !== "string" || x.trim() === "") return false;
  let u: URL;
  try {
    u = new URL(x.trim());
  } catch {
    return false;
  }
  if (u.protocol !== "https:") return false;
  const host = u.hostname.toLowerCase();
  if (host === "localhost" || host.endsWith(".localhost") || host === "127.0.0.1" || host === "[::1]") return false;
  return host.includes(".");
}

export class VeedError extends Error {
  status: number;
  code: string;
  body: string;
  /** Seconds to wait, from Retry-After on a 429. */
  retryAfterSec: number | null;

  // status 0 = network failure or timeout (no HTTP response).
  constructor(status: number, code: string, message: string, body = "", retryAfterSec: number | null = null) {
    super(message);
    this.name = "VeedError";
    this.status = status;
    this.code = code;
    this.body = body;
    this.retryAfterSec = retryAfterSec;
  }
}

/** A person-readable line for each failure we expect to meet. */
export function veedMessage(status: number, code: string, message: string, retryAfterSec: number | null): string {
  if (status === 0) return `VEED is unreachable: ${message}`;
  if (status === 401) return "VEED rejected the API key (401). Check VEED_API_KEY.";
  if (status === 402) return "VEED has no credits left for this account (402).";
  if (status === 404) return "VEED does not know this job id (404).";
  if (status === 429) {
    return `VEED is rate limiting us (429)${retryAfterSec ? `; retry in ${retryAfterSec}s` : ""}.`;
  }
  return `VEED: ${status}${code ? ` ${code}` : ""}${message ? ` ${message}` : ""}`.trim();
}

type FetchFn = (url: string, init?: RequestInit) => Promise<Response>;
// deno-lint-ignore no-explicit-any
type Rec = Record<string, any>;

export class VeedClient {
  apiKey: string;
  fetchFn: FetchFn;
  base: string;
  timeoutMs: number;

  constructor(apiKey: string, fetchFn: FetchFn = (u, i) => fetch(u, i), base: string = VEED_BASE, timeoutMs = 20000) {
    this.apiKey = apiKey;
    this.fetchFn = fetchFn;
    this.base = base.replace(/\/+$/, "");
    this.timeoutMs = timeoutMs;
  }

  private async request(path: string, init: RequestInit = {}): Promise<Rec | null> {
    let res: Response;
    let text: string;
    const ctrl = new AbortController();
    const timer = setTimeout(() => ctrl.abort(new Error("timeout")), this.timeoutMs);
    try {
      res = await this.fetchFn(`${this.base}${path}`, {
        ...init,
        headers: {
          Authorization: `Bearer ${this.apiKey}`,
          "Content-Type": "application/json",
          Accept: "application/json",
        },
        signal: ctrl.signal,
      });
      text = await res.text();
    } catch (e) {
      const m = e instanceof Error ? e.message : String(e);
      throw new VeedError(0, "unreachable", veedMessage(0, "unreachable", m, null), m);
    } finally {
      clearTimeout(timer);
    }

    let parsed: Rec | null = null;
    if (text) {
      try {
        const v = JSON.parse(text);
        parsed = v && typeof v === "object" && !Array.isArray(v) ? (v as Rec) : null;
      } catch {
        parsed = null;
      }
    }

    if (!res.ok) {
      const code = String(parsed?.error?.code ?? "");
      const msg = String(parsed?.error?.message ?? "");
      const raw = res.headers?.get?.("Retry-After") ?? null;
      const retry = raw != null && /^\d+$/.test(raw.trim()) ? Number(raw.trim()) : null;
      throw new VeedError(res.status, code, veedMessage(res.status, code, msg, retry), text, retry);
    }
    return parsed;
  }

  /** Submit a Fabric 1.0 job. Returns the job id to poll. */
  async submitFabric(
    input: { imageUrl: string; audioUrl: string; resolution?: VeedResolution },
  ): Promise<{ jobId: string; creditsEstimated: number | null }> {
    const resolution: VeedResolution = input.resolution ?? "720p";
    const data = (await this.request(VEED_FABRIC_PATH, {
      method: "POST",
      body: JSON.stringify({ image_url: input.imageUrl, audio_url: input.audioUrl, resolution }),
    }))?.data as Rec | undefined;
    const jobId = typeof data?.job_id === "string" ? data.job_id : "";
    if (!jobId) throw new VeedError(502, "no_job_id", "VEED accepted the job but returned no job_id.");
    const credits = Number(data?.credits_estimated);
    return { jobId, creditsEstimated: Number.isFinite(credits) ? credits : null };
  }

  /** One poll of a Fabric 1.0 job. */
  async getFabricJob(jobId: string): Promise<{
    status: VeedStatus;
    videoUrl: string | null;
    errorCode: string | null;
    errorMessage: string | null;
  }> {
    const data = (await this.request(`${VEED_FABRIC_PATH}/${encodeURIComponent(jobId)}`, { method: "GET" }))
      ?.data as Rec | undefined;
    const raw = typeof data?.status === "string" ? data.status.toUpperCase() : "";
    if (!isStatus(raw)) {
      throw new VeedError(502, "bad_status", `VEED returned an unknown job status: ${raw || "(none)"}`);
    }
    const url = data?.result?.video?.url;
    return {
      status: raw,
      videoUrl: typeof url === "string" && url ? url : null,
      errorCode: typeof data?.error?.code === "string" ? data.error.code : null,
      errorMessage: typeof data?.error?.message === "string" ? data.error.message : null,
    };
  }
}
