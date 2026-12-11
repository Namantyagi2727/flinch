import { test } from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";

// Field lists the app and functions rely on (docs/SPEC-FINAL.md section 10).
const FIELDS: Record<string, string[]> = {
  Brief: ["product", "benefit", "audience", "brandRules", "cta", "assets", "logoUrl", "oasisRoomId", "oasisAgents", "lastSignalAt", "status"],
  Format: ["briefId", "key", "name", "shots", "cta", "version", "rejectedLines"],
  Session: ["briefId", "testerId", "formatOrder", "completed"],
  Signal: ["sessionId", "briefId", "formatId", "camera", "finished", "swipedAtSec", "seconds"],
  Moment: ["briefId", "formatId", "second"],
  Recommendation: ["briefId", "formatId", "formatName", "proposedChanges", "links", "scores", "text", "uncertain", "source", "oasisMessageId", "reportEmailedTo", "status", "approver", "approvedAt"],
};
const load = (n: string) => JSON.parse(readFileSync(new URL(`../base44/entities/${n}.json`, import.meta.url), "utf8"));

test("every entity parses and has the fields the app uses", () => {
  for (const [name, fields] of Object.entries(FIELDS)) {
    const schema = load(name);
    assert.equal(schema.name, name);
    assert.equal(schema.type, "object");
    for (const f of fields) assert.ok(f in schema.properties, `${name}.${f} missing`);
    for (const r of schema.required ?? []) assert.ok(r in schema.properties, `${name} requires unknown field ${r}`);
  }
});

test("enums and access rules", () => {
  assert.deepEqual(load("Brief").properties.status.enum, ["draft", "testing", "reviewed", "approved"]);
  assert.deepEqual(load("Recommendation").properties.source.enum, ["oasis_api", "transferred_by_hand"]);
  // Tester data is reachable only through backend functions.
  for (const n of ["Session", "Signal"]) for (const op of ["create", "read", "update", "delete"]) assert.equal(load(n).rls[op], false, `${n}.${op} must be closed`);
  assert.ok(load("User"));
});
