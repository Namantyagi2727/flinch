# Flinch Backend Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** The Base44 entities, shared logic and backend functions for Flinch's event entry (docs/PLAN.md features 2, 5, 6, 7, 8, 9, 12, 13, 14, 15, 16), so the frontend (built by Naman's VS Code Claude) only calls functions.

**Architecture:** Base44 project layout. Entities are JSON Schema files in `base44/entities/`. Pure logic lives in `base44/shared/*.ts` (no imports from npm or `base44:runtime`, so it runs under both Deno and Node 23 tests). Each backend function in `base44/functions/<name>/entry.ts` is a thin handler: read input, call shared logic, read/write entities with `createClientFromRequest(req)` from `npm:@base44/sdk` using `base44.asServiceRole` (viewers are not logged in), call Oasis REST with the key from `secrets.get("OASIS_API_KEY")` (`base44:runtime`, read inside the handler).

**Tech Stack:** TypeScript, Deno (Base44 runtime), Node 23 `node --test` with type stripping for shared-logic tests. Oasis REST `https://api.joinoasis.com/api/v1`, header `X-API-Key`.

**Spec:** docs/PLAN.md and docs/CONTRACT.md (contract wins on names and shapes).

**Branch / workspace:** git worktree `.worktrees/backend` on branch `naman-backend`. Subagents never commit; the supervisor reviews and commits. No Claude attribution anywhere.

## Global Constraints
- Field and function names exactly as docs/CONTRACT.md.
- Imports between local TS files use explicit `.ts` extensions (Deno + Node type stripping both need it).
- No API keys in code, tests or logs. Oasis key only via `secrets.get("OASIS_API_KEY")` inside handlers.
- ViewerSession never stores a name; `deviceKey` is a random client id.
- Every handler returns JSON `{ error: string }` with status 400 for bad input, 404 for missing records, 502 when Oasis fails; never throws an unhandled error.
- Results are always computed per exact `cutId` + `cutVersion`.

## Contract additions (announce on #naman-madison)
- Study: `oasisAgents: { audience: string, editor: string, guard: string }` (Oasis teammate UUIDs for `mentions`), `originalCutId` (the cut the creator would otherwise ship), `thirdCutId` (null until approved).
- ViewerSession: `followupSentAt` (ISO), `followupMessageId`.

## Review Focus
1. Viewer refreshes or reopens the QR link → must get the same cut, not a new assignment (Task 3 test `sticky`).
2. Empty or whitespace-only recall answer, or a double submit → 400 with a readable message, no second record (Task 5 test via `validateSessionInput`).
3. Oasis slow or down → follow-up endpoint returns `waiting`, then `timeout` after 90 s, never hangs (Task 4 test `followupStatus timeout`).
4. Teammate reply without a valid JSON block, or with extra prose → parser returns `null` for JSON and the text is still shown (Task 4 test `lastJsonBlock`).
5. Round with zero or one viewer on a cut → stats return n, rates and a wide interval, no NaN (Task 2 test `zero n`).

---

### Task 1: Entities

**Files:** Create `base44/entities/{Study,Shot,Cut,Prediction,ViewerSession,Finding,EditProposal,Decision}.json`; Test `tests/entities.test.ts`

**Produces:** entity names and fields exactly as CONTRACT.md plus the contract additions above. Each file: `{ "name": "<Entity>", "type": "object", "properties": {...}, "required": [...] }`; enums as JSON Schema `enum`.

- [ ] Step 1: test `every entity parses and has the contract fields` — for each file, JSON.parse, assert `name` matches filename and every CONTRACT field is in `properties`.
- [ ] Step 2: run `node --test tests/entities.test.ts` → FAIL (files missing).
- [ ] Step 3: write the 8 files.
- [ ] Step 4: run → PASS.

### Task 2: Stats

**Files:** Create `base44/shared/stats.ts`; Test `tests/stats.test.ts`

**Produces:**
- `wilson(successes: number, n: number, z = 1.96): { rate: number, lo: number, hi: number }` — n = 0 → `{rate: 0, lo: 0, hi: 1}`.
- `diffInterval(a: {s:number,n:number}, b: {s:number,n:number}, z = 1.96): { diff: number, lo: number, hi: number, separable: boolean }` — Newcombe hybrid score interval from the two Wilson intervals; `separable` = interval excludes 0.
- `summarizeCut(sessions: ViewerSessionLike[]): { n, completed, completionRate, recallRate, mainRate, ci95Main: [lo, hi] }` where `ViewerSessionLike = { completed: boolean, recallScore: 0|1|null, mainMeasureScore: 0|1|null }`; unscored (null) sessions are excluded from that rate's n.

- [ ] Step 1: tests — `wilson(8,10)` rate 0.8, lo≈0.490, hi≈0.943 (±0.002); `zero n` → `{0,0,1}`; `diffInterval({s:8,n:10},{s:2,n:10})` separable true; `diffInterval({s:5,n:10},{s:4,n:10})` separable false; summarizeCut on 3 sessions with one null main score → mainRate over n=2.
- [ ] Step 2: run `node --test tests/stats.test.ts` → FAIL.
- [ ] Step 3: implement.
- [ ] Step 4: run → PASS.

### Task 3: Assignment

**Files:** Create `base44/shared/assign.ts`; Test `tests/assign.test.ts`

**Produces:** `chooseCut(args: { round: 1|2, deviceKey: string, existing: { deviceKey: string, cutId: string, round: number }[], round1CutIds: string[], originalCutId: string|null, thirdCutId: string|null, rand?: () => number }): { cutId: string, reused: boolean } | { error: string }`
- If `existing` has this deviceKey in any round → return that cutId, `reused: true` (one cut per person per study, sticky across refresh).
- Round 1 candidates = `round1CutIds`; round 2 candidates = `[thirdCutId, originalCutId]` (error if thirdCutId null).
- Pick the candidate with the fewest existing sessions in this round; ties broken by `rand`.

- [ ] Step 1: tests — `sticky`, `balances` (after A,A,B next is B), `round 2 needs third cut` (error), `never second cut` (device seen in round 1 asking in round 2 gets reused round-1 cut, not a new one).
- [ ] Step 2: run → FAIL. Step 3: implement. Step 4: run → PASS.

### Task 4: Oasis messages and client

**Files:** Create `base44/shared/oasis.ts`; Test `tests/oasis.test.ts`

**Produces:**
- `viewerAnswerMessage(s: { studyId, sessionId, cutName, cutVersion, secondsWatched, completed, recallAnswer, productAnswer }): string` — exact CONTRACT format `[study:S][session:V] cut=<name> v<version> watched=<sec>s completed=<bool> recall="<text>" product="<text>"` (double quotes inside answers replaced by single quotes).
- `parseFollowup(text: string, sessionId: string): string | null` — matches `[session:<id>] FOLLOWUP: <q>`.
- `lastJsonBlock(text: string): Record<string, unknown> | null` — last fenced ```json or ``` block that parses; else null.
- `messageText(m: Record<string, unknown>): string` — returns `m.content ?? m.text ?? ""` (Oasis response field name unverified).
- `followupStatus(sentAtIso: string|null, found: string|null, now: Date, timeoutSec = 90): "waiting"|"ready"|"timeout"`.
- `class OasisClient { constructor(apiKey: string, fetchFn = fetch, base = "https://api.joinoasis.com/api/v1"); postMessage(roomId: string, content: string, mentions: string[], idempotencyKey: string): Promise<{ id: string }>; listMessages(roomId: string, opts?: { limit?: number, before?: string }): Promise<Record<string, unknown>[]> }` — header `X-API-Key`, JSON body `{content, mentions, idempotency_key}`; non-2xx → throws `OasisError(status, bodyText)`; listMessages accepts either an array or `{ messages | items | data: [] }` response.

- [ ] Step 1: tests with a fake fetch — header and body shape, 422 → OasisError, list shape variants, parseFollowup, `lastJsonBlock` (prose + two blocks → last; broken JSON → null), `followupStatus timeout` (sent 91 s ago, not found → timeout).
- [ ] Step 2: run → FAIL. Step 3: implement. Step 4: run → PASS.

### Task 5: Study and viewer functions

**Files:** Create `base44/functions/{assignCut,recordSession,results,buildThirdCut}/entry.ts`; Create `base44/shared/validate.ts`; Test `tests/validate.test.ts`

**Consumes:** Task 1 entities, `chooseCut` (Task 3), `summarizeCut`, `diffInterval` (Task 2).
**Produces (handler I/O per CONTRACT):**
- `assignCut {studyId, deviceKey}` → `{sessionId, cutId, cutVersion, shotUrls, caption}`; round from Study.phase (`round1` → 1, `retest` → 2, else 400 "study is not collecting viewers"); creates ViewerSession on first visit.
- `recordSession {sessionId, ...}` → `{ok:true}`; uses `validateSessionInput(input): { ok: true } | { error: string }` (recallAnswer and productAnswer non-blank, ≤ 1000 chars, secondsWatched ≥ 0); second submit for a session with a recallAnswer already → 409 "already answered".
- `results {studyId, round}` → `{ cuts: [{cutId, cutVersion, name, ...summarizeCut}], comparison: diffInterval on mainMeasure between the two cuts of that round | null }`.
- `buildThirdCut {proposalId}` → only when EditProposal.status `approved` and guardVerdict `pass`; creates Cut `{origin:"editor", name:"Third cut", version: max+1, shotIds, caption, status:"approved"}`, sets Study.thirdCutId, EditProposal.resultCutId; else 409 with reason. Rendering is out of this task (method pending Naman).

- [ ] Step 1: tests for `validateSessionInput` (blank, whitespace, too long, ok).
- [ ] Step 2: run → FAIL. Step 3: implement validate.ts and the four handlers. Step 4: run all `node --test tests/` → PASS.
- [ ] Step 5: handlers cannot run locally (no base44 CLI); reviewer checks them by reading against CONTRACT. Live check happens when Naman's VS Code Claude deploys.

### Task 6: Oasis bridge functions

**Files:** Create `base44/functions/{oasisSendViewerAnswer,oasisGetFollowup,oasisPostSummary,oasisRoomFeed,oasisSay}/entry.ts`

**Consumes:** Task 4 (`OasisClient`, `viewerAnswerMessage`, `parseFollowup`, `messageText`, `lastJsonBlock`, `followupStatus`), Task 2 `summarizeCut`.
**Produces (per CONTRACT):**
- `oasisSendViewerAnswer {sessionId}` → posts to Study.followupRoomId mentioning `oasisAgents.audience`, idempotency key `followup-<sessionId>`; stores followupSentAt, followupMessageId.
- `oasisGetFollowup {sessionId}` → lists last 50 follow-up room messages, finds `parseFollowup`; on ready, saves `followupQuestion`; returns `{status, question?}`.
- `oasisPostSummary {studyId, round}` → posts per-cut counts (n, completion, recall, main rate, interval) plus every recall/product answer with its sessionId (no names) to creativeRoomId mentioning Audience; idempotency `summary-<studyId>-<round>`.
- `oasisRoomFeed {studyId, after?}` → `{messages: [{id, from, text, createdAt, json}]}` with `json = lastJsonBlock(text)`.
- `oasisSay {studyId, text, mentions}` → posts to creativeRoomId; mentions given as role names (`audience|editor|guard`) mapped to `oasisAgents` ids.
- Any OasisError → 502 `{error: "Oasis: <status>"}`; missing key → 500 `{error: "OASIS_API_KEY not set"}`.

- [ ] Step 1: write the five handlers. Step 2: `node --test tests/` still PASS. Step 3: reviewer reads against CONTRACT.
