# Flinch — the Oasis workspace

The room is the product: every judgment, rule, decision and lesson lives here. Base44 plays
the videos, records what viewers did, and shows the evidence.

## What is in here
| File | What it is |
|---|---|
| `prompts/audience.md` | Audience teammate system prompt — reports viewers, asks one private follow-up, never edits |
| `prompts/editor.md` | Editor teammate system prompt — proposes third cuts, never sends to viewers |
| `prompts/brand-guard.md` | Brand Guard teammate system prompt — checks claims, rights and locked elements |
| `skills/flinch-study-rules.md` | Workspace skill: brand rules, locked elements, shot list, recall rule |
| `oasis.mjs` | `setup` creates the teammates and both rooms, `sync` pushes prompt edits, `smoke` makes all three answer a message sent through the REST API |

Message formats are `docs/CONTRACT.md` v1. The teammates follow them; the Base44 bridge
parses the last fenced JSON block of a teammate message.

## Running it
The key lives only in the shell and in Base44 Secrets as `OASIS_API_KEY`. It is never
committed, printed or posted to the board.

```powershell
$env:OASIS_API_KEY = Read-Host "Oasis key"
node oasis/oasis.mjs setup "Flinch study"
node oasis/oasis.mjs smoke
```

`setup` writes `oasis/ids.json` (room ids and teammate UUIDs — not secret, posted to the
board for Naman to put in `Study.oasisAgents`, `creativeRoomId`, `followupRoomId`).
`smoke` is the 13:15 checkpoint: each of the three teammates answers a message sent through
the REST API, and the reply is printed.

## Rooms
| Room | Who is in it | What happens |
|---|---|---|
| `<study> · creative room` | Creator, client, Audience, Editor, Brand Guard | Findings, challenges, the third-cut proposal, the brand check, human approval |
| `<study> · viewer follow-ups` | Audience only | One private follow-up per viewer. Editor and Brand Guard are not here, so viewer answers never reach the teammate that edits |

Both rooms are private.

## Permissions set by hand in the Oasis UI
Per Naman's decision (board 446): REST has no endpoint for per-tool modes, skills or
approve/reject, so these are set in the UI and recorded here. **Status: not yet applied —
the workspace does not exist yet.** Khyati applies them and screenshots each screen for the
submission; this table is then updated to say what was actually set.

| Teammate | Tools | Mode | Why |
|---|---|---|---|
| Audience | none attached (no edit, no render, no publish) | — | It reads and reports. Evidence stays separate from opinion. |
| Audience | anything that posts outside the follow-up room | Off | It speaks to one viewer at a time and to the creative room, nothing else. |
| Editor | anything that sends to viewers / publishes | Off | The one that edits cannot publish. |
| Editor | cut building / render | Ask first | A person approves before a cut is produced. |
| Brand Guard | everything that writes | Off | It checks only. |
| All three | `composio_require_approval` | on | Set through REST at creation as well, so nothing runs unasked. |
| All three | memory recall | on | The room keeps the lesson for the next ad. |
| All three | budget | `budget_amount_usd` / `budget_period` per teammate | Cap on what each teammate can spend. |

Publishing a cut to viewers is ask-first in every case: Base44 only sends a cut to viewers
after a person approves it in the Room window.

## Skill
`skills/flinch-study-rules.md` goes into Oasis → Skills as **Flinch study rules** and is
assigned to all three teammates. It holds the brand rules, the locked elements, the shot
list and the recall rule. Teammates treat it as the only source for those; anything not
written there needs human review.

## Ids (filled in after setup)
| Thing | Id |
|---|---|
| Organization | — |
| Creative room | — |
| Follow-up room | — |
| Audience | — |
| Editor | — |
| Brand Guard | — |

## Notes on the Oasis REST API (from docs.joinoasis.com/api.md, confirmed against the live API where marked)
- Base `https://api.joinoasis.com/api/v1`, header `X-API-Key`. `GET /me/organization` gives `org_id`.
- Mentioning a teammate is the agent UUID in the message body's `mentions` array; there is
  no documented text `@` syntax for chat messages.
- `GET /rooms/{id}/messages` takes `limit` and `before` only — no `after`. The response is
  `{messages, has_more, oldest_cursor, newest_cursor}`. Polling for a reply means re-reading
  the newest page and comparing against the message you sent. The bridge does this.
- Skills, per-tool modes and approve/reject are UI or Oasis MCP only, not REST.
- No webhooks are documented, so Base44 polls.
