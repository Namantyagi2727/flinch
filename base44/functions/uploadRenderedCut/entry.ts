// uploadRenderedCut {cutId, mp4Base64} -> {cutId, videoUrl}
// Called only by the laptop render worker (tools/render/worker.mjs). Header x-render-token must equal RENDER_TOKEN.
// Stores the MP4 with Base44's built-in file upload integration (service role) and sets Cut.videoUrl.
//
// Upload call per the SDK reference, https://docs.base44.com/developers/references/sdk/docs/type-aliases/integrations :
//   const { file_url } = await base44.integrations.Core.UploadFile({ file });   // file: File -> public URL
// (https://docs.base44.com/Integrations/built-in-integrations.md: "UploadPublicFile was previously called UploadFile.
//  Apps that use the old name keep working.")
// UNVERIFIED: the docs only show this from the browser (React). Calling it via asServiceRole from a Deno function
// with a Web `File` built from bytes is our best reading of the docs, not a documented example. Also unverified:
// Base44's request body size limit (a 25 MB MP4 is ~34 MB of base64) and the per-file upload limit.
import { createClientFromRequest } from "npm:@base44/sdk";
import { secrets } from "base44:runtime";
import { byId, isId, json, readBody } from "../../shared/http.ts";

const MAX_BYTES = 25 * 1024 * 1024;

function sameToken(a: string, b: string): boolean {
  if (a.length !== b.length) return false;
  let diff = 0;
  for (let i = 0; i < a.length; i++) diff |= a.charCodeAt(i) ^ b.charCodeAt(i);
  return diff === 0;
}

/** Decoded size of a base64 string without decoding it. */
function decodedSize(b64: string): number {
  const pad = b64.endsWith("==") ? 2 : b64.endsWith("=") ? 1 : 0;
  return Math.floor((b64.length * 3) / 4) - pad;
}

/** base64 -> bytes in chunks, so the function never holds a second full-size binary string (128 MB memory limit). */
function decodeBase64(b64: string): Uint8Array {
  const out = new Uint8Array(decodedSize(b64));
  const CHUNK = 4 * 256 * 1024; // multiple of 4
  let o = 0;
  for (let i = 0; i < b64.length; i += CHUNK) {
    const bin = atob(b64.slice(i, i + CHUNK));
    for (let j = 0; j < bin.length; j++) out[o++] = bin.charCodeAt(j);
  }
  return o === out.length ? out : out.subarray(0, o);
}

export default async function handler(req: Request): Promise<Response> {
  try {
    const expected = await secrets.get("RENDER_TOKEN");
    if (!expected) return json({ error: "RENDER_TOKEN not set" }, 500);
    if (!sameToken(req.headers.get("x-render-token") ?? "", expected)) return json({ error: "unauthorized" }, 401);

    const body = await readBody(req);
    if (!body || !isId(body.cutId)) return json({ error: "cutId is required" }, 400);
    if (typeof body.mp4Base64 !== "string" || body.mp4Base64 === "") return json({ error: "mp4Base64 is required" }, 400);
    const b64 = body.mp4Base64.replace(/^data:[^,]*,/, "").replace(/\s+/g, "");
    if (!/^[A-Za-z0-9+/]*={0,2}$/.test(b64) || b64.length % 4 !== 0) return json({ error: "mp4Base64 is not valid base64" }, 400);
    if (decodedSize(b64) > MAX_BYTES) return json({ error: "file is over 25 MB" }, 413);

    const base44 = createClientFromRequest(req);
    const db = base44.asServiceRole.entities;
    const cut = await byId(db.Cut, body.cutId);
    if (!cut) return json({ error: "cut not found" }, 404);
    if (cut.videoUrl) return json({ error: "cut already has a video", cutId: cut.id, videoUrl: cut.videoUrl }, 409);

    const bytes = decodeBase64(b64);
    // MP4 files carry an "ftyp" box at byte 4.
    if (bytes.length < 12 || String.fromCharCode(...bytes.subarray(4, 8)) !== "ftyp") {
      return json({ error: "file is not an MP4" }, 400);
    }

    const file = new File([bytes], `cut-${cut.id}-v${cut.version ?? 1}.mp4`, { type: "video/mp4" });
    const { file_url } = await base44.asServiceRole.integrations.Core.UploadFile({ file });
    if (!file_url) return json({ error: "upload returned no file_url" }, 502);

    await db.Cut.update(cut.id, { videoUrl: file_url });
    return json({ cutId: cut.id, videoUrl: file_url });
  } catch (e) {
    return json({ error: `uploadRenderedCut failed: ${(e as Error).message}` }, 500);
  }
}
