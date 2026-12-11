# Flinch study rules

Workspace skill. Assigned to Audience, Editor and Brand Guard. This file is the only source
for what the brand may claim, what may not change, and how recall is counted. If something
is not written here, say it needs human review rather than guessing.

Paste this into Oasis → Skills as "Flinch study rules" and assign it to all three teammates.

> **Status: draft, awaiting Khyati's and Naman's approval.** The product is decided (water
> bottle). Everything below is a proposal written *before* any viewer answers exist, which is
> the point of writing it now — the recall rule must be fixed before anyone reads an answer.
> Change anything here freely before the first study; change nothing after it starts.

## The study
- Brand: **invented for this study — not a real company.** See "Rights" below.
- Product: a reusable water bottle whose lid opens with one hand.
- The question the test must answer: *does opening on the story cost us the viewer
  understanding what the bottle actually does?*
- The disagreement:
  - **Creator:** open on the person who cannot drink because their hands are full. The story
    makes people care, and the bottle means nothing until you feel the problem.
  - **Client:** open on the close-up of the lid flicking open one-handed. Viewers have two
    seconds; they must see what it does.
- Cut A, "Story open" (creator's): `shot_01 → shot_02 → shot_04`
- Cut B, "Product open" (client's): `shot_02 → shot_01 → shot_04`
- The cut the creator would otherwise ship, and so the retest baseline: **Cut A, "Story open"**

## Shots available to the Editor
Filled in from `render/shots.mjs` output once the clips are cut.

| Shot id | What it shows | Seconds | Locked |
|---|---|---|---|
| `shot_01` | The problem, wide: someone with full hands who cannot open a drink | — | yes, performance |
| `shot_02` | The feature, close: one hand flicks the lid open | — | no |
| `shot_03` | The relief: same person drinking, carrying on | — | no |
| `shot_04` | The bottle alone, still, clean background | — | no |
| `shot_05` | Hands full **and** the lid opening, in one frame | — | no |

The Editor may only use shot ids from this table, in any order. It may not invent, trim or
re-time a shot. `shot_05` exists so a third cut can hold the story and the benefit in the
same beat — but nothing says the Editor must use it. The viewers' answers decide.

## Locked elements — these never change
- The music track
- The performance in `shot_01`
- The product fact: the lid opens with one hand
- Total length: no longer than the longer of the two original cuts

Every proposal must list all of these in `keptLocked`.

## Approved claims — what the brand may say
Allowed, word for word or close:
- "Opens with one hand"
- "Open it with your hands full"
- "One hand. That's it."

Not allowed without new approval:
- Absolutes: "never", "always", "best", "guaranteed", "#1", "only bottle that…"
- Anything about insulation, temperature, how long it keeps ice or heat, materials, BPA,
  health, safety, leak-proofing, capacity or price — none of that was filmed or established
- Any comparison to another bottle or named competitor
- Any claim the footage does not show

## Rights
The ad is for an **invented brand**. No real manufacturer's logo, label or wording may be
visible in any shot, and no claim may be made on a real company's behalf. If a label is
visible in the footage, Brand Guard flags the shot and it is reshot or the label is turned
away. This is not a style preference: an ad carrying a real brand's mark and claims we
invented would be passing off our words as theirs.

## The recall rule — written before any answers are read
- **Recall = 1** when the viewer's unaided answer, with no prompting, names a water bottle or
  drink bottle, or names the brand. Describing only a person, a hand or "someone struggling"
  is 0.
- **Main measure = 1** when the viewer's answer to "what does the product do" says, in their
  own words, that it opens or can be used with one hand, or with your hands full. Saying only
  "holds water", "it's a bottle" or naming a benefit we never claimed is 0.
- **Main measure for the retest: the main measure above.** Secondary: completion.

Whoever applies this rule must not know which cut the viewer watched. The rule is applied as
written; nobody rewrites it after seeing answers. "We cannot tell the two cuts apart" is a
valid result and is reported as such, with counts and uncertainty.

## Privacy
Viewers' quotes carry no names. A viewer's answers are never shown or described to another
viewer. The camera stays off unless the viewer turns it on.

## Who may do what
- Audience reports; it cannot edit and cannot propose cuts.
- Editor proposes; it cannot send anything to viewers and cannot approve its own cut.
- Brand Guard checks; it cannot edit or propose.
- A person approves before any cut reaches a viewer.
