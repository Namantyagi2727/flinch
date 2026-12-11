> **SUPERSEDED.** This describes an earlier direction. The current build follows [SPEC-FINAL.md](SPEC-FINAL.md).

# Flinch — event build plan

Madison Avenue hackathon, 2026-12-11. Track 4 (The Creative Department). Submit by **16:00 ET**.
Team: Naman (Namantyagi2727), Khyati (khyatithapliyal). Source of truth for the idea: "Flinch: what we are building and why" (@KT).
Scope is Naman's call. This file lists what the team's doc defines as the event entry; nothing here is cut or stubbed.

## The event entry (from the Flinch doc)
One complete study, run end to end on real footage and real viewers:
a creator brings two competing openings and records which one they'd ship → fresh viewers each see one opening in a feed → an Oasis teammate asks each a private follow-up → the Editor uses an answer to make a playable third cut from approved footage → Brand Guard checks it → the creator approves → fresh viewers compare third cut vs the original → the creator records which cut ships and why.

## Features (event entry) and owner
| # | Feature | Where a judge sees it | Owner |
|---|---|---|---|
| 1 | Decision brief: two cuts (as shots), the question, locked elements | Studio › Brief | Naman (app) · Khyati (content) |
| 2 | Private predictions, sealed until results | Studio › Brief, revealed on Decision | Naman |
| 3 | Viewer consent + Welcome (what is recorded, camera off) | Viewer › Welcome | Naman |
| 4 | Feed viewing: one cut among filler clips, swipe, seconds watched, replays | Viewer › Feed | Naman |
| 5 | Assignment: random, sticky on refresh, never two cuts of one ad | Viewer flow + Compare counts | Naman |
| 6 | Unaided recall: "what do you remember", "what does the product do" | Viewer › Questions | Naman |
| 7 | Personal follow-up from the Audience teammate (live Oasis call) | Viewer › Follow-up | Naman (bridge) · Khyati (teammate) |
| 8 | Oasis room with Audience, Editor, Brand Guard + people | Studio › Room (live room messages) | Khyati (Oasis) · Naman (window) |
| 9 | "Why do you think that?" challenge → viewers' own words | Studio › Room / Evidence | Khyati (teammate behaviour) · Naman (button) |
| 10 | Editor proposes third cut keeping locked elements | Studio › Room + Timeline preview | Khyati |
| 11 | Brand Guard check, names the exact words/shots | Studio › Room | Khyati |
| 12 | Human approval of the cut (ask-first) | Studio › Room approve/reject | Naman + Khyati |
| 13 | Playable third cut from approved shots | Studio › Compare (plays) | Khyati (render) · Naman (player) — **render method: Naman decides, see Risks** |
| 14 | Fair retest: fresh viewers, random third cut vs original, pre-chosen main measure | Studio › Compare | Naman |
| 15 | Counts + uncertainty, results tied to exact cut version | Studio › Compare | Naman |
| 16 | Decision record: predictions, evidence, chosen cut, reason, sign-off | Studio › Decision | Naman |

Full-product items the doc places outside the event entry (recruitment at scale, tester payment, campaign results, memory across campaigns) stay in the README as roadmap. Naman decides if any move in.

## End-to-end flow (who calls what)
1. Creative lead creates a Study in Base44 (cuts, shots, locked elements, question, main measure, recall rule) and both sides post sealed Predictions.
2. Viewer scans QR → Base44 `assignCut` picks a cut (sticky) → Feed records behaviour → Questions saved as ViewerSession.
3. Base44 `oasisBridge.sendViewerAnswer` posts the answer to the study's private follow-up room, mentioning Audience. Base44 polls, shows Audience's follow-up to that viewer, saves the reply.
4. After N viewers, `oasisBridge.postSummary` posts the counts to the creative room. Audience reports Findings; people challenge; Editor posts an EditProposal (JSON, see CONTRACT); Brand Guard flags or passes.
5. Creative lead approves in the Room window → Base44 builds the third cut (render method TBD) → new Cut version, 0 viewers.
6. Retest: `assignCut` now splits fresh viewers between third cut and the original. Compare shows counts + uncertainty per exact cut version.
7. Decision: predictions unsealed, evidence, chosen cut, reason, sign-off.

## Where Base44 and Oasis do real work (for README + submission)
- **Base44:** the whole app (studio + viewer), entities (database), auth, hosting/published link, backend functions (assignment, behaviour capture, scoring with uncertainty, Oasis bridge, cut assembly).
- **Oasis:** the room and three teammates with separate permissions; per-viewer follow-up questions; challenge handling with evidence; the third-cut proposal; brand check; ask-first approval; (if verified) memory of the lesson.

## Target checkpoints (not cutoffs — scope changes are Naman's call)
| ET | Checkpoint |
|---|---|
| 13:15 | Oasis: 3 teammates answer a message sent through the REST API. Footage: both openings cut into shots and uploaded. Base44 app has entities. |
| 14:00 | A phone can run Welcome → Feed → Questions → a real Audience follow-up. |
| 14:30 | First study has real viewers (recruit people at the venue). Audience report + Editor proposal + Brand Guard in the room. |
| 15:00 | Third cut plays, approved, retest running with fresh viewers. Compare + Decision show real counts. |
| 15:15 | Full run recorded (Loom = required demo video and backup). |
| 15:30 | Submission text, README, LinkedIn post ready. Naman submits before 16:00. |

## Risks (estimates, options — Naman decides)
1. **Third cut rendering.** Base44 functions are Deno, 128 MB, 5 min; no video editing built in.
   - A. Browser plays the approved shots in sequence with caption overlay (~30 min). Plays, but not one file.
   - B. ffmpeg on a laptop renders an MP4 from the EditProposal, uploaded back to Base44 (~45 min). Real file; a manual step.
   - C. VEED API render (~60+ min, concat support unconfirmed in docs, $25 credits). Real file + Best use of VEED.
2. **Oasis latency + quota.** No webhooks: Base44 polls. Follow-up wait is unmeasured; viewer sees a visible "thinking" state with timeout message. Free plan ≈ 2 h active work time → start the Pro 14-day trial before testing.
3. **Real footage + real creator.** Needed in the first 30 minutes. Without it, shoot 3 shots on a phone today (still real, built on the day).
4. **Viewers.** Two rounds need fresh people (round 1 and retest). Recruit other teams from ~14:00.
5. **Judging format.** Doc's demo is 5 min with judges scanning a QR. Length and format at 16:15 are unknown (❓ ask organizers).
6. **Unverified Oasis features:** memory recall carrying a lesson; an Oasis tool calling back into Base44. Fallback for both: Base44 reads the room via REST.

## Open decisions (Naman / team)
- [ ] Repo: name, public under Namantyagi2727; gh-created vs Base44 GitHub sync (needs Builder coupon)
- [ ] Whose real ad, and what is the disputed edit
- [ ] Render method (A / B / C)
- [ ] Recall rule (written before reading answers) and the main measure for the retest
- [ ] Who plays the client in the demo
- [ ] VEED: in or out
