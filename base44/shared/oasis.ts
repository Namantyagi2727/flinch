// Oasis message formats (docs/CONTRACT.md) and a small REST client.
// No npm or base44:runtime imports: runs under Deno and Node 23 tests.

export const OASIS_BASE = "https://api.joinoasis.com/api/v1";

// Answers go inside "..." on one line: swap double quotes, flatten newlines.
export function quoteSafe(text: string): string {
  return String(text ?? "").replace(/"/g, "'").replace(/\s*[\r\n]+\s*/g, " ").trim();
}

export function viewerAnswerMessage(s: {
  studyId: string;
  sessionId: string;
  cutName: string;
  cutVersion: number;
  secondsWatched: number;
  completed: boolean;
  recallAnswer: string;
  productAnswer: string;
}): string {
  return (
    `[study:${s.studyId}][session:${s.sessionId}] cut=${s.cutName} v${s.cutVersion} ` +
    `watched=${Math.round(Number(s.secondsWatched) || 0)}s completed=${Boolean(s.completed)} ` +
    `recall="${quoteSafe(s.recallAnswer)}" product="${quoteSafe(s.productAnswer)}"`
  );
}

function escapeRegExp(s: string): string {
  return s.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
}

// Matches `[session:<id>] FOLLOWUP: <q>` anywhere in the text; the question runs to end of line.
export function parseFollowup(text: string, sessionId: string): string | null {
  const re = new RegExp(`\\[session:${escapeRegExp(sessionId)}\\]\\s*FOLLOWUP:[ \\t]*([^\\r\\n]*)`, "i");
  const m = re.exec(String(text ?? ""));
  const q = m?.[1]?.trim();
  return q ? q : null;
}

// Last fenced ```json or ``` block that parses to a JSON object; else null.
export function lastJsonBlock(text: string): Record<string, unknown> | null {
  const blocks = [...String(text ?? "").matchAll(/```(?:json)?[ \t]*\r?\n([\s\S]*?)```/gi)];
  for (let i = blocks.length - 1; i >= 0; i--) {
    try {
      const v = JSON.parse(blocks[i][1]);
      if (v && typeof v === "object" && !Array.isArray(v)) return v as Record<string, unknown>;
    } catch {
      // not JSON; try the previous block
    }
  }
  return null;
}

// Oasis list-item field names are not documented; POST response uses `content`.
export function messageText(m: Record<string, unknown>): string {
  const v = m?.content ?? m?.text ?? "";
  return typeof v === "string" ? v : String(v);
}

export function followupStatus(
  sentAtIso: string | null,
  found: string | null,
  now: Date,
  timeoutSec = 90,
): "waiting" | "ready" | "timeout" {
  if (found) return "ready";
  if (!sentAtIso) return "waiting";
  const sent = Date.parse(sentAtIso);
  if (Number.isNaN(sent)) return "waiting";
  return now.getTime() - sent > timeoutSec * 1000 ? "timeout" : "waiting";
}

export class OasisError extends Error {
  status: number;
  body: string;
  // status 0 = network failure or timeout (no HTTP response).
  constructor(status: number, body: string) {
    super(status === 0 ? "Oasis: unreachable" : `Oasis: ${status}`);
    this.name = "OasisError";
    this.status = status;
    this.body = body;
  }
}

type FetchFn = (url: string, init?: RequestInit) => Promise<Response>;

export class OasisClient {
  apiKey: string;
  fetchFn: FetchFn;
  base: string;
  timeoutMs: number;

  constructor(
    apiKey: string,
    fetchFn: FetchFn = (u, i) => fetch(u, i),
    base: string = OASIS_BASE,
    timeoutMs = 15000,
  ) {
    this.apiKey = apiKey;
    this.fetchFn = fetchFn;
    this.base = base.replace(/\/+$/, "");
    this.timeoutMs = timeoutMs;
  }

  private async request(path: string, init: RequestInit = {}): Promise<unknown> {
    let res: Response;
    let text: string;
    const ctrl = new AbortController();
    const timer = setTimeout(() => ctrl.abort(new Error("timeout")), this.timeoutMs);
    try {
      res = await this.fetchFn(`${this.base}${path}`, {
        ...init,
        headers: { "X-API-Key": this.apiKey, "Content-Type": "application/json", Accept: "application/json" },
        signal: ctrl.signal,
      });
      text = await res.text();
    } catch (e) {
      throw new OasisError(0, e instanceof Error ? e.message : String(e));
    } finally {
      clearTimeout(timer);
    }
    if (!res.ok) throw new OasisError(res.status, text);
    if (!text) return null;
    try {
      return JSON.parse(text);
    } catch {
      return null;
    }
  }

  async postMessage(roomId: string, content: string, mentions: string[], idempotencyKey: string): Promise<{ id: string }> {
    const data = (await this.request(`/rooms/${encodeURIComponent(roomId)}/messages`, {
      method: "POST",
      body: JSON.stringify({ content, mentions, idempotency_key: idempotencyKey }),
    })) as Record<string, any> | null;
    const id = data?.id ?? data?.message?.id ?? "";
    return { id: String(id) };
  }

  async listMessages(roomId: string, opts: { limit?: number; before?: string } = {}): Promise<Record<string, unknown>[]> {
    const q = new URLSearchParams();
    if (opts.limit != null) q.set("limit", String(opts.limit));
    if (opts.before) q.set("before", opts.before);
    const qs = q.toString();
    const data = (await this.request(`/rooms/${encodeURIComponent(roomId)}/messages${qs ? `?${qs}` : ""}`, {
      method: "GET",
    })) as any;
    if (Array.isArray(data)) return data;
    const list = data?.messages ?? data?.items ?? data?.data;
    return Array.isArray(list) ? list : [];
  }
}
