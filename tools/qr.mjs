// Make the QR code the judges and venue viewers scan.
//   node tools/qr.mjs <url> <out.png> [sizePx]
// Uses ffmpeg's qrencodesrc filter, so there is no dependency to install.
import { execFileSync } from "node:child_process";
import { mkdirSync, mkdtempSync, writeFileSync, rmSync } from "node:fs";
import { dirname, resolve, join } from "node:path";
import { tmpdir } from "node:os";

const [url, out, size = "1200"] = process.argv.slice(2);
if (!url || !out) {
  console.error("usage: node tools/qr.mjs <url> <out.png> [sizePx]");
  process.exit(1);
}
mkdirSync(dirname(resolve(out)), { recursive: true });

// The URL goes in a file rather than in the filter string: ffmpeg's filter parser splits on
// ":" and does not honour quotes here, so "https://..." would be read as an option name.
// Running ffmpeg with cwd set to that folder keeps the path inside the filter colon-free.
const work = mkdtempSync(join(tmpdir(), "flinch-qr-"));
try {
  writeFileSync(join(work, "url.txt"), url, "utf8");
  // padded_qrcode_width adds the quiet zone a scanner needs; error level H survives a
  // printed sheet being creased or half-lit in a venue.
  const q = Math.round(Number(size) * 0.9);
  execFileSync("ffmpeg", [
    "-y",
    "-f", "lavfi",
    "-i", `qrencodesrc=textfile=url.txt:qrcode_width=${q}:padded_qrcode_width=${size}:level=H`,
    "-frames:v", "1",
    resolve(out),
  ], { cwd: work, stdio: ["ignore", "ignore", "inherit"] });
} finally {
  rmSync(work, { recursive: true, force: true });
}

console.log(JSON.stringify({ url, out: resolve(out), sizePx: Number(size) }, null, 2));
