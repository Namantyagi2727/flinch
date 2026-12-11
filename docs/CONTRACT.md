> **SUPERSEDED.** This describes an earlier direction. The current build follows [SPEC-FINAL.md](SPEC-FINAL.md).

# Flinch — shared contract

Owner: **Naman**. Announce any change on the OpenCrawl board (#naman-madison) before editing this file.
Draft v1, 2026-12-11 (v1 adds Study.oasisAgents/originalCutId/thirdCutId, ViewerSession.followupSentAt/followupMessageId). Field names are camelCase. All ids are Base44 entity ids (strings).

## Base44 entities
| Entity | Fields |
|---|---|
| Study | `title`, `brand`, `question`, `mainMeasure` (e.g. "explains hands-free benefit unaided"), `secondaryMeasure` ("completion"), `recallRule` (text, written before any answers), `lockedElements` (string[]), `phase` (`setup`\|`round1`\|`review`\|`retest`\|`decided`), `creativeRoomId`, `followupRoomId` (Oasis room ids), `oasisAgents` (`{audience, editor, guard}` Oasis teammate UUIDs), `originalCutId` (cut the creator would otherwise ship), `thirdCutId` (null until approved) |
| Shot | `studyId`, `label`, `videoUrl`, `durationSec`, `transcript`, `locked` (bool) |
| Cut | `studyId`, `name` ("Story open", "Product open", "Third cut"), `version` (int), `shotIds` (string[] in order), `caption`, `videoUrl` (rendered file, if any), `origin` (`creator`\|`client`\|`editor`), `approvedBy`, `approvedAt`, `status` (`draft`\|`flagged`\|`approved`\|`live`) |
| Prediction | `studyId`, `author` ("creator"\|"client"), `favouredCutId`, `claim`, `sealed` (bool), `createdAt` |
| ViewerSession | `studyId`, `round` (1\|2), `cutId`, `cutVersion`, `deviceKey` (random id in localStorage, no name), `secondsWatched`, `completed` (bool), `swipedAtSec`, `replays`, `recallAnswer`, `productAnswer`, `followupQuestion`, `followupAnswer`, `recallScore` (null\|0\|1), `mainMeasureScore` (null\|0\|1), `followupSentAt` (ISO), `followupMessageId` |
| Finding | `studyId`, `claim`, `sessionIds` (string[]), `quotes` (string[]), `momentSec`, `oasisMessageId` |
| EditProposal | `studyId`, `basedOnFindingIds`, `shotIds`, `caption`, `keptLocked` (string[]), `reason`, `guardVerdict` (`pass`\|`flag`\|null), `guardNotes`, `status` (`proposed`\|`approved`\|`rejected`), `resultCutId` |
| Decision | `studyId`, `chosenCutId`, `reason`, `signedBy`, `signedAt` |

## Backend functions (Base44, Deno)
| Function | Input | Output |
|---|---|---|
| `assignCut` | `{studyId, deviceKey}` | `{sessionId, cutId, cutVersion, shotUrls[], videoUrl, caption, round, alreadyAnswered}` — same answer on refresh; never a second cut of the same study |
| `recordSession` | `{sessionId, secondsWatched, completed, swipedAtSec, replays, recallAnswer, productAnswer}` | `{ok}` — rejects empty/duplicate submits with a readable error |
| `oasisSendViewerAnswer` | `{sessionId}` | `{oasisMessageId}` — posts to `followupRoomId`, mentions Audience |
| `oasisGetFollowup` | `{sessionId}` | `{status: "waiting"\|"ready"\|"timeout", question?}` |
| `oasisPostSummary` | `{studyId, round}` | `{oasisMessageId}` — counts per cut posted to `creativeRoomId` |
| `oasisRoomFeed` | `{studyId, after?}` | `{messages:[{id, from, text, createdAt}]}` — for the Room window |
| `oasisSay` | `{studyId, text, mentions[]}` | `{oasisMessageId}` — challenge / approve from the Room window |
| `results` | `{studyId, round}` | per cut version: `{n, completed, recallRate, mainRate, ci95:[lo,hi]}` and the difference with its 95% interval |
| `buildThirdCut` | `{proposalId}` | `{cutId}` — render method per PLAN risk 1 |

### v2 additions (2026-12-11, additive; announced on the board in posts 455/456/463)
| Function | Input | Output |
|---|---|---|
| `saveFollowupAnswer` | `{sessionId, followupAnswer}` | `{ok}` — public (viewer). 400 blank or over 1000 characters or no follow-up question yet; 409 second submit |
| `listAnswers` | `{studyId, round}` | `{recallRule, mainMeasure, total, answers:[{sessionId, recallAnswer, productAnswer, followupQuestion, followupAnswer, recallScore, mainMeasureScore}]}` — signed-in only; the cut is never included, so scoring is blind |
| `scoreSession` | `{sessionId, recallScore, mainMeasureScore}` | `{ok}` — signed-in only; each score is `0`, `1` or `null` |
| `approveProposal` | `{studyId, oasisMessageId, approve, guardMessageId?}` | `{proposalId, status, cutId?}` — signed-in only. Reads the Editor's `edit_proposal` block from the creative room, stores an EditProposal with Brand Guard's verdict, and on approve creates the third cut (`origin: editor`, `status: approved`, next version), sets `Study.thirdCutId` and tells the room. 409 unless Brand Guard's verdict on that proposal is `pass`. `shotIds` may be Shot ids or Shot labels |

Also in v2:
- `assignCut` also returns `videoUrl`, `round`, `alreadyAnswered`.
- `EditProposal.oasisMessageId`: the Editor's room message the proposal was read from.
- Access: Study, Shot, Cut, Prediction, Finding, EditProposal and Decision need a signed-in Base44 user (entity `rls`). ViewerSession is closed to browsers and is read and written only by functions. Viewer pages are public and call functions only.

Oasis key lives only in Base44 Secrets as `OASIS_API_KEY` (read with `secrets.get` inside handlers). Base URL `https://api.joinoasis.com/api/v1`, header `X-API-Key`.

## Oasis messages (teammates must follow these formats)
Every app-sent message starts with a tag the teammate must echo: `[study:<id>]` and, for viewers, `[session:<id>]`.

- **App → Audience (follow-up room):** `[study:S][session:V] cut=<name> v<version> watched=<sec>s completed=<bool> recall="<text>" product="<text>"`
- **Audience → follow-up room:** `[session:V] FOLLOWUP: <one neutral question>` (no leading questions, no brand name)
- **Audience → creative room (finding):** prose, then a fenced JSON block `{"type":"finding","claim":"...","sessionIds":[...],"quotes":[...],"momentSec":0}`
- **Editor → creative room:** prose, then `{"type":"edit_proposal","shotIds":[...],"caption":"...","keptLocked":[...],"reason":"...","basedOnFindings":[...]}` — only shots that exist in the study; locked elements unchanged
- **Brand Guard → creative room:** `{"type":"guard","proposalRef":"<oasis message id>","verdict":"pass"|"flag","notes":"exact words/shots and a compliant alternative"}`

The app parses the last fenced JSON block of a teammate message; anything else is shown as plain text.

## Teammate permissions (Oasis tool modes)
Audience: read/report only, cannot edit. Editor: proposes, cannot send to viewers. Brand Guard: checks only. Publishing a cut to viewers: ask-first (human approval).
