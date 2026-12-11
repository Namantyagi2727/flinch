// Pure helpers for the third-cut render worker. No I/O here, so they are unit-tested in tests/render.test.ts.

export const WIDTH = 720;
export const HEIGHT = 1280;
export const FPS = 30;
export const SAMPLE_RATE = 44100;

const num = (x) => String(Number(Number(x).toFixed(3)));

/**
 * Greedy word wrap for the burned-in caption.
 * Collapses whitespace, splits words longer than maxChars, and caps the result at maxLines
 * (the last kept line ends with "…" when text was dropped).
 */
export function wrapCaption(text, maxChars = 24, maxLines = 4) {
  const words = String(text ?? "").split(/\s+/).filter(Boolean);
  const lines = [];
  let cur = "";
  for (let w of words) {
    while (w.length > maxChars) {
      if (cur) lines.push(cur), (cur = "");
      lines.push(w.slice(0, maxChars));
      w = w.slice(maxChars);
    }
    if (!w) continue;
    if (!cur) cur = w;
    else if (cur.length + 1 + w.length <= maxChars) cur += " " + w;
    else lines.push(cur), (cur = w);
  }
  if (cur) lines.push(cur);
  if (lines.length <= maxLines) return lines;

  const kept = lines.slice(0, maxLines);
  const last = kept[maxLines - 1];
  kept[maxLines - 1] = last.length + 1 <= maxChars ? last + "…" : last.slice(0, maxChars - 1).trimEnd() + "…";
  return kept;
}

/** ffprobe -show_streams -show_format JSON -> { durationSec, hasAudio, hasVideo }. */
export function parseProbe(probe) {
  const streams = Array.isArray(probe?.streams) ? probe.streams : [];
  const video = streams.find((s) => s.codec_type === "video");
  const hasAudio = streams.some((s) => s.codec_type === "audio");
  const d = Number(video?.duration) || Number(probe?.format?.duration) || 0;
  return { durationSec: Number(d.toFixed(3)), hasAudio, hasVideo: Boolean(video) };
}

/**
 * ffmpeg argument list that re-encodes and concatenates the shots with the concat FILTER.
 * inputs: [{ path, hasAudio, durationSec }] in play order.
 * captionPng: optional full-frame (720x1280) transparent PNG, overlaid on the whole cut.
 */
export function buildFfmpegArgs({ inputs, captionPng, out }) {
  if (!Array.isArray(inputs) || inputs.length === 0) throw new Error("need at least one shot to render");
  if (!out) throw new Error("need an output path");

  const args = ["-hide_banner", "-loglevel", "error", "-y"];
  for (const s of inputs) args.push("-i", s.path);
  if (captionPng) args.push("-i", captionPng);

  const parts = [];
  const pairs = [];
  inputs.forEach((s, i) => {
    const d = num(s.durationSec);
    parts.push(
      `[${i}:v]scale=${WIDTH}:${HEIGHT}:force_original_aspect_ratio=decrease,` +
        `pad=${WIDTH}:${HEIGHT}:(ow-iw)/2:(oh-ih)/2:color=black,setsar=1,fps=${FPS},format=yuv420p,` +
        `trim=duration=${d},setpts=PTS-STARTPTS[v${i}]`,
    );
    parts.push(
      s.hasAudio
        ? `[${i}:a]aresample=${SAMPLE_RATE},aformat=sample_fmts=fltp:channel_layouts=stereo,apad,atrim=duration=${d},asetpts=PTS-STARTPTS[a${i}]`
        : `anullsrc=r=${SAMPLE_RATE}:cl=stereo,atrim=duration=${d},aformat=sample_fmts=fltp,asetpts=PTS-STARTPTS[a${i}]`,
    );
    pairs.push(`[v${i}][a${i}]`);
  });
  parts.push(`${pairs.join("")}concat=n=${inputs.length}:v=1:a=1[vc][ac]`);
  parts.push(
    captionPng ? `[vc][${inputs.length}:v]overlay=0:0:format=auto,format=yuv420p[vout]` : `[vc]format=yuv420p[vout]`,
  );

  args.push(
    "-filter_complex", parts.join(";"),
    "-map", "[vout]", "-map", "[ac]",
    "-c:v", "libx264", "-preset", "veryfast", "-crf", "23", "-pix_fmt", "yuv420p", "-r", String(FPS),
    "-c:a", "aac", "-b:a", "128k", "-ar", String(SAMPLE_RATE), "-ac", "2",
    "-movflags", "+faststart",
    out,
  );
  return args;
}

/** CLI flags -> { mode: "loop" | "once" | "local", files?, caption?, out? }. */
export function parseArgs(argv) {
  if (argv.includes("--local")) {
    const files = [];
    let caption = "";
    let out = "";
    for (let i = argv.indexOf("--local") + 1; i < argv.length; i++) {
      const a = argv[i];
      if (a === "--caption") caption = argv[++i] ?? "";
      else if (a === "--out") out = argv[++i] ?? "";
      else if (!a.startsWith("--")) files.push(a);
    }
    if (files.length === 0) throw new Error("--local needs at least one shot file");
    if (!out) throw new Error("--local needs --out <file.mp4>");
    return { mode: "local", files, caption, out };
  }
  return { mode: argv.includes("--once") ? "once" : "loop" };
}
