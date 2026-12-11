#!/usr/bin/env node
// Flinch third-cut render worker (PLAN risk 1, option B): renders approved editor cuts to MP4 with ffmpeg
// on this laptop and uploads them back to Base44.
//
//   node tools/render/worker.mjs            poll every 5 s
//   node tools/render/worker.mjs --once     one pass, then exit
//   node tools/render/worker.mjs --local a.mp4 b.mp4 c.mp4 --caption "text" --out out.mp4
//
// Env (remote modes): FLINCH_FUNCTIONS_BASE (e.g. https://<app-domain>/functions), RENDER_TOKEN.
import { execFile } from "node:child_process";
import { existsSync } from "node:fs";
import { mkdtemp, readFile, rm, stat, writeFile } from "node:fs/promises";
import { tmpdir } from "node:os";
import { extname, join } from "node:path";
import { fileURLToPath } from "node:url";
import { promisify } from "node:util";
import { HEIGHT, WIDTH, buildFfmpegArgs, parseArgs, parseProbe, wrapCaption } from "./lib.mjs";

const run = promisify(execFile);
const bin = (name) => (existsSync(`/opt/homebrew/bin/${name}`) ? `/opt/homebrew/bin/${name}` : name);
const FFMPEG = bin("ffmpeg");
const FFPROBE = bin("ffprobe");
const CAPTION_PY = fileURLToPath(new URL("./caption.py", import.meta.url));
const MAX_UPLOAD_BYTES = 25 * 1024 * 1024; // uploadRenderedCut rejects larger files with 413
const POLL_MS = 5000;
const RETRY_FAILED_MS = 60000;

const log = (msg) => console.log(`${new Date().toISOString()} ${msg}`);
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));

async function probe(file) {
  const { stdout } = await run(FFPROBE, ["-v", "error", "-show_streams", "-show_format", "-of", "json", file]);
  const p = parseProbe(JSON.parse(stdout));
  if (!p.hasVideo) throw new Error(`${file} has no video stream`);
  if (!(p.durationSec > 0)) throw new Error(`${file} has no readable duration`);
  return p;
}

let pillow; // cached: is Pillow importable?
async function hasPillow() {
  if (pillow === undefined) {
    pillow = await run("python3", ["-I", "-c", "import PIL"]).then(() => true, () => false);
  }
  return pillow;
}

/** Caption PNG path, or null (with a warning) when it can't be drawn. */
async function captionPng(caption, dir) {
  const lines = wrapCaption(caption, 24, 4);
  if (lines.length === 0) return null;
  if (!(await hasPillow())) {
    log("WARNING: python3 Pillow not available; rendering WITHOUT the caption");
    return null;
  }
  const out = join(dir, "caption.png");
  try {
    await run("python3", ["-I", CAPTION_PY, out, String(WIDTH), String(HEIGHT), JSON.stringify(lines)]);
    return out;
  } catch (e) {
    log(`WARNING: caption drawing failed (${firstLine(e)}); rendering WITHOUT the caption`);
    return null;
  }
}

const firstLine = (e) => String(e?.stderr || e?.message || e).trim().split("\n")[0];

/** Render shot files (play order) + caption to outPath. */
async function renderShots(files, caption, outPath, workDir) {
  const inputs = [];
  for (const path of files) inputs.push({ path, ...(await probe(path)) });
  const png = await captionPng(caption, workDir);
  try {
    await run(FFMPEG, buildFfmpegArgs({ inputs, captionPng: png, out: outPath }), { maxBuffer: 16 * 1024 * 1024 });
  } catch (e) {
    throw new Error(`ffmpeg failed: ${firstLine(e)}`);
  }
  return { captioned: Boolean(png) };
}

// ---- Base44 ----

function config() {
  const base = (process.env.FLINCH_FUNCTIONS_BASE ?? "").replace(/\/+$/, "");
  const token = process.env.RENDER_TOKEN ?? "";
  if (!base || !token) {
    console.error("Set FLINCH_FUNCTIONS_BASE and RENDER_TOKEN (see tools/render/README.md).");
    process.exit(2);
  }
  return { base, token };
}

async function call(cfg, fn, body, timeoutMs) {
  const res = await fetch(`${cfg.base}/${fn}`, {
    method: "POST",
    headers: { "Content-Type": "application/json", "x-render-token": cfg.token },
    body: JSON.stringify(body),
    signal: AbortSignal.timeout(timeoutMs),
  });
  const text = await res.text();
  let data;
  try {
    data = JSON.parse(text);
  } catch {
    data = { error: text.slice(0, 200) };
  }
  if (!res.ok) throw new Error(`${fn} HTTP ${res.status}: ${data?.error ?? text.slice(0, 200)}`);
  return data;
}

async function download(url, file) {
  const res = await fetch(url, { signal: AbortSignal.timeout(120000) });
  if (!res.ok) throw new Error(`download ${url} HTTP ${res.status}`);
  await writeFile(file, Buffer.from(await res.arrayBuffer()));
}

async function renderJob(cfg, job) {
  const dir = await mkdtemp(join(tmpdir(), "flinch-render-"));
  try {
    const shots = Array.isArray(job.shots) ? job.shots : [];
    if (shots.length === 0) throw new Error("job has no shots");
    const files = [];
    for (const [i, s] of shots.entries()) {
      if (!s.videoUrl) throw new Error(`shot ${s.id} has no videoUrl`);
      const ext = extname(new URL(s.videoUrl).pathname).slice(0, 6) || ".mp4";
      const file = join(dir, `shot-${i}${ext}`);
      await download(s.videoUrl, file);
      files.push(file);
    }
    const out = join(dir, "cut.mp4");
    const { captioned } = await renderShots(files, job.caption, out, dir);
    const size = (await stat(out)).size;
    if (size > MAX_UPLOAD_BYTES) throw new Error(`rendered file is ${(size / 1048576).toFixed(1)} MB, over the 25 MB upload limit`);
    const mp4Base64 = (await readFile(out)).toString("base64");
    const r = await call(cfg, "uploadRenderedCut", { cutId: job.cutId, mp4Base64 }, 180000);
    return { url: r.videoUrl, captioned };
  } finally {
    await rm(dir, { recursive: true, force: true });
  }
}

const failedAt = new Map(); // `${cutId}:v${version}` -> last failure time, so a broken job isn't retried every 5 s

async function pass(cfg) {
  const { jobs = [] } = await call(cfg, "pendingRenders", {}, 30000);
  for (const job of jobs) {
    const key = `${job.cutId}:v${job.version}`;
    if (Date.now() - (failedAt.get(key) ?? 0) < RETRY_FAILED_MS) continue;
    try {
      const { url, captioned } = await renderJob(cfg, job);
      failedAt.delete(key);
      log(`rendered cut ${job.cutId} v${job.version} -> ${url}${captioned ? "" : " (no caption)"}`);
    } catch (e) {
      failedAt.set(key, Date.now());
      log(`FAILED cut ${job.cutId} v${job.version}: ${e instanceof Error ? e.message : String(e)}`);
    }
  }
  return jobs.length;
}

async function main() {
  let opts;
  try {
    opts = parseArgs(process.argv.slice(2));
  } catch (e) {
    console.error(e.message);
    process.exit(2);
  }

  if (opts.mode === "local") {
    const dir = await mkdtemp(join(tmpdir(), "flinch-render-"));
    try {
      const { captioned } = await renderShots(opts.files, opts.caption, opts.out, dir);
      log(`rendered ${opts.files.length} shots -> ${opts.out}${captioned ? "" : " (no caption)"}`);
    } catch (e) {
      log(`FAILED local render: ${e.message}`);
      process.exitCode = 1;
    } finally {
      await rm(dir, { recursive: true, force: true });
    }
    return;
  }

  const cfg = config();
  if (opts.mode === "once") {
    try {
      const n = await pass(cfg);
      if (n === 0) log("no cuts waiting to render");
    } catch (e) {
      log(`ERROR ${e.message}`);
      process.exitCode = 1;
    }
    return;
  }

  log(`render worker polling ${cfg.base}/pendingRenders every ${POLL_MS / 1000} s (Ctrl-C to stop)`);
  let lastError = "";
  for (;;) {
    try {
      await pass(cfg);
      lastError = "";
    } catch (e) {
      if (e.message !== lastError) log(`ERROR ${e.message}`); // don't repeat the same error every 5 s
      lastError = e.message;
    }
    await sleep(POLL_MS);
  }
}

main();
