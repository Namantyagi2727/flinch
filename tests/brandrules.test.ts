import { test } from "node:test";
import assert from "node:assert/strict";
import { banned, violations, wordLimit } from "../base44/shared/brandrules.ts";

// The FIZZ brand rules as they stand on the live brief, minus the third-party-mark rule the
// client lifted for this study.
const RULES = [
  'Only these claims are allowed: "A cold break", "Cold, for a minute", "Take the minute"',
  'Never say "best", "#1", "guaranteed", "never", "always" or "only".',
  'Never claim anything about sugar, calories, caffeine, energy, focus, health, mood or price.',
  "Every on-screen line is six words or fewer.",
  "No exclamation marks and no slang.",
  'The call to action is "See it".',
];

test("only prohibitions ban their quoted words", () => {
  const ban = banned(RULES);
  // From the Never rule.
  assert.ok(ban.includes("best"));
  assert.ok(ban.includes("guaranteed"));
  // NOT from the "Only these claims are allowed" rule: those are permitted text, not a ban list.
  assert.ok(!ban.includes("a cold break"));
  assert.ok(!ban.includes("take the minute"));
});

test("a word limit is read from the rules", () => {
  assert.equal(wordLimit(RULES), 6);
  assert.equal(wordLimit(["Every on-screen line is 8 words or fewer."]), 8);
  assert.equal(wordLimit(["no limit stated"]), null);
});

test("an allowed claim passes", () => {
  assert.deepEqual(violations("Take the minute", banned(RULES), RULES), []);
});

test("a banned word is caught, and only as a whole word", () => {
  const ban = banned(RULES);
  assert.ok(violations("The best cold break", ban, RULES).some((v) => v.includes('uses "best"')));
  // "bestow" contains "best" but is not the banned word.
  assert.deepEqual(violations("Bestow a cold break", ban, RULES), []);
});

test("too many words is caught, with the count", () => {
  const v = violations("One two three four five six seven", banned(RULES), RULES);
  assert.ok(v.some((x) => x.includes("has 7 words") && x.includes("allow 6")));
});

test("an exclamation mark is caught", () => {
  assert.ok(violations("A cold break!", banned(RULES), RULES).some((v) => v.includes("exclamation")));
});

test("an empty line never passes", () => {
  assert.ok(violations("   ", banned(RULES), RULES).includes("empty line"));
});

test("a revision gets no easier ride than a first draft", () => {
  // The same line, checked the same way, whether it came from the generator or from applying
  // the room's approved changes. This is why both call this module.
  const ban = banned(RULES);
  const line = "Guaranteed focus, always";
  const v = violations(line, ban, RULES);
  assert.ok(v.some((x) => x.includes('uses "guaranteed"')));
  assert.ok(v.some((x) => x.includes('uses "always"')));
});
