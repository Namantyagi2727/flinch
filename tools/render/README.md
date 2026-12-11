# Third-cut render worker

Renders approved third cuts (PLAN risk 1, option B) to MP4 on this laptop with ffmpeg and uploads them back to Base44.

How it works: `buildThirdCut` creates a Cut (`origin: "editor"`, `status: "approved"`, no `videoUrl`). The worker polls
`pendingRenders` every 5 s, downloads the shots, joins them with ffmpeg at 720x1280, 30 fps, h264 + aac, burns in the
caption, and posts the file to `uploadRenderedCut`, which stores it and sets `Cut.videoUrl`.

## Setup (once)
1. Pick a long random token, e.g. `openssl rand -hex 24`.
2. Base44 dashboard → Secrets: add `RENDER_TOKEN` with that value. Deploy `pendingRenders` and `uploadRenderedCut`.
3. Locally, set the same token plus the functions URL (in your shell or `.env`):
   ```sh
   export RENDER_TOKEN=...
   export FLINCH_FUNCTIONS_BASE=https://<app-domain>/functions
   ```

Needs: Node 23, ffmpeg + ffprobe (`/opt/homebrew/bin` or on PATH), and `python3` with Pillow for the caption.
No npm install is needed. Without Pillow the worker still renders, but without the caption, and prints a warning.

## Run
```sh
node tools/render/worker.mjs          # keep running during the demo; one log line per cut
node tools/render/worker.mjs --once   # one pass, then exit
```
Log lines: `rendered cut <id> v<version> -> <url>`, or `FAILED cut <id> v<version>: <reason>`. A failed cut is retried after 60 s.

Test without Base44:
```sh
node tools/render/worker.mjs --local shot1.mp4 shot2.mp4 shot3.mp4 --caption "text" --out out.mp4
```

## Notes
- Caption: this ffmpeg has no drawtext/subtitles filter, so `caption.py` (Pillow) draws the wrapped caption, white text
  on a dark box in the bottom third, into a transparent 720x1280 PNG that ffmpeg overlays.
- Shots of any size are letterboxed to portrait 720x1280. Each shot keeps its own audio; shots without audio get silence.
- Uploads over 25 MB are rejected (413). A 15–30 s cut is usually a few MB.
