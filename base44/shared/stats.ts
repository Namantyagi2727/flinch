// Proportions with uncertainty. Pure: no npm or base44 imports.

export type Interval = { rate: number; lo: number; hi: number };

export type ViewerSessionLike = {
  completed: boolean;
  recallScore: 0 | 1 | null;
  mainMeasureScore: 0 | 1 | null;
};

const clamp01 = (x: number) => Math.min(1, Math.max(0, x));

/** Wilson score interval for successes out of n. n = 0 gives the widest interval. */
export function wilson(successes: number, n: number, z = 1.96): Interval {
  if (n <= 0) return { rate: 0, lo: 0, hi: 1 };
  const p = successes / n;
  const z2 = z * z;
  const denom = 1 + z2 / n;
  const center = (p + z2 / (2 * n)) / denom;
  const margin = (z * Math.sqrt((p * (1 - p)) / n + z2 / (4 * n * n))) / denom;
  return { rate: p, lo: clamp01(center - margin), hi: clamp01(center + margin) };
}

/** Newcombe hybrid score interval for rate(a) - rate(b). */
export function diffInterval(
  a: { s: number; n: number },
  b: { s: number; n: number },
  z = 1.96,
): { diff: number; lo: number; hi: number; separable: boolean } {
  const wa = wilson(a.s, a.n, z);
  const wb = wilson(b.s, b.n, z);
  const diff = wa.rate - wb.rate;
  const lo = diff - Math.sqrt((wa.rate - wa.lo) ** 2 + (wb.hi - wb.rate) ** 2);
  const hi = diff + Math.sqrt((wa.hi - wa.rate) ** 2 + (wb.rate - wb.lo) ** 2);
  return { diff, lo, hi, separable: lo > 0 || hi < 0 };
}

/** Successes and n over sessions that have a score (null = unscored, excluded). */
export function scored(sessions: ViewerSessionLike[], key: "recallScore" | "mainMeasureScore") {
  const vals = sessions.map((x) => x[key]).filter((v) => v === 0 || v === 1);
  return { s: vals.filter((v) => v === 1).length, n: vals.length };
}

export function summarizeCut(sessions: ViewerSessionLike[]) {
  const n = sessions.length;
  const completed = sessions.filter((x) => x.completed).length;
  const recall = scored(sessions, "recallScore");
  const main = scored(sessions, "mainMeasureScore");
  const mainCi = wilson(main.s, main.n);
  return {
    n,
    completed,
    completionRate: n ? completed / n : 0,
    recallRate: wilson(recall.s, recall.n).rate,
    mainRate: mainCi.rate,
    ci95Main: [mainCi.lo, mainCi.hi] as [number, number],
  };
}
