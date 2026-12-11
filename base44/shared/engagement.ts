// Engagement score, flinch moments and format score (docs/SPEC-FINAL.md section 6). Pure: no npm or base44 imports.
// A transparent starting formula from camera attention and facial response. It is not a validated measure.

export const SECONDS = 6;
export type Sec = { s: number; face_present: number; looking_at_screen: number; blink: number; head_motion: number; expression_change: number; watched: number };
export type SignalLike = { formatId: string; camera: boolean; finished: boolean; seconds: Sec[] };

const clamp01 = (x: unknown) => (typeof x === "number" && Number.isFinite(x) ? Math.min(1, Math.max(0, x)) : 0);

/** One tester, one second, 0 to 100. */
export function secondScore(x: Sec | undefined): number {
  if (!x || clamp01(x.watched) < 0.5 || clamp01(x.face_present) < 0.5) return 0; // swiped away or no face
  const looking = clamp01(x.looking_at_screen) >= 0.5 ? 50 : 0;
  return looking + 30 * clamp01(x.expression_change) + 20 * (1 - clamp01(x.head_motion));
}

/** A tester looked away or swiped in this second. */
export function lostAttention(x: Sec | undefined): boolean {
  return !x || clamp01(x.watched) < 0.5 || clamp01(x.face_present) < 0.5 || clamp01(x.looking_at_screen) < 0.5;
}

export type FormatSummary = {
  formatId: string;
  testers: number; // testers with camera signals for this format (the average is over these)
  viewers: number; // everyone who was shown this format, camera or not
  finished: number;
  finishedShare: number;
  perSecond: { second: number; engagement: number; awayShare: number; testers: number }[];
  avgEngagement: number;
  score: number;
  moments: { second: number; direction: "up" | "down" | "away"; size: number; testers: number; reason: string }[];
};

export function summarizeFormat(formatId: string, all: SignalLike[]): FormatSummary {
  const mine = all.filter((x) => x.formatId === formatId);
  const cam = mine.filter((x) => x.camera);
  const at = (sig: SignalLike, s: number) => sig.seconds.find((q) => q.s === s);
  const perSecond = [];
  for (let s = 0; s < SECONDS; s++) {
    const scores = cam.map((sig) => secondScore(at(sig, s)));
    const away = cam.filter((sig) => lostAttention(at(sig, s))).length;
    perSecond.push({
      second: s,
      engagement: cam.length ? scores.reduce((a, b) => a + b, 0) / cam.length : 0,
      awayShare: cam.length ? away / cam.length : 0,
      testers: cam.length,
    });
  }
  const moments: FormatSummary["moments"] = [];
  if (cam.length) {
    for (let s = 0; s < SECONDS; s++) {
      const delta = s > 0 ? perSecond[s].engagement - perSecond[s - 1].engagement : 0;
      if (Math.abs(delta) >= 15) {
        moments.push({ second: s, direction: delta > 0 ? "up" : "down", size: Math.round(Math.abs(delta) * 10) / 10, testers: cam.length, reason: `engagement moved ${delta > 0 ? "up" : "down"} ${Math.abs(delta).toFixed(1)} points from the previous second` });
      } else if (perSecond[s].awayShare >= 0.3) {
        moments.push({ second: s, direction: "away", size: Math.round(perSecond[s].awayShare * 100), testers: cam.length, reason: `${Math.round(perSecond[s].awayShare * 100)}% of testers looked away or swiped` });
      }
    }
  }
  const finished = mine.filter((x) => x.finished).length;
  const finishedShare = mine.length ? finished / mine.length : 0;
  const avgEngagement = perSecond.reduce((a, b) => a + b.engagement, 0) / SECONDS;
  return { formatId, testers: cam.length, viewers: mine.length, finished, finishedShare, perSecond, avgEngagement, score: avgEngagement * finishedShare, moments };
}
