import { test } from "node:test";
import assert from "node:assert/strict";
import { buildFfmpegArgs, parseArgs, parseProbe, wrapCaption } from "../tools/render/lib.mjs";

// ---- wrapCaption ----

test("wrapCaption: short caption stays on one line", () => {
  assert.deepEqual(wrapCaption("Opens hands-free", 24), ["Opens hands-free"]);
});

test("wrapCaption: wraps on word boundaries within maxChars", () => {
  const lines = wrapCaption("Kick under the bumper and the boot opens by itself", 20);
  assert.deepEqual(lines, ["Kick under the", "bumper and the boot", "opens by itself"]);
  for (const l of lines) assert.ok(l.length <= 20, `line too long: ${l}`);
});

test("wrapCaption: collapses whitespace and trims; empty gives no lines", () => {
  assert.deepEqual(wrapCaption("  two\n\nwords  ", 24), ["two words"]);
  assert.deepEqual(wrapCaption("   ", 24), []);
  assert.deepEqual(wrapCaption(undefined, 24), []);
});

test("wrapCaption: splits a word longer than maxChars", () => {
  assert.deepEqual(wrapCaption("abcdefghij", 4), ["abcd", "efgh", "ij"]);
});

test("wrapCaption: caps the number of lines and marks the cut with an ellipsis", () => {
  const lines = wrapCaption("one two three four five six seven eight", 9, 2);
  assert.equal(lines.length, 2);
  assert.equal(lines[0], "one two");
  assert.ok(lines[1].endsWith("…"));
  assert.ok(lines[1].length <= 9);
});

// ---- parseProbe ----

test("parseProbe: reads duration and whether there is an audio stream", () => {
  const probe = {
    streams: [{ codec_type: "video", duration: "2.000000" }, { codec_type: "audio", duration: "1.98" }],
    format: { duration: "2.010000" },
  };
  assert.deepEqual(parseProbe(probe), { durationSec: 2, hasAudio: true, hasVideo: true });
  assert.deepEqual(parseProbe({ streams: [{ codec_type: "video" }], format: { duration: "3.5" } }), {
    durationSec: 3.5,
    hasAudio: false,
    hasVideo: true,
  });
});

// ---- buildFfmpegArgs ----

const inputs = [
  { path: "/t/a.mp4", hasAudio: true, durationSec: 2 },
  { path: "/t/b.mp4", hasAudio: false, durationSec: 2.5 },
];

const filterOf = (args: string[]) => args[args.indexOf("-filter_complex") + 1];

test("buildFfmpegArgs: one -i per shot, in order, output last", () => {
  const args = buildFfmpegArgs({ inputs, out: "/t/out.mp4" });
  const is = args.flatMap((a, i) => (a === "-i" ? [args[i + 1]] : []));
  assert.deepEqual(is, ["/t/a.mp4", "/t/b.mp4"]);
  assert.equal(args.at(-1), "/t/out.mp4");
  assert.ok(args.includes("-y"));
});

test("buildFfmpegArgs: normalizes every shot to 720x1280, 30 fps, yuv420p", () => {
  const f = filterOf(buildFfmpegArgs({ inputs, out: "o.mp4" }));
  for (const i of [0, 1]) {
    assert.match(f, new RegExp(`\\[${i}:v\\]scale=720:1280:force_original_aspect_ratio=decrease,pad=720:1280:`));
  }
  assert.equal(f.match(/fps=30/g)?.length, 2);
  assert.equal(f.match(/format=yuv420p/g)?.length, 3); // per shot + final
});

test("buildFfmpegArgs: keeps a shot's own audio and adds silence when it has none", () => {
  const f = filterOf(buildFfmpegArgs({ inputs, out: "o.mp4" }));
  assert.match(f, /\[0:a\]aresample=44100,aformat=sample_fmts=fltp:channel_layouts=stereo,apad,atrim=duration=2,/);
  assert.ok(!f.includes("[1:a]"), "shot without audio must not reference [1:a]");
  assert.match(f, /anullsrc=r=44100:cl=stereo,atrim=duration=2\.5/);
});

test("buildFfmpegArgs: concatenates with the concat filter, v=1 a=1", () => {
  const f = filterOf(buildFfmpegArgs({ inputs, out: "o.mp4" }));
  assert.match(f, /\[v0\]\[a0\]\[v1\]\[a1\]concat=n=2:v=1:a=1\[vc\]\[ac\]/);
});

test("buildFfmpegArgs: h264 + aac, 44.1 kHz stereo, faststart, maps the filter outputs", () => {
  const args = buildFfmpegArgs({ inputs, out: "o.mp4" });
  const s = args.join(" ");
  assert.match(s, /-map \[vout\] -map \[ac\]/);
  assert.match(s, /-c:v libx264/);
  assert.match(s, /-pix_fmt yuv420p/);
  assert.match(s, /-c:a aac/);
  assert.match(s, /-ar 44100 -ac 2/);
  assert.match(s, /-movflags \+faststart/);
});

test("buildFfmpegArgs: without a caption PNG there is no overlay", () => {
  const args = buildFfmpegArgs({ inputs, out: "o.mp4" });
  assert.ok(!filterOf(args).includes("overlay"));
  assert.equal(args.filter((a) => a === "-i").length, 2);
});

test("buildFfmpegArgs: caption PNG is the last input and overlaid on the concat", () => {
  const args = buildFfmpegArgs({ inputs, captionPng: "/t/cap.png", out: "o.mp4" });
  const is = args.flatMap((a, i) => (a === "-i" ? [args[i + 1]] : []));
  assert.deepEqual(is, ["/t/a.mp4", "/t/b.mp4", "/t/cap.png"]);
  assert.match(filterOf(args), /\[vc\]\[2:v\]overlay=0:0/);
});

test("buildFfmpegArgs: rejects an empty shot list", () => {
  assert.throws(() => buildFfmpegArgs({ inputs: [], out: "o.mp4" }), /at least one shot/);
});

// ---- parseArgs ----

test("parseArgs: worker modes", () => {
  assert.deepEqual(parseArgs([]), { mode: "loop" });
  assert.deepEqual(parseArgs(["--once"]), { mode: "once" });
  assert.deepEqual(parseArgs(["--local", "a.mp4", "b.mp4", "--caption", "Hi there", "--out", "x.mp4"]), {
    mode: "local",
    files: ["a.mp4", "b.mp4"],
    caption: "Hi there",
    out: "x.mp4",
  });
  assert.throws(() => parseArgs(["--local", "--out", "x.mp4"]), /at least one/);
  assert.throws(() => parseArgs(["--local", "a.mp4"]), /--out/);
});
