import { test } from "node:test";
import assert from "node:assert/strict";
import { secondScore, summarizeFormat, type Sec, type SignalLike } from "../base44/shared/engagement.ts";

const sec = (s: number, p: Partial<Sec> = {}): Sec => ({ s, face_present: 1, looking_at_screen: 1, blink: 0, head_motion: 0, expression_change: 0, watched: 1, ...p });
const sig = (seconds: Sec[], p: Partial<SignalLike> = {}): SignalLike => ({ formatId: "f", camera: true, finished: true, seconds, ...p });

test("second score follows the spec", () => {
  assert.equal(secondScore(sec(0)), 70); // looking 50 + steady head 20
  assert.equal(secondScore(sec(0, { expression_change: 1 })), 100);
  assert.equal(secondScore(sec(0, { looking_at_screen: 0, head_motion: 1 })), 0);
  assert.equal(secondScore(sec(0, { watched: 0 })), 0);
  assert.equal(secondScore(sec(0, { face_present: 0 })), 0);
  assert.equal(secondScore(undefined), 0);
});

test("format score is average engagement times share who finished", () => {
  const full = sig([0, 1, 2, 3, 4, 5].map((s) => sec(s)));
  const swiped = sig([sec(0), sec(1), ...[2, 3, 4, 5].map((s) => sec(s, { watched: 0 }))], { finished: false });
  const r = summarizeFormat("f", [full, swiped]);
  assert.equal(r.testers, 2);
  assert.equal(r.finishedShare, 0.5);
  assert.equal(r.perSecond[0].engagement, 70);
  assert.equal(r.perSecond[2].engagement, 35);
  assert.ok(Math.abs(r.score - ((70 * 2 + 35 * 4) / 6) * 0.5) < 1e-9);
  // second 2 drops 35 points: a flinch moment, direction down
  assert.deepEqual(r.moments.map((m) => [m.second, m.direction]), [[2, "down"], [3, "away"], [4, "away"], [5, "away"]]);
});

test("testers without a camera count for finishing, not for the average", () => {
  const r = summarizeFormat("f", [sig([0, 1, 2, 3, 4, 5].map((s) => sec(s))), sig([], { camera: false, finished: false })]);
  assert.equal(r.testers, 1);
  assert.equal(r.viewers, 2);
  assert.equal(r.perSecond[0].engagement, 70);
  assert.equal(r.finishedShare, 0.5);
});
