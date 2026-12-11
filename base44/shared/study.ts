// Loads a brief's formats and signals and summarises them. Shared by the dashboard and the Oasis bridge.
import { summarizeFormat, type FormatSummary, type SignalLike } from "./engagement.ts";
import { where, type Rec } from "./http.ts";

export const ROLES = ["signal", "scene", "researcher", "strategist", "guard", "scorer"] as const;
export const ROLE_NAMES: Record<string, string> = { signal: "Signal Analyst", scene: "Scene Reader", researcher: "Researcher", strategist: "Format Strategist", guard: "Brand Guard", scorer: "Scorer" };

// deno-lint-ignore no-explicit-any
export async function loadEngagement(db: any, briefId: string) {
  const [formats, signals, sessions] = await Promise.all([
    where(db.Format, { briefId }),
    where(db.Signal, { briefId }),
    where(db.Session, { briefId }),
  ]);
  const live = latestPerKey(formats);
  const sigs: SignalLike[] = signals.map((s: Rec) => ({ formatId: s.formatId, camera: s.camera === true, finished: s.finished === true, seconds: Array.isArray(s.seconds) ? s.seconds : [] }));
  const rows: (FormatSummary & { name: string; key: string; shots: Rec[]; cta: string })[] = live.map((f: Rec) => ({
    ...summarizeFormat(f.id, sigs),
    name: f.name,
    key: f.key,
    shots: f.shots ?? [],
    cta: f.cta ?? "",
  }));
  rows.sort((a, b) => b.score - a.score);
  return {
    formats: rows,
    testers: { started: sessions.length, completed: sessions.filter((s: Rec) => s.completed).length, withCamera: sessions.filter((s: Rec) => s.camera).length },
  };
}

export const urlsIn = (text: string): string[] => [...new Set((String(text ?? "").match(/https?:\/\/[^\s)\]>"'`]+/g) ?? []).map((u) => u.replace(/[.,;:]+$/, "")))];

/** The newest version of each format key: a revision replaces only the format it rewrites. */
export function latestPerKey(formats: Rec[]): Rec[] {
  const best = new Map<string, Rec>();
  for (const f of formats) {
    const k = String(f.key ?? f.id);
    const cur = best.get(k);
    if (!cur || (Number(f.version) || 0) > (Number(cur.version) || 0)) best.set(k, f);
  }
  return [...best.values()];
}
