import { test } from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";

// A phone may take the test more than once. That is useful - more passes, richer per-second data -
// but it makes two numbers that were previously the same diverge: PEOPLE and PASSES. If the headline
// kept counting completed sessions, three people testing three times each would read as "9 testers",
// which is a claim we could not defend to a judge. So the headline counts distinct testerIds, and the
// repeat passes are named rather than folded in.
const read = (p: string) => readFileSync(new URL(`../${p}`, import.meta.url), "utf8");
const code = (p: string) => read(p).replace(/\/\*[\s\S]*?\*\//g, "").replace(/^\s*\/\/.*$/gm, "").replace(/\{\/\*[\s\S]*?\*\/\}/g, "");

test("the summary reports people and passes as separate numbers", () => {
  const src = code("base44/shared/study.ts");
  for (const field of ["people", "peopleWithCamera", "repeatPasses"]) {
    assert.ok(new RegExp(`\\b${field}\\b`).test(src), `study.ts should report ${field}`);
  }
  assert.ok(/testerId/.test(src), "people must be counted from distinct testerIds, not session rows");
});

test("a repeat pass is a new session for the same tester, never a new identity", () => {
  const tester = code("src/tester/Tester.jsx");
  // Clearing the per-brief done flag is what lets the phone go again.
  assert.ok(/removeItem\(`flinch\.done\./.test(tester), "taking it again must clear the done flag");
  // flinch.testerId must never be cleared or regenerated: that would turn one person into many.
  assert.ok(
    !/removeItem\(["'`]flinch\.testerId/.test(tester),
    "the tester id must survive a repeat pass, or one person counts as several",
  );
  const start = code("base44/functions/testerStart/entry.ts");
  assert.ok(/again/.test(start), "testerStart must take an explicit 'again' flag");
  assert.ok(/testerId: body\.testerId/.test(start), "a repeat pass keeps the same testerId");
});

test("a plain refresh still resumes rather than starting a new pass", () => {
  const start = code("base44/functions/testerStart/entry.ts");
  // The new pass is gated on BOTH the explicit flag and the previous pass being finished.
  assert.ok(
    /body\.again === true && session\?*\.completed === true/.test(start),
    "only an explicit request may start a fresh pass, and only after the last one finished",
  );
});

test("the dashboard headline counts people, not passes", () => {
  const dash = code("src/studio/Dashboard.jsx");
  assert.ok(/People tested/.test(dash), "the headline should say people");
  assert.ok(/testers\.people/.test(dash), "the headline should read the people count");
});
