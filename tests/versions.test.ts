import { test } from "node:test";
import assert from "node:assert/strict";
import { loadEngagement } from "../base44/shared/study.ts";
import type { Sec } from "../base44/shared/engagement.ts";

// Applying an approved change writes a NEW Format record, and signals belong to the record they were
// measured against. So the newest version starts with no signals of its own. Summarising only the
// newest version meant the format we had just improved showed 0.0, 0 testers, a flat line and no
// flinch moments, and sorted to the bottom - the measured evidence for it gone from the page, at the
// exact moment of the demo that is supposed to prove the loop works.

const sec = (s: number, p: Partial<Sec> = {}): Sec => ({ s, face_present: 1, looking_at_screen: 1, blink: 0, head_motion: 0, expression_change: 0, watched: 1, ...p });
const watched = [0, 1, 2, 3, 4, 5].map((s) => sec(s));
const halfWatched = [sec(0), sec(1), sec(2), ...[3, 4, 5].map((s) => sec(s, { looking_at_screen: 0 }))];

// A stand-in for the Base44 entity client: enough of it for loadEngagement.
const fakeDb = (formats: unknown[], signals: unknown[], sessions: unknown[]) => {
  const table = (rows: unknown[]) => ({ filter: async () => rows, list: async () => rows });
  return { Format: table(formats), Signal: table(signals), Session: table(sessions) };
};

const brief = "b1";
const v1 = { id: "fmt-v1", briefId: brief, key: "problem_first", name: "Problem-first", version: 1, shots: [{ assetLabel: "indoors" }], cta: "Try it" };
const v2 = { id: "fmt-v2", briefId: brief, key: "problem_first", name: "Problem-first", version: 2, shots: [{ assetLabel: "city street" }], cta: "Try it" };
const sigOn = (formatId: string, seconds: Sec[], testerId: string) => ({ briefId: brief, formatId, camera: true, finished: true, seconds, testerId });
const session = (testerId: string) => ({ briefId: brief, testerId, completed: true, camera: true });

test("a freshly applied revision does not wipe the format's measured results", async () => {
  const db = fakeDb([v1, v2], [sigOn(v1.id, watched, "t1"), sigOn(v1.id, watched, "t2")], [session("t1"), session("t2")]);
  const { formats } = await loadEngagement(db, brief);
  assert.equal(formats.length, 1, "the two versions are one format, not two");
  const f = formats[0];
  assert.ok(f.score > 0, `score should survive the revision, got ${f.score}`);
  assert.equal(f.testers, 2, "the testers who watched v1 are still counted");
  assert.equal(f.version, 2, "v2 is the live version");
  assert.equal(f.measuredVersion, 1, "and the numbers are honestly labelled as v1's");
  assert.equal(f.liveHasPasses, false, "v2 has not been watched yet, and says so");
});

test("the chart and the shots under it always describe the same cut", async () => {
  const db = fakeDb([v1, v2], [sigOn(v1.id, watched, "t1")], [session("t1")]);
  const f = (await loadEngagement(db, brief)).formats[0];
  assert.equal(f.shots[0].assetLabel, "indoors", "shots shown belong to the version that was measured");
  assert.equal(f.liveShots[0].assetLabel, "city street", "the live cut is still reported separately");
});

test("once the new version is watched, its own numbers take over", async () => {
  const db = fakeDb(
    [v1, v2],
    [sigOn(v1.id, halfWatched, "t1"), sigOn(v2.id, watched, "t2")],
    [session("t1"), session("t2")],
  );
  const f = (await loadEngagement(db, brief)).formats[0];
  assert.equal(f.measuredVersion, 2, "the newest watched version is the one reported");
  assert.equal(f.shots[0].assetLabel, "city street");
  assert.equal(f.history.length, 2, "both watched versions are available to compare");
  const [older, newer] = [...f.history].sort((a, b) => a.version - b.version);
  assert.equal(older.version, 1);
  assert.equal(newer.version, 2);
  assert.ok(newer.score > older.score, "the fully watched v2 should score above the half-watched v1");
});

test("a version nobody watched never enters the comparison", async () => {
  const db = fakeDb([v1, v2], [sigOn(v1.id, watched, "t1")], [session("t1")]);
  const f = (await loadEngagement(db, brief)).formats[0];
  assert.equal(f.history.length, 1, "an untested version has nothing to compare");
  assert.equal(f.history[0].version, 1);
});

test("formats are still ranked on real numbers, not emptied by a revision", async () => {
  const other = { id: "fmt-pu", briefId: brief, key: "product_in_use", name: "Product-in-use", version: 1, shots: [], cta: "" };
  const db = fakeDb(
    [v1, v2, other],
    [sigOn(v1.id, watched, "t1"), sigOn(other.id, halfWatched, "t2")],
    [session("t1"), session("t2")],
  );
  const { formats } = await loadEngagement(db, brief);
  assert.equal(formats[0].name, "Problem-first", "the revised format keeps its lead instead of falling to last");
  assert.ok(formats[0].score > formats[1].score);
});
