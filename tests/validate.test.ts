import { test } from "node:test";
import assert from "node:assert/strict";
import { validateSessionInput } from "../base44/shared/validate.ts";

const ok = {
  sessionId: "s1",
  secondsWatched: 12.5,
  completed: true,
  swipedAtSec: null,
  replays: 0,
  recallAnswer: "A woman opens the boot with her foot",
  productAnswer: "Opens the boot hands-free",
};

const errorOf = (input: unknown) => {
  const r = validateSessionInput(input);
  assert.ok("error" in r, "expected an error");
  return r.error;
};

test("ok", () => {
  assert.deepEqual(validateSessionInput(ok), { ok: true });
});

test("blank answers", () => {
  assert.match(errorOf({ ...ok, recallAnswer: "" }), /remember/i);
  assert.match(errorOf({ ...ok, productAnswer: undefined }), /product/i);
});

test("whitespace-only answers", () => {
  assert.match(errorOf({ ...ok, recallAnswer: "   \n\t" }), /remember/i);
  assert.match(errorOf({ ...ok, productAnswer: "  " }), /product/i);
});

test("too long", () => {
  assert.match(errorOf({ ...ok, recallAnswer: "x".repeat(1001) }), /1000/);
  assert.deepEqual(validateSessionInput({ ...ok, recallAnswer: "x".repeat(1000) }), { ok: true });
});

test("secondsWatched must be a number >= 0", () => {
  assert.match(errorOf({ ...ok, secondsWatched: -1 }), /secondsWatched/);
  assert.match(errorOf({ ...ok, secondsWatched: "5" }), /secondsWatched/);
});

test("missing sessionId or non-object body", () => {
  assert.match(errorOf({ ...ok, sessionId: "" }), /sessionId/);
  assert.ok("error" in validateSessionInput(null));
});
