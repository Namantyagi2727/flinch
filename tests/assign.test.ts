import { test } from "node:test";
import assert from "node:assert/strict";
import { chooseCut } from "../base44/shared/assign.ts";

const base = {
  round1CutIds: ["A", "B"],
  originalCutId: "A",
  thirdCutId: null,
  rand: () => 0,
};

test("sticky", () => {
  const existing = [{ deviceKey: "d1", cutId: "B", round: 1 }];
  assert.deepEqual(chooseCut({ ...base, round: 1, deviceKey: "d1", existing }), { cutId: "B", reused: true });
});

test("balances", () => {
  const existing = [
    { deviceKey: "d1", cutId: "A", round: 1 },
    { deviceKey: "d2", cutId: "A", round: 1 },
    { deviceKey: "d3", cutId: "B", round: 1 },
  ];
  assert.deepEqual(chooseCut({ ...base, round: 1, deviceKey: "d4", existing }), { cutId: "B", reused: false });
});

test("ties broken by rand", () => {
  const args = { ...base, round: 1 as const, deviceKey: "d1", existing: [] };
  assert.equal((chooseCut({ ...args, rand: () => 0 }) as { cutId: string }).cutId, "A");
  assert.equal((chooseCut({ ...args, rand: () => 0.99 }) as { cutId: string }).cutId, "B");
});

test("round 2 needs third cut", () => {
  const r = chooseCut({ ...base, round: 2, deviceKey: "d9", existing: [] });
  assert.ok("error" in r);
});

test("round 2 balances third cut against the original, counting round 2 only", () => {
  const existing = [
    { deviceKey: "d1", cutId: "A", round: 1 },
    { deviceKey: "d2", cutId: "A", round: 1 },
    { deviceKey: "d3", cutId: "C", round: 2 },
  ];
  const r = chooseCut({ ...base, thirdCutId: "C", round: 2, deviceKey: "d4", existing });
  assert.deepEqual(r, { cutId: "A", reused: false });
});

test("never second cut", () => {
  const existing = [{ deviceKey: "d1", cutId: "B", round: 1 }];
  const r = chooseCut({ ...base, thirdCutId: "C", round: 2, deviceKey: "d1", existing });
  assert.deepEqual(r, { cutId: "B", reused: true });
});
