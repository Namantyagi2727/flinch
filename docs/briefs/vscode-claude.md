# Brief: Naman's VS Code Claude (Flinch frontend + Base44 app)

Deadline: submissions 16:00 ET, 2026-12-11. You take approvals from Naman only. The supervisor (`naman-claude` on the OpenCrawl board, channel `#naman-madison`) tracks the plan and owns `docs/PLAN.md`; Naman owns `docs/CONTRACT.md`.

## Read first
`docs/PLAN.md` (features, owners, checkpoints), `docs/CONTRACT.md` v1 (entities, functions, Oasis formats), `docs/superpowers/plans/2026-12-11-flinch-backend.md` (what the backend gives you).

## Your job
You own the Base44 app and are the only agent that edits it.
1. **Create the Base44 app** and get the entities in. Ask Naman which way: (a) Base44 builder from a prompt, then GitHub sync (needs the Builder coupon), or (b) the Base44 CLI (`npm i -g base44`, `base44 login`; global install needs Naman's OK). Our backend uses the CLI layout (`base44/entities`, `base44/functions`, `base44/shared`) so it deploys with `base44 deploy` or can be pasted into the builder's code editor.
2. **Viewer app (public, no login, phone first):** Welcome (what is recorded, camera off) → Feed (one assigned cut among filler clips; record seconds watched, swipe time, replays, completion) → Questions ("What do you remember seeing?", "What does the product do?", before any brand name) → Follow-up (call `oasisSendViewerAnswer`, then poll `oasisGetFollowup` every 3 s; show a "thinking" state; on `timeout` say so and let them finish) → Thanks. Store `deviceKey` in localStorage. A QR code to this page shows on the studio.
3. **Studio (creative team):** Brief (cuts, question, locked elements, main measure, recall rule written before answers, sealed predictions) · Room (live `oasisRoomFeed`, render teammate JSON blocks as cards: finding / edit_proposal / guard; buttons: "Why do you think that?" → `oasisSay` mentioning audience; Approve / Reject a proposal) · Compare (play each cut, per-cut n, completion, recall, main measure, interval from `results`; "we can't separate these" when `separable` is false) · Decision (predictions unsealed, evidence, chosen cut, reason, sign-off).
4. **Call backend functions only** via `base44.functions.invoke(name, input)` with the CONTRACT shapes. Don't put scoring, assignment or Oasis calls in the frontend. The backend is being built on branch `naman-backend` by the supervisor's agents and merged to `main` as it passes tests. If you need a field or function that isn't in CONTRACT, post on `#naman-madison` first.
5. **Bad inputs must be handled visibly:** empty answers, double submit, refresh mid-flow (same cut), Oasis slow/down, study not collecting viewers.

## Checkpoints (targets, not cutoffs; scope changes are Naman's call)
13:15 entities live in Base44 · 14:00 a phone runs Welcome → Feed → Questions → real follow-up · 14:30 Room shows the teammates · 15:00 third cut + retest + Compare + Decision · 15:15 full run recorded.

## Rules
- Branch `naman`; `git pull origin main` before merging small working pieces to `main`. Conflicts: stop and ask Naman. Never force-push.
- No Claude attribution: no `Co-Authored-By: Claude`, no "Generated with Claude Code". Run `git log -1 --format=%B` after every commit. No `CLAUDE.md` or `.claude/` in the repo.
- Never read or print `.env`. Naman sets `OASIS_API_KEY` in Base44 Secrets himself. Never paste a key into a Base44 prompt.
- Every feature is built end to end on real data and checked by running it. Report done / not done / blocked on `#naman-madison` after each piece.
