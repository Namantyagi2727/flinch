import { test } from "node:test";
import assert from "node:assert/strict";
import { aboutMoment, aboutFormat, mentionsSecond } from "../src/studio/roomUtil.js";

// The flinch-moment panel is the part of the dashboard a judge actually leans in to read: pick a
// second where people looked away, see what the six teammates made of it. It was reporting "No
// research findings for this moment yet" over findings that existed, because it demanded the
// singular word "second" immediately followed by the number. The Scorer's own answer said
// "seconds 4-5", which matched nothing.

const msg = (text: string) => ({ id: text.slice(0, 12), role: "scorer", text });

test("the phrasing the Scorer actually produced is matched", () => {
  const real = "Problem-first needs a change: replace shot 3, seconds 4-5, asset 03 hand holds can indoors, with asset 04 hand holds can city street.";
  assert.equal(aboutMoment([msg(real)], "Problem-first", 4).length, 1);
  // A range covers every second inside it, not just the first.
  assert.equal(aboutMoment([msg(real)], "Problem-first", 5).length, 1);
  assert.equal(aboutMoment([msg(real)], "Problem-first", 1).length, 0);
});

test("seconds are recognised however a teammate writes them", () => {
  for (const t of [
    "second 4",
    "seconds 4",
    "at 4 seconds the hand enters",
    "the 4s mark",
    "sec. 4",
    "second: 4",
    '"second": 4',
    "0:04",
    "seconds 3-5",
    "4 to 6 seconds",
    "between 3 and 5 seconds",
    "seconds 4–5",
  ]) {
    assert.ok(mentionsSecond(t, 4), `should match: ${t}`);
  }
});

test("it does not match a second that was never mentioned", () => {
  assert.ok(!mentionsSecond("seconds 4-5 are the problem", 9));
  assert.ok(!mentionsSecond("second 10 is fine", 1), "10 must not read as a 1");
  assert.ok(!mentionsSecond("no timing in this sentence", 4));
  // A shot number is not a timing claim: "shot 3" must not light up second 3.
  assert.ok(!mentionsSecond("shot 3 uses asset 04", 3));
  assert.ok(!mentionsSecond("asset 04 replaces asset 03", 4), "an asset number is not a second either");
});

test("format names match across spelling, dash and case", () => {
  const m = [msg("LOGO‑FIRST loses them at second 1")];
  for (const name of ["Logo-first", "logo first", "LOGO-FIRST", "Logo–first"]) {
    assert.equal(aboutMoment(m, name, 1).length, 1, `should match name: ${name}`);
  }
  assert.equal(aboutMoment(m, "Product-in-use", 1).length, 0, "must not match a different format");
});

test("acknowledgements and unattributed messages are never shown as findings", () => {
  const noise = [
    { id: "a", role: "scorer", text: "Problem-first second 4", ack: true },
    { id: "b", text: "Problem-first second 4" },
  ];
  assert.equal(aboutMoment(noise as never, "Problem-first", 4).length, 0);
});

test("the format-level fallback is wider than the moment, and still scoped to the format", () => {
  const m = [msg("Problem-first opens slowly at second 1"), msg("Product-in-use is the winner")];
  assert.equal(aboutMoment(m, "Problem-first", 4).length, 0, "nothing is pinned to second 4");
  assert.equal(aboutFormat(m, "Problem-first").length, 1, "but the format was discussed");
  assert.equal(aboutFormat(m, "Logo-first").length, 0);
});
