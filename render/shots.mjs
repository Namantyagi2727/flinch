// Turn footage into the study's shots: one file per Shot.videoUrl, vertical, same codec
// and size throughout so any order of them concatenates cleanly.
//
//   One long clip, cut by time (seconds):
//     node render/shots.mjs <source.mp4> <out-dir> 0-3 3-6 6-9
//   Separate clips off a phone, one per shot:
//     node render/shots.mjs --files <out-dir> shot1.mp4 shot2.mp4 shot3.mp4
//
// Add --keep-size to leave the frame as shot. Prints JSON rows ready for the Base44
// Shot entity.
import { execFileSync } from "node:child_process";
import { mkdirSync, existsSync } from "node:fs";
import { join, resolve } from "node:path";

const argv = process.argv.slice(2);
const filesMode = argv[0] === "--files";
if (filesMode) argv.shift();
const keepSize = (() => {
  const i = argv.indexOf("--keep-size");
  if (i === -1) return false;
  argv.splice(i, 1);
  return true;
})();

// Fit any input into a 1080x1920 vertical frame without stretching it: scale down to fit,
// then pad with black. A phone-shot vertical clip comes through untouched.
const VERTICAL = "scale=1080:1920:force_original_aspect_ratio=decrease,pad=1080:1920:(ow-iw)/2:(oh-ih)/2:color=black,setsar=1";
const ENCODE = [
  "-c:v", "libx264", "-preset", "veryfast", "-crf", "20", "-pix_fmt", "yuv420p",
  "-r", "30", "-c:a", "aac", "-b:a", "128k", "-ar", "48000", "-ac", "2",
  "-movflags", "+faststart",
];

function duration(file) {
  const out = execFileSync("ffprobe", [
    "-v", "error", "-show_entries", "format=duration", "-of", "csv=p=0", file,
  ], { encoding: "utf8" });
  return Number(Number(out.trim()).toFixed(2));
}

function hasAudio(file) {
  const out = execFileSync("ffprobe", [
    "-v", "error", "-select_streams", "a", "-show_entries", "stream=index", "-of", "csv=p=0", file,
  ], { encoding: "utf8" });
  return out.trim().length > 0;
}

function shotName(i) {
  return `shot_${String(i + 1).padStart(2, "0")}`;
}

function build(outDir, inputs) {
  mkdirSync(outDir, { recursive: true });
  return inputs.map((input, i) => {
    const label = shotName(i);
    const file = join(outDir, `${label}.mp4`);
    const trim = input.start !== undefined ? ["-ss", String(input.start), "-to", String(input.end)] : [];
    const vf = keepSize ? "setsar=1" : VERTICAL;

    // Every shot ends up with both a video and an audio stream, so any order of them
    // concatenates. A silent source gets a silent track rather than no track.
    const args = hasAudio(input.src)
      ? ["-y", ...trim, "-i", input.src, "-map", "0:v:0", "-map", "0:a:0", "-vf", vf]
      : ["-y", ...trim, "-i", input.src,
         "-f", "lavfi", "-t", String(input.end !== undefined ? input.end - input.start : duration(input.src)),
         "-i", "anullsrc=channel_layout=stereo:sample_rate=48000",
         "-map", "0:v:0", "-map", "1:a:0", "-vf", vf];

    execFileSync("ffmpeg", [...args, "-map_metadata", "-1", ...ENCODE, file],
      { stdio: ["ignore", "ignore", "inherit"] });

    return { label, file: resolve(file), durationSec: duration(file), transcript: "", locked: false };
  });
}

let shots;
if (filesMode) {
  const [outDir, ...clips] = argv;
  if (!outDir || clips.length === 0) {
    console.error("usage: node render/shots.mjs --files <out-dir> <clip1.mp4> <clip2.mp4> ...");
    process.exit(1);
  }
  for (const c of clips) if (!existsSync(c)) throw new Error(`missing clip: ${c}`);
  shots = build(outDir, clips.map((src) => ({ src: resolve(src) })));
} else {
  const [src, outDir, ...ranges] = argv;
  if (!src || !outDir || ranges.length === 0) {
    console.error("usage: node render/shots.mjs <source.mp4> <out-dir> <start-end> [<start-end> ...]");
    console.error("   or: node render/shots.mjs --files <out-dir> <clip1.mp4> <clip2.mp4> ...");
    process.exit(1);
  }
  if (!existsSync(src)) throw new Error(`missing source: ${src}`);
  shots = build(outDir, ranges.map((range) => {
    const [start, end] = range.split("-").map(Number);
    if (!Number.isFinite(start) || !Number.isFinite(end) || end <= start) {
      throw new Error(`bad range "${range}" — use start-end in seconds, end greater than start`);
    }
    return { src: resolve(src), start, end };
  }));
}

console.log(JSON.stringify(shots, null, 2));
