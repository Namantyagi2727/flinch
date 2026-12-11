// Render a SHOWCASE cut: longer than the 6-second test format, more shots, and the real
// audio from the footage kept. These are for showing people - a portfolio piece, a demo
// reel - NOT for the tester pipeline. The ads testers watch stay at 3 shots x 2s, because
// the Audience Attention Score averages exactly six measured seconds and the chart's shot
// bands are drawn at 0-2s, 2-4s and 4s on. Changing that length would make the sessions
// already collected uncomparable.
//
//   node render/showcase-ad.mjs <out.mp4> [--seconds 3] [--silent] "<line>|<shot>" ...
//
// An empty line ("|clip.mp4") draws no text on that shot.
import { execFileSync } from "node:child_process";
import { existsSync } from "node:fs";
import { resolve } from "node:path";

const argv = process.argv.slice(2);
const out = argv.shift();

let seconds = 3;
const si = argv.indexOf("--seconds");
if (si !== -1) { seconds = Number(argv[si + 1]); argv.splice(si, 2); }

let silent = false;
const qi = argv.indexOf("--silent");
if (qi !== -1) { silent = true; argv.splice(qi, 1); }

if (!out || argv.length === 0 || !Number.isFinite(seconds) || seconds <= 0) {
  console.error('usage: node render/showcase-ad.mjs <out.mp4> [--seconds 3] [--silent] "<line>|<shot>" ...');
  process.exit(1);
}

const shots = argv.map((pair) => {
  const i = pair.indexOf("|");
  if (i === -1) throw new Error(`expected "<line>|<shot>", got: ${pair}`);
  const file = resolve(pair.slice(i + 1).trim());
  if (!existsSync(file)) throw new Error(`missing shot: ${file}`);
  return { line: pair.slice(0, i).trim(), file };
});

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

const esc = (s) => s.replace(/\\/g, "\\\\").replace(/:/g, "\\:").replace(/'/g, "\u2019")
  .replace(/,/g, "\\,").replace(/\[/g, "\\[").replace(/\]/g, "\\]");

// A clip shorter than the shot length is held on its last frame rather than cut short, so a
// 2.6-second clip can still fill a 3-second shot. tpad does the holding; the audio is padded
// with silence to match, or the streams drift out of step as the shots are joined.
const vParts = [];
const aParts = [];
shots.forEach((s, i) => {
  vParts.push(
    `[${i}:v]trim=0:${seconds},setpts=PTS-STARTPTS,` +
    `scale=1080:1920:force_original_aspect_ratio=decrease,` +
    `pad=1080:1920:(ow-iw)/2:(oh-ih)/2:color=black,setsar=1,fps=30,` +
    `tpad=stop_mode=clone:stop_duration=${seconds},trim=0:${seconds},setpts=PTS-STARTPTS` +
    (s.line
      ? `,drawtext=fontfile='${font}':text='${esc(s.line)}':fontcolor=white:fontsize=84:` +
        `box=1:boxcolor=black@0.55:boxborderw=26:x=(w-text_w)/2:y=h-(h/4)`
      : "") +
    `[v${i}]`,
  );
  if (!silent) {
    aParts.push(
      `[${i}:a]atrim=0:${seconds},asetpts=PTS-STARTPTS,aformat=sample_fmts=fltp:sample_rates=48000:channel_layouts=stereo,` +
      `apad=whole_dur=${seconds}[a${i}]`,
    );
  }
});

const n = shots.length;
let chain = vParts.join(";");
let maps;
if (silent) {
  chain += ";" + shots.map((_, i) => `[v${i}]`).join("") + `concat=n=${n}:v=1:a=0[out]`;
  maps = ["-map", "[out]", "-an"];
} else {
  chain += ";" + aParts.join(";") + ";" +
    shots.map((_, i) => `[v${i}][a${i}]`).join("") + `concat=n=${n}:v=1:a=1[out][aout]`;
  maps = ["-map", "[out]", "-map", "[aout]", "-c:a", "aac", "-b:a", "160k"];
}

const args = ["-y"];
for (const s of shots) args.push("-i", s.file);
args.push("-filter_complex", chain, ...maps,
  "-c:v", "libx264", "-preset", "veryfast", "-crf", "20", "-pix_fmt", "yuv420p",
  "-movflags", "+faststart", out);

execFileSync("ffmpeg", args, { stdio: ["ignore", "ignore", "inherit"] });
console.log(`wrote ${out} (${n} shots x ${seconds}s = ${n * seconds}s, ${silent ? "silent" : "with the footage's own audio"})`);
