// Render ONE finished ad: the approved format, as a real 6-second MP4 with its own line on
// each shot and the call to action on the last. This is the artefact a client would run.
//
//   node render/final-ad.mjs <out.mp4> "<line 1>|<shot1>" "<line 2>|<shot2>" "<line 3>|<shot3>"
//
// render/render.mjs stays as it is (Naman froze it) and takes one caption for the whole cut;
// a real format has a different line per shot, so this renders that instead. Nothing here
// re-times, re-colours or re-scores the footage: each shot plays its own first 2 seconds.
import { execFileSync } from "node:child_process";
import { existsSync } from "node:fs";
import { resolve } from "node:path";

const argv = process.argv.slice(2);
const out = argv.shift();
if (!out || argv.length === 0) {
  console.error('usage: node render/final-ad.mjs <out.mp4> "<line>|<shot.mp4>" ...');
  process.exit(1);
}

const shots = argv.map((pair) => {
  const i = pair.indexOf("|");
  if (i === -1) throw new Error(`expected "<line>|<shot.mp4>", got: ${pair}`);
  const file = resolve(pair.slice(i + 1).trim());
  if (!existsSync(file)) throw new Error(`missing shot: ${file}`);
  return { line: pair.slice(0, i).trim(), file };
});

// drawtext needs an explicit font file: ffmpeg on Windows has no fontconfig and crashes without one.
function fontPath() {
  const candidates = [
    process.env.FLINCH_FONT,
    "C:/Windows/Fonts/segoeuib.ttf", "C:/Windows/Fonts/arialbd.ttf", "C:/Windows/Fonts/arial.ttf",
    "/System/Library/Fonts/Supplemental/Arial Bold.ttf", "/Library/Fonts/Arial.ttf",
    "/usr/share/fonts/truetype/dejavu/DejaVuSans-Bold.ttf",
  ].filter(Boolean);
  const found = candidates.find((f) => existsSync(f));
  if (!found) throw new Error("No font found for the lines. Set FLINCH_FONT to a .ttf path.");
  return found.replace(/\\/g, "/").replace(/:/g, "\\:");
}
const font = fontPath();

// ffmpeg's filter parser treats : , ' and \ as syntax, so a line has to be escaped for it.
const esc = (s) => s.replace(/\\/g, "\\\\").replace(/:/g, "\\:").replace(/'/g, "\u2019")
  .replace(/,/g, "\\,").replace(/\[/g, "\\[").replace(/\]/g, "\\]");

const SECONDS = 2;
const parts = shots.map((s, i) =>
  `[${i}:v]trim=0:${SECONDS},setpts=PTS-STARTPTS,scale=1080:1920:force_original_aspect_ratio=decrease,` +
  `pad=1080:1920:(ow-iw)/2:(oh-ih)/2:color=black,setsar=1,fps=30,` +
  `drawtext=fontfile='${font}':text='${esc(s.line)}':fontcolor=white:fontsize=84:` +
  `box=1:boxcolor=black@0.55:boxborderw=26:x=(w-text_w)/2:y=h-(h/4)[v${i}]`,
);
const chain = parts.join(";") + ";" +
  shots.map((_, i) => `[v${i}]`).join("") + `concat=n=${shots.length}:v=1:a=0[out]`;

const args = ["-y"];
for (const s of shots) args.push("-i", s.file);
args.push("-filter_complex", chain, "-map", "[out]", "-an",
  "-c:v", "libx264", "-preset", "veryfast", "-crf", "20", "-pix_fmt", "yuv420p",
  "-movflags", "+faststart", out);

execFileSync("ffmpeg", args, { stdio: ["ignore", "ignore", "inherit"] });
console.log(`wrote ${out} (${shots.length} shots x ${SECONDS}s)`);
for (const s of shots) console.log(`  "${s.line}"  <-  ${s.file}`);
