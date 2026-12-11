# The shoot — 10 minutes, one phone

The study needs **two competing openings built from the same pool of shots**, so the Editor
can make a third cut from approved footage. That is the whole mechanism: if the two cuts
share no footage, there is no third cut to make.

Shoot five shots. Cut A and Cut B use the same five in a different order. The Editor gets
the same five and finds an order neither side proposed.

> **Decided: a water bottle, and the feature is that the lid opens with one hand.** The study
> rules are drafted in `oasis/skills/flinch-study-rules.md`. Two things to get right while
> filming: keep every real brand logo and label out of frame (the ad is for an invented
> brand — see Rights in that file), and film `shot_05`.

## Decide these three things first (30 seconds, Khyati's call)
1. **The product.** Anything real that is in the room and has a feature you cannot see at a
   glance. The feature is what makes unaided recall testable.
2. **The creator's opening** — the shot that makes someone care, with the product hidden.
3. **The client's opening** — the shot that shows what the product does, immediately.

That disagreement is the study. Write both positions down before shooting; they become the
sealed predictions.

### Three products that work, if you want to just start
| Product | The hidden feature | Creator's open | Client's open |
|---|---|---|---|
| Water bottle | The lid becomes a cup / it keeps ice overnight | Someone juggling a laptop, bag and bottle, failing to drink | Close-up: lid twists off into a cup |
| Backpack | A pocket that opens without taking the bag off | Someone kneeling on the floor, unpacking everything to find a charger | Close-up: hand swings the bag round and pulls the charger out in one move |
| Headphones case | Opens one-handed / charges the phone | Someone wrestling the case with both hands while holding coffee | Close-up: thumb flicks it open, buds out |

Pick one and the shot list below works unchanged.

## The five shots
Each 3–6 seconds. Hold still, let the action finish, count two seconds after it ends.

| Shot | What it is, with the bottle | Why it exists |
|---|---|---|
| `shot_01` | **The problem, wide.** Someone with both hands full — laptop, bag, charger — who cannot get a drink. Face visible, bottle not on screen. | The creator's opening. Makes a viewer care. |
| `shot_02` | **The feature, close.** Hands filling the frame: one thumb flicks the lid open in a single clean move. | The client's opening. Shows what it does. |
| `shot_03` | **The relief.** The same person drinking, carrying on with what they were doing. | The payoff both cuts need. |
| `shot_04` | **Product at rest.** The bottle alone, still, clean background, label turned away. | The end card. Also the Brand Guard's reference. |
| `shot_05` | **Hands full and the lid opening, in one frame.** Still holding everything, and the bottle opens anyway. | **The third-cut shot.** This is what lets the Editor keep the story and show the benefit in the same beat. Do not skip it. |

## How to hold the phone
- **Vertical.** The feed is a short-video app; a landscape clip ruins it.
- Lock exposure and focus (press and hold on the subject) so brightness does not jump between shots.
- One continuous take per shot, no panning, no zooming.
- Quiet is fine — the music is added later and is a locked element.
- Same place, same light, all five shots. Cuts between them must not look like different days.

## The two openings (built after the shoot)
- **Cut A, "Story open" (the creator's):** `shot_01 → shot_02 → shot_04`
- **Cut B, "Product open" (the client's):** `shot_02 → shot_01 → shot_04`
- **The third cut is for the Editor to find.** `shot_05` exists so a genuinely different answer
  is available. Nobody writes the third cut in advance — the viewers' answers decide it.

## Locked elements to record
Write these into `oasis/skills/flinch-study-rules.md` before the first study:
- the music track, once chosen
- the performance in `shot_01`
- the product fact the ad claims
- total length

## While you are there — three filler clips
Six to eight seconds each, vertical, nothing to do with the product: the room, a window, a
coffee being poured. These replace the stock clips in the feed and are rights-clean because
we shot them.

## Then
Send me the clips (or drop them in a folder and tell me where). One command turns them into
per-shot files for upload:

```powershell
node render/shots.mjs --files assets/shots C:\path\to\shot_01.mp4 C:\path\to\shot_02.mp4
```
