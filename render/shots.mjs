// Cut a source clip into the study's shots, keeping the original audio.
//   node render/shots.mjs <source.mp4> <out-dir> <start-end> [<start-end> ...]
// Times are seconds, e.g. 0-2.5 2.5-5 5-8. One file per shot: shot_01.mp4, shot_02.mp4 ...
// Prints a JSON array ready to paste into the Base44 Shot entities (label, durationSec).
import { execFileSync } from "node:child_process";
import { mkdirSync } from "node:fs";
import { join } from "node:path";

const [src, outDir, ...ranges] = process.argv.slice(2);
if (!src || !outDir || ranges.length === 0) {
  console.error("usage: node render/shots.mjs <source.mp4> <out-dir> <start-end> [<start-end> ...]");
  process.exit(1);
}
mkdirSync(outDir, { recursive: true });

const shots = ranges.map((range, i) => {
  const [start, end] = range.split("-").map(Number);
  if (!Number.isFinite(start) || !Number.isFinite(end) || end <= start) {
    throw new Error(`bad range "${range}" — use start-end in seconds, end greater than start`);
  }
  const name = `shot_${String(i + 1).padStart(2, "0")}.mp4`;
  const file = join(outDir, name);
  // Re-encode so every shot starts on a keyframe and concatenates cleanly.
  execFileSync("ffmpeg", [
    "-y", "-ss", String(start), "-to", String(end), "-i", src,
    "-c:v", "libx264", "-preset", "veryfast", "-crf", "20",
    "-c:a", "aac", "-b:a", "128k", "-movflags", "+faststart",
    file,
  ], { stdio: ["ignore", "ignore", "inherit"] });
  return { label: name.replace(".mp4", ""), file, durationSec: Number((end - start).toFixed(2)), transcript: "", locked: false };
});

console.log(JSON.stringify(shots, null, 2));
