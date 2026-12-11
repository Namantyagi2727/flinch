# Flinch — the Oasis room

Built to `docs/SPEC-FINAL.md` section 8. One room. Six AI teammates and one human approver.
The research and the recommendation happen here; Base44 collects the signals and draws the
dashboard.

## The six teammates, in hand-off order
| # | Teammate | Job | Prompt |
|---|---|---|---|
| 1 | Signal Analyst | Finds the flinch moments. Numbers only, never a cause. | `prompts/signal-analyst.md` |
| 2 | Scene Reader | Says exactly what was on screen at that second. Describes, never judges. | `prompts/scene-reader.md` |
| 3 | Researcher | Finds research that could explain it, with a link per claim, or says it found none. | `prompts/researcher.md` |
| 4 | Format Strategist | Proposes specific changes inside the brand rules. | `prompts/format-strategist.md` |
| 5 | Brand Guard | Passes or blocks each change and quotes the rule. | `prompts/brand-guard.md` |
| 6 | Scorer | Ranks the formats, recommends one, states testers and uncertainty. | `prompts/scorer.md` |
| — | Approver (person) | Approves or rejects in the room. Nothing is final until they do. | — |

Each one ends its message by mentioning the next, so the chain runs without a person
carrying messages. `skills/flinch-study-rules.md` holds the brief, the four formats, the
assets, the brand rules and the score definition; it is assigned to all six.

If time runs short the spec allows merging Brand Guard into Format Strategist. The room run
and the human approval are never cut.

## Message formats — what Base44 sends and parses
The app parses the **last fenced JSON block** of a teammate message; everything else is shown
as prose. Every app message starts with `[study:<id>]`.

**App → room (starts the chain), mentioning Signal Analyst:**
```json
{"study":"<id>","testers":12,"formats":[{"format":"Problem-first","finishRate":0.83,"engagementPerSecond":[70,74,76,55,72,71]}]}
```

**Signal Analyst →** `{"type":"moments","testers":12,"moments":[{"format":"","second":3,"direction":"down","size":21,"testers":12,"rule":"delta"}]}`

**Scene Reader →** `{"type":"scenes","scenes":[{"format":"","second":3,"shot":2,"shotDescription":"","line":"","position":"","onCut":true}]}`

**Researcher →** `{"type":"research","items":[{"format":"","second":3,"explanation":"","confidence":"low","sources":[{"title":"","url":"","note":""}]}]}`

**Format Strategist →** `{"type":"format_changes","changes":[{"format":"","shotOrder":[],"lines":["","",""],"cta":"","reason":"","basedOn":[{"format":"","second":3}],"evidence":"measured"}]}`

**Brand Guard →** `{"type":"guard","verdicts":[{"format":"","verdict":"pass","rule":"","offending":"","alternative":"","notes":""}]}`

**Scorer →** `{"type":"recommendation","testers":12,"ranking":[{"format":"","score":0,"testers":0,"finishRate":0}],"recommended":"","separable":true,"changes":[],"changesUntested":true,"uncertainty":"","evidence":[]}`

The dashboard's Moment detail reads `scenes` + `research` for a given format and second. The
Recommendation panel reads the Scorer block plus the approver's message.

## Running it
The key lives only in the shell and in Base44 Secrets as `OASIS_API_KEY`. It is never
committed, printed or posted to the board.

```powershell
$env:OASIS_API_KEY = Read-Host "Oasis key"
node oasis/oasis.mjs setup
node oasis/oasis.mjs smoke
```

`setup` creates or adopts the six teammates and the room, and writes `oasis/ids.json` (room
id and teammate UUIDs — not secret, posted to the board for the bridge). `smoke` sends each
teammate a message through the REST API and prints the reply. Then:

```powershell
node oasis/oasis.mjs post engagement.json   # Plan A: start the chain on real data
node oasis/oasis.mjs read 30                # print the room, for Plan B or for checking
```

## Plan A and Plan B
- **Plan A:** the Base44 backend posts the engagement table into the room and reads the
  Scorer's recommendation back to the dashboard.
- **Plan B (decide by 14:45 ET):** paste the table in by hand and paste the recommendation
  back. It must be labelled "transferred by hand" on the dashboard and said out loud in the
  demo. `oasis.mjs post` and `read` cover this from the command line.

## Permissions, set by hand in the Oasis UI
REST has no endpoint for per-tool modes, skills or approvals, so these are set in the UI and
recorded here. **Status: not yet applied — the workspace does not exist yet.** Screenshot
each screen for the submission, then update this table with what was actually set.

| Teammate | Setting | Why |
|---|---|---|
| Signal Analyst, Scene Reader | no tools attached | They report what was measured and what was on screen. Nothing to run. |
| Researcher | web search / fetch: **Auto** | It must actually find sources. Everything else off. |
| Format Strategist, Scorer | no write tools | They propose and rank. They cannot publish. |
| Brand Guard | no write tools | It checks only. |
| All six | `composio_require_approval` on | Nothing runs unasked. Also set via REST at creation. |
| All six | memory recall on | The room keeps the lesson from this study. |
| All six | budget per teammate | A cap on what each can spend. |
| Publishing / sending to testers | **ask-first** | A person approves before anything reaches a tester. |

## Notes on the Oasis REST API
- Base `https://api.joinoasis.com/api/v1`, header `X-API-Key`. `GET /me/organization` gives `org_id`.
- Mentioning a teammate is its agent UUID in the message body's `mentions` array. There is no
  documented text `@` syntax for chat messages.
- `GET /rooms/{id}/messages` takes `limit` and `before` only — **no `after`**. Response is
  `{messages, has_more, oldest_cursor, newest_cursor}`. Polling means re-reading the newest
  page and comparing against the message you sent; `oasis.mjs` does this.
- Skills, per-tool modes and approve/reject are UI or Oasis MCP only, not REST.
- No webhooks are documented, so Base44 polls.

## Ids (filled in after setup)
| Thing | Id |
|---|---|
| Organization | — |
| Room | — |
| Signal Analyst | — |
| Scene Reader | — |
| Researcher | — |
| Format Strategist | — |
| Brand Guard | — |
| Scorer | — |
