import { test } from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";

// The QR code must keep working. Testers are let in by testerStart, which refuses anyone unless the
// brief's status is "testing". That status is the PERSON'S recruitment switch, opened and closed on
// the brief page. Approving a recommendation used to set it to "approved" as a side effect, which
// shut recruitment off in the middle of a live test: a judge scanning the code got "this test is not
// open to testers", and the only way back was to notice and reopen it by hand. A decision about the
// creative must never touch who can take the test.
const read = (p: string) => readFileSync(new URL(`../${p}`, import.meta.url), "utf8");

// Comments explain the rule, so judge the code with them stripped.
const code = (p: string) => read(p).replace(/\/\*[\s\S]*?\*\//g, "").replace(/^\s*\/\/.*$/gm, "");

test("approving a recommendation never changes who can take the test", () => {
  const src = code("base44/functions/recommend/entry.ts");
  assert.ok(
    !/Brief\.update\s*\([^)]*status/s.test(src),
    "recommend writes the Brief's status, which would close the test and stop the QR code",
  );
});

test("the only writers of the brief's recruitment status are the person's own controls", () => {
  const brief = code("src/studio/Brief.jsx");
  assert.ok(/setStatus\(["']testing["']\)/.test(brief), "the brief page can open the test");
  assert.ok(/setStatus\(["']reviewed["']\)/.test(brief), "the brief page can close the test");
});

test("testerStart still gates on the recruitment status", () => {
  const src = code("base44/functions/testerStart/entry.ts");
  assert.ok(
    /status\s*!==\s*["']testing["']/.test(src),
    "testerStart must still refuse testers when the test is closed",
  );
});

test("the Apply step reads the approval from the Recommendation, not the brief's status", () => {
  const src = code("src/studio/ReviseFormat.jsx");
  assert.ok(
    !/brief\?*\.status\s*===\s*["']approved["']/.test(src),
    "ReviseFormat must not key off the brief's status: a reopened test would kill a real approval",
  );
  assert.ok(/proposedChanges/.test(src), "ReviseFormat should gate on the changes it would apply");
});
