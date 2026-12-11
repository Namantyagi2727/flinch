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
  // A phone may now take the test more than once, so a completed SESSION is a pass, not a person.
  // Those are different numbers and the difference matters: "9 testers" when three people tested
  // three times each is a claim we could not defend. people counts distinct testerIds, which is the
  // honest headline; completed stays as the number of passes behind it.
  const done = sessions.filter((s: Rec) => s.completed);
  const idsOf = (rows: Rec[]) => new Set(rows.map((s: Rec) => String(s.testerId ?? "")).filter(Boolean));
  return {
    formats: rows,
    testers: {
      started: sessions.length,
      completed: done.length,
      withCamera: sessions.filter((s: Rec) => s.camera).length,
      people: idsOf(done).size,
      peopleWithCamera: idsOf(done.filter((s: Rec) => s.camera)).size,
      repeatPasses: Math.max(0, done.length - idsOf(done).size),
    },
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
