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
  const sigs: SignalLike[] = signals.map((s: Rec) => ({ formatId: s.formatId, camera: s.camera === true, finished: s.finished === true, seconds: Array.isArray(s.seconds) ? s.seconds : [] }));

  // Signals belong to the Format RECORD they were measured against, and a revision is a new record.
  // So the moment an approved change is applied, the newest version of that format has no signals of
  // its own: it would score 0.0 with 0 testers, flatten its chart, lose its flinch moments and sort
  // to the bottom of the ranking. The winning format would appear to collapse at the exact moment we
  // improved it, and the measured evidence for it would vanish from the page.
  //
  // Every version is summarised instead, newest first. The numbers on show are the newest version
  // that was actually watched, together with the shots that version was made of, so a curve and the
  // shot bands under it always describe the same cut. Which version is live, and which one the
  // numbers come from, are both reported so the dashboard can say so plainly.
  const byKey = new Map<string, Rec[]>();
  for (const f of formats) {
    const k = String(f.key ?? f.id);
    byKey.set(k, [...(byKey.get(k) ?? []), f]);
  }
  const rows = [...byKey.values()].map((group) => {
    const versions = [...group].sort((a, b) => (Number(b.version) || 0) - (Number(a.version) || 0));
    const sums = versions.map((f: Rec) => ({
      record: f,
      version: Number(f.version) || 1,
      summary: summarizeFormat(f.id, sigs),
    }));
    const liveOne = sums[0];
    const measuredOne = sums.find((v) => v.summary.viewers > 0) ?? liveOne;
    return {
      ...measuredOne.summary,
      name: liveOne.record.name,
      key: liveOne.record.key,
      cta: liveOne.record.cta ?? "",
      // The shots that were on screen for the numbers above, not necessarily the ones live now.
      shots: measuredOne.record.shots ?? [],
      liveShots: liveOne.record.shots ?? [],
      version: liveOne.version,
      measuredVersion: measuredOne.version,
      liveFormatId: liveOne.record.id,
      liveHasPasses: liveOne.summary.viewers > 0,
      // Newest first, so a dashboard can show what changed between two versions that were both watched.
      history: sums
        .filter((v) => v.summary.viewers > 0)
        .map((v) => ({ version: v.version, formatId: v.record.id, score: v.summary.score, avgEngagement: v.summary.avgEngagement, testers: v.summary.testers, viewers: v.summary.viewers, finishedShare: v.summary.finishedShare, moments: v.summary.moments.length })),
    };
  });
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
