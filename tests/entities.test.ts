import { test } from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";

// Field lists from docs/CONTRACT.md (v1).
const CONTRACT: Record<string, string[]> = {
  Study: ["title", "brand", "question", "mainMeasure", "secondaryMeasure", "recallRule", "lockedElements", "phase", "creativeRoomId", "followupRoomId", "oasisAgents", "originalCutId", "thirdCutId"],
  Shot: ["studyId", "label", "videoUrl", "durationSec", "transcript", "locked"],
  Cut: ["studyId", "name", "version", "shotIds", "caption", "videoUrl", "origin", "approvedBy", "approvedAt", "status"],
  Prediction: ["studyId", "author", "favouredCutId", "claim", "sealed", "createdAt"],
  ViewerSession: ["studyId", "round", "cutId", "cutVersion", "deviceKey", "secondsWatched", "completed", "swipedAtSec", "replays", "recallAnswer", "productAnswer", "followupQuestion", "followupAnswer", "recallScore", "mainMeasureScore", "followupSentAt", "followupMessageId"],
  Finding: ["studyId", "claim", "sessionIds", "quotes", "momentSec", "oasisMessageId"],
  EditProposal: ["studyId", "basedOnFindingIds", "shotIds", "caption", "keptLocked", "reason", "guardVerdict", "guardNotes", "status", "resultCutId"],
  Decision: ["studyId", "chosenCutId", "reason", "signedBy", "signedAt"],
};

test("every entity parses and has the contract fields", () => {
  for (const [name, fields] of Object.entries(CONTRACT)) {
    const url = new URL(`../base44/entities/${name}.json`, import.meta.url);
    const schema = JSON.parse(readFileSync(url, "utf8"));
    assert.equal(schema.name, name);
    assert.equal(schema.type, "object");
    for (const f of fields) {
      assert.ok(f in schema.properties, `${name}.${f} missing`);
    }
    for (const r of schema.required ?? []) {
      assert.ok(r in schema.properties, `${name} requires unknown field ${r}`);
    }
  }
});

test("enums match the contract", () => {
  const load = (n: string) =>
    JSON.parse(readFileSync(new URL(`../base44/entities/${n}.json`, import.meta.url), "utf8"));
  assert.deepEqual(load("Study").properties.phase.enum, ["setup", "round1", "review", "retest", "decided"]);
  assert.deepEqual(load("Cut").properties.origin.enum, ["creator", "client", "editor"]);
  assert.deepEqual(load("Cut").properties.status.enum, ["draft", "flagged", "approved", "live"]);
  assert.deepEqual(load("EditProposal").properties.status.enum, ["proposed", "approved", "rejected"]);
});
