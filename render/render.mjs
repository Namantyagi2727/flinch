// Render a cut: play the approved shots in order as one MP4, audio kept, optional caption.
//   node render/render.mjs <out.mp4> [--caption "text"] <shot1.mp4> <shot2.mp4> ...
// This is render option B in docs/PLAN.md (real file). Locked elements are whatever the
// shots and their audio already contain: this never re-times, re-colours or re-scores them.
import { execFileSync } from "node:child_process";
import { writeFileSync, existsSync } from "node:fs";
import { resolve } from "node:path";
import { tmpdir } from "node:os";
import { join } from "node:path";

const argv = process.argv.slice(2);
const out = argv.shift();
let caption = "";
const ci = argv.indexOf("--caption");
if (ci !== -1) { caption = argv[ci + 1] ?? ""; argv.splice(ci, 2); }
const shots = argv.map((s) => resolve(s));

if (!out || shots.length === 0) {
  console.error('usage: node render/render.mjs <out.mp4> [--caption "text"] <shot1.mp4> ...');
  process.exit(1);
}
for (const s of shots) if (!existsSync(s)) throw new Error(`missing shot: ${s}`);

const listFile = join(tmpdir(), `flinch-concat-${Date.now()}.txt`);
writeFileSync(listFile, shots.map((s) => `file '${s.replace(/'/g, "'\\''")}'`).join("\n") + "\n");

// drawtext needs an explicit font file: ffmpeg on Windows has no fontconfig and crashes without one.
function fontPath() {
  const candidates = [
    process.env.FLINCH_FONT,
    "C:/Windows/Fonts/segoeuib.ttf", "C:/Windows/Fonts/arialbd.ttf", "C:/Windows/Fonts/arial.ttf",
    "/System/Library/Fonts/Supplemental/Arial Bold.ttf", "/Library/Fonts/Arial.ttf",
    "/usr/share/fonts/truetype/dejavu/DejaVuSans-Bold.ttf",
  ].filter(Boolean);
  const found = candidates.find((f) => existsSync(f));
  if (!found) throw new Error("No font found for the caption. Set FLINCH_FONT to a .ttf path.");
  return found.replace(/\\/g, "/").replace(/:/g, "\\:"); // escaped for ffmpeg's filter parser
}

const args = ["-y", "-f", "concat", "-safe", "0", "-i", listFile];
if (caption) {
  const text = caption.replace(/\\/g, "\\\\").replace(/:/g, "\\:").replace(/'/g, "\u2019");
  args.push("-vf", `drawtext=fontfile='${fontPath()}':text='${text}':fontcolor=white:fontsize=h/18:box=1:boxcolor=black@0.55:boxborderw=14:x=(w-text_w)/2:y=h-(h/8)`);
}
args.push("-c:v", "libx264", "-preset", "veryfast", "-crf", "20", "-c:a", "aac", "-b:a", "128k", "-movflags", "+faststart", out);

execFileSync("ffmpeg", args, { stdio: ["ignore", "ignore", "inherit"] });
console.log(JSON.stringify({ out: resolve(out), shots: shots.length, caption }, null, 2));
