import { test } from "node:test";
import assert from "node:assert/strict";
import {
  viewerAnswerMessage,
  parseFollowup,
  lastJsonBlock,
  messageText,
  followupStatus,
  OasisClient,
  OasisError,
} from "../base44/shared/oasis.ts";

type Call = { url: string; init: RequestInit };

function fakeFetch(status: number, body: unknown, calls: Call[] = []) {
  return async (url: string | URL | Request, init: RequestInit = {}) => {
    calls.push({ url: String(url), init });
    const text = typeof body === "string" ? body : JSON.stringify(body);
    return new Response(text, { status, headers: { "content-type": "application/json" } });
  };
}

test("viewerAnswerMessage uses the contract format and swaps double quotes", () => {
  const msg = viewerAnswerMessage({
    studyId: "S1",
    sessionId: "V1",
    cutName: "Story open",
    cutVersion: 2,
    secondsWatched: 14,
    completed: true,
    recallAnswer: 'a dog said "hi"',
    productAnswer: "cleans\nhands-free",
  });
  assert.equal(
    msg,
    `[study:S1][session:V1] cut=Story open v2 watched=14s completed=true recall="a dog said 'hi'" product="cleans hands-free"`,
  );
});

test("parseFollowup finds the question for this session only", () => {
  const text = "thinking...\n[session:V1] FOLLOWUP: What made you keep watching?\nthanks";
  assert.equal(parseFollowup(text, "V1"), "What made you keep watching?");
  assert.equal(parseFollowup(text, "V2"), null);
  assert.equal(parseFollowup("[session:V1] FOLLOWUP:   ", "V1"), null);
  assert.equal(parseFollowup("no tag here", "V1"), null);
});

test("lastJsonBlock returns the last parseable block, else null", () => {
  const text = 'Here is my view.\n```json\n{"type":"finding","claim":"a"}\n```\nMore prose.\n```\n{"type":"guard","verdict":"pass"}\n```\nDone.';
  assert.deepEqual(lastJsonBlock(text), { type: "guard", verdict: "pass" });
  assert.equal(lastJsonBlock('prose\n```json\n{"type": broken\n```'), null);
  assert.equal(lastJsonBlock("just prose, no block"), null);
  assert.equal(lastJsonBlock("```json\n[1,2]\n```"), null);
});

test("messageText reads content, then text, else empty", () => {
  assert.equal(messageText({ content: "a", text: "b" }), "a");
  assert.equal(messageText({ text: "b" }), "b");
  assert.equal(messageText({}), "");
});

test("followupStatus timeout", () => {
  const now = new Date("2026-12-11T15:00:00Z");
  const sent91 = new Date(now.getTime() - 91_000).toISOString();
  const sent30 = new Date(now.getTime() - 30_000).toISOString();
  assert.equal(followupStatus(sent91, null, now), "timeout");
  assert.equal(followupStatus(sent30, null, now), "waiting");
  assert.equal(followupStatus(sent91, "Why?", now), "ready");
  assert.equal(followupStatus(null, null, now), "waiting");
});

test("postMessage sends X-API-Key and the JSON body shape", async () => {
  const calls: Call[] = [];
  const client = new OasisClient("test-key", fakeFetch(201, { id: "m1", content: "hi" }, calls));
  const res = await client.postMessage("room1", "hi", ["u1"], "followup-V1");
  assert.deepEqual(res, { id: "m1" });
  assert.equal(calls[0].url, "https://api.joinoasis.com/api/v1/rooms/room1/messages");
  assert.equal(calls[0].init.method, "POST");
  const headers = new Headers(calls[0].init.headers);
  assert.equal(headers.get("X-API-Key"), "test-key");
  assert.equal(headers.get("Content-Type"), "application/json");
  assert.deepEqual(JSON.parse(String(calls[0].init.body)), {
    content: "hi",
    mentions: ["u1"],
    idempotency_key: "followup-V1",
  });
});

test("non-2xx throws OasisError with status and body", async () => {
  const client = new OasisClient("test-key", fakeFetch(422, { detail: "bad" }));
  await assert.rejects(client.postMessage("room1", "", [], "k"), (e: unknown) => {
    assert.ok(e instanceof OasisError);
    assert.equal(e.status, 422);
    assert.match(e.body, /bad/);
    return true;
  });
});

test("listMessages accepts array and wrapped response shapes", async () => {
  const msgs = [{ id: "a" }, { id: "b" }];
  for (const body of [msgs, { messages: msgs, has_more: false }, { items: msgs }, { data: msgs }]) {
    const client = new OasisClient("test-key", fakeFetch(200, body));
    assert.deepEqual(await client.listMessages("room1"), msgs);
  }
  const unknown = new OasisClient("test-key", fakeFetch(200, { other: 1 }));
  assert.deepEqual(await unknown.listMessages("room1"), []);
});

test("listMessages passes limit and before as query params", async () => {
  const calls: Call[] = [];
  const client = new OasisClient("test-key", fakeFetch(200, [], calls));
  await client.listMessages("room 1", { limit: 50, before: "c9" });
  assert.equal(calls[0].url, "https://api.joinoasis.com/api/v1/rooms/room%201/messages?limit=50&before=c9");
  assert.equal(new Headers(calls[0].init.headers).get("X-API-Key"), "test-key");
});

test("network failure or slow Oasis throws OasisError status 0, never hangs", async () => {
  const down = new OasisClient("test-key", async () => {
    throw new TypeError("fetch failed");
  });
  await assert.rejects(down.listMessages("room1"), (e: unknown) => e instanceof OasisError && e.status === 0);

  const hang = (_u: string, init: RequestInit = {}) =>
    new Promise<Response>((_res, rej) => init.signal?.addEventListener("abort", () => rej(init.signal?.reason)));
  const slow = new OasisClient("test-key", hang, undefined, 20);
  await assert.rejects(slow.listMessages("room1"), (e: unknown) => {
    assert.ok(e instanceof OasisError);
    assert.equal(e.status, 0);
    assert.equal(e.message, "Oasis: unreachable");
    return true;
  });
});
