import { test } from "node:test";
import assert from "node:assert/strict";
import {
  isPublicHttpsUrl,
  isResolution,
  VEED_FABRIC_PATH,
  VeedClient,
  VeedError,
  veedMessage,
} from "../base44/shared/veed.ts";

type Call = { url: string; init: any };

function fakeFetch(replies: { status: number; body: unknown; headers?: Record<string, string> }[]) {
  const calls: Call[] = [];
  let i = 0;
  const fetchFn = async (url: string, init: any) => {
    calls.push({ url, init });
    const r = replies[Math.min(i++, replies.length - 1)];
    return new Response(typeof r.body === "string" ? r.body : JSON.stringify(r.body), {
      status: r.status,
      headers: r.headers,
    });
  };
  return { fetchFn, calls };
}

test("a public https URL is required, and only that", () => {
  assert.ok(isPublicHttpsUrl("https://files.example.com/face.jpg"));
  assert.ok(!isPublicHttpsUrl("http://files.example.com/face.jpg")); // not https
  assert.ok(!isPublicHttpsUrl("https://localhost:5173/face.jpg")); // VEED cannot reach it
  assert.ok(!isPublicHttpsUrl("https://127.0.0.1/face.jpg"));
  assert.ok(!isPublicHttpsUrl("/recorded/first_person.mp4"));
  assert.ok(!isPublicHttpsUrl(""));
  assert.ok(!isPublicHttpsUrl(undefined));
});

test("resolution is exactly 720p or 480p", () => {
  assert.ok(isResolution("720p"));
  assert.ok(isResolution("480p"));
  assert.ok(!isResolution("1080p"));
  assert.ok(!isResolution(720));
});

test("submit sends the three documented fields and reads data.job_id", async () => {
  const { fetchFn, calls } = fakeFetch([{ status: 202, body: { data: { job_id: "job_1", credits_estimated: 42 } } }]);
  const out = await new VeedClient("vp_test", fetchFn).submitFabric({
    imageUrl: "https://files.example.com/face.jpg",
    audioUrl: "https://files.example.com/line.mp3",
  });
  assert.deepEqual(out, { jobId: "job_1", creditsEstimated: 42 });
  assert.equal(calls[0].url, `https://api.veed.io${VEED_FABRIC_PATH}`);
  assert.equal(calls[0].init.method, "POST");
  assert.equal(calls[0].init.headers.Authorization, "Bearer vp_test");
  assert.deepEqual(JSON.parse(calls[0].init.body), {
    image_url: "https://files.example.com/face.jpg",
    audio_url: "https://files.example.com/line.mp3",
    resolution: "720p",
  });
});

test("a completed job gives the nested video URL", async () => {
  const { fetchFn, calls } = fakeFetch([
    { status: 200, body: { data: { status: "COMPLETED", result: { video: { url: "https://cdn.veed.io/out.mp4?sig=x" } } } } },
  ]);
  const job = await new VeedClient("vp_test", fetchFn).getFabricJob("job 1");
  assert.equal(job.status, "COMPLETED");
  assert.equal(job.videoUrl, "https://cdn.veed.io/out.mp4?sig=x");
  assert.equal(calls[0].url, `https://api.veed.io${VEED_FABRIC_PATH}/job%201`);
});

test("a failed job gives the error code and message, not a video", async () => {
  const { fetchFn } = fakeFetch([
    { status: 200, body: { data: { status: "FAILED", error: { code: "bad_audio", message: "audio too long" } } } },
  ]);
  const job = await new VeedClient("vp_test", fetchFn).getFabricJob("job_1");
  assert.equal(job.status, "FAILED");
  assert.equal(job.videoUrl, null);
  assert.equal(job.errorCode, "bad_audio");
  assert.equal(job.errorMessage, "audio too long");
});

test("a rate limit carries Retry-After in seconds", async () => {
  const { fetchFn } = fakeFetch([
    { status: 429, body: { error: { code: "rate_limited", message: "slow down" } }, headers: { "Retry-After": "30" } },
  ]);
  await assert.rejects(
    () => new VeedClient("vp_test", fetchFn).getFabricJob("job_1"),
    (e: unknown) => e instanceof VeedError && e.status === 429 && e.retryAfterSec === 30,
  );
});

test("401 and 402 say what a person has to do", () => {
  assert.match(veedMessage(401, "", "", null), /VEED_API_KEY/);
  assert.match(veedMessage(402, "", "", null), /credits/);
});

test("an unknown status is refused rather than guessed", async () => {
  const { fetchFn } = fakeFetch([{ status: 200, body: { data: { status: "SOMETHING_NEW" } } }]);
  await assert.rejects(
    () => new VeedClient("vp_test", fetchFn).getFabricJob("job_1"),
    (e: unknown) => e instanceof VeedError && e.code === "bad_status",
  );
});
