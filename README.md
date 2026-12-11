# Flinch

Flinch helps a creative team decide which version of an ad deserves the media budget, by bringing real viewers into the room where the ad is made.

Built at Madison Avenue: The Media and Advertising Hackathon (localhost:nyc + Plug and Play, NYC, 2026-12-11). Track 4: The Creative Department.

- Built on **Base44** (app, database, backend functions, hosting)
- **Oasis** is the core: the room where the Audience, Editor and Brand Guard teammates and the people settle which cut ships

**Live app:** https://flinch-df48fc76.base44.app (studio needs a Base44 sign-in; viewers open a study's link or QR code with no login).

## How one study runs
1. **Brief.** The creative lead enters the question, the main measure and the recall rule (frozen once viewers start), uploads the approved shots, builds the two competing openings from them, and each side seals a private prediction.
2. **Viewers.** A phone scans the QR code, gets one opening at random inside a short feed, and answers two unaided questions. The app records seconds watched, swipe time, replays and completion. A refresh returns the same cut.
3. **Follow-up.** The viewer's answers go to the Audience teammate in a private Oasis room, which writes one neutral follow-up question for that viewer.
4. **Room.** In the Oasis creative room, Audience reports findings with viewers' own words, people challenge them ("Why do you think that?"), the Editor proposes a third cut from the approved shots, and Brand Guard checks it.
5. **Approval.** Nothing reaches viewers until a person approves the proposal. Approval is refused unless Brand Guard passed that exact proposal.
6. **Retest.** Fresh viewers are split at random between the third cut and the original. Answers are scored blind (the scorer never sees which cut a viewer watched). Compare shows counts and 95% intervals per exact cut version, and says so when the cuts can't be separated.
7. **Decision.** Predictions are unsealed next to the evidence, and the team records which cut ships, why, and who signed.

## Where Base44 does the work
- Hosts the whole app: the viewer flow and the studio (`src/`, React, deployed with the Base44 CLI).
- Database: 8 entities in `base44/entities` (Study, Shot, Cut, Prediction, ViewerSession, Finding, EditProposal, Decision), with row-level rules so the studio needs a sign-in and viewer sessions are reachable only through functions.
- Auth for the studio; file storage for the shot uploads and the rendered third cut.
- 15 backend functions in `base44/functions`: random sticky assignment (`assignCut`), behaviour and answers (`recordSession`, `saveFollowupAnswer`), blind scoring (`listAnswers`, `scoreSession`), statistics with intervals (`results`), the Oasis bridge (`oasisSendViewerAnswer`, `oasisGetFollowup`, `oasisPostSummary`, `oasisRoomFeed`, `oasisSay`), the approval gate (`approveProposal`, `buildThirdCut`) and the render queue (`pendingRenders`, `uploadRenderedCut`).

## Where Oasis does the work
- One creative room and one private follow-up room per study, with three teammates that have separate jobs and permissions: **Audience** (reads viewers, reports, cannot edit), **Editor** (proposes cuts, cannot send to viewers), **Brand Guard** (checks only).
- Audience writes each viewer's personal follow-up question, live.
- Audience's findings, the Editor's third-cut proposal and Brand Guard's verdict are posted in the room as structured messages; the studio's Room page is a live window onto that room, and people talk back through it.
- Publishing a cut to viewers is ask-first: a person approves in the room window.

## Run it yourself
```
npm install
npx base44@latest login
npx base44@latest link            # or: link --create --name <name>
npx base44@latest deploy          # entities, functions and the site
npx base44@latest secrets set OASIS_API_KEY=... RENDER_TOKEN=...
npm test                          # backend unit tests
```
The third cut is rendered to an MP4 by `tools/render/worker.mjs` on a laptop with ffmpeg (see `tools/render/README.md`).

See [docs/PLAN.md](docs/PLAN.md) for the build plan and [docs/CONTRACT.md](docs/CONTRACT.md) for data shapes and Oasis message formats.

Team: Naman (@Namantyagi2727), Khyati (@khyatithapliyal).
