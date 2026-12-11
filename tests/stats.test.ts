import { test } from "node:test";
import assert from "node:assert/strict";
import { wilson, diffInterval, summarizeCut } from "../base44/shared/stats.ts";

const near = (a: number, b: number, tol = 0.002) =>
  assert.ok(Math.abs(a - b) <= tol, `${a} not within ${tol} of ${b}`);

test("wilson 8 of 10", () => {
  const w = wilson(8, 10);
  near(w.rate, 0.8, 1e-9);
  near(w.lo, 0.49);
  near(w.hi, 0.943);
});

test("zero n", () => {
  assert.deepEqual(wilson(0, 0), { rate: 0, lo: 0, hi: 1 });
  const s = summarizeCut([]);
  assert.equal(s.n, 0);
  assert.equal(s.completionRate, 0);
  assert.equal(s.recallRate, 0);
  assert.equal(s.mainRate, 0);
  assert.deepEqual(s.ci95Main, [0, 1]);
  const d = diffInterval({ s: 0, n: 0 }, { s: 1, n: 1 });
  assert.ok([d.diff, d.lo, d.hi].every(Number.isFinite));
  assert.equal(d.separable, false);
});

test("one viewer gives a wide interval, no NaN", () => {
  const s = summarizeCut([{ completed: true, recallScore: 1, mainMeasureScore: 1 }]);
  assert.equal(s.mainRate, 1);
  assert.ok(s.ci95Main[0] < 0.5 && s.ci95Main[1] > 0.999);
});

test("diffInterval separable", () => {
  assert.equal(diffInterval({ s: 8, n: 10 }, { s: 2, n: 10 }).separable, true);
});

test("diffInterval not separable", () => {
  const d = diffInterval({ s: 5, n: 10 }, { s: 4, n: 10 });
  near(d.diff, 0.1, 1e-9);
  assert.equal(d.separable, false);
  assert.ok(d.lo < 0 && d.hi > 0);
});

test("summarizeCut excludes unscored sessions from that rate", () => {
  const s = summarizeCut([
    { completed: true, recallScore: 1, mainMeasureScore: 1 },
    { completed: false, recallScore: 0, mainMeasureScore: 0 },
    { completed: true, recallScore: 1, mainMeasureScore: null },
  ]);
  assert.equal(s.n, 3);
  assert.equal(s.completed, 2);
  near(s.completionRate, 2 / 3, 1e-9);
  near(s.recallRate, 2 / 3, 1e-9);
  assert.equal(s.mainRate, 0.5);
  const w = wilson(1, 2);
  assert.deepEqual(s.ci95Main, [w.lo, w.hi]);
});
