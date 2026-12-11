# Flinch — recruiting viewers at the venue

Two rounds of real viewers, and **round 2 must be people who did not see round 1**. That is
the whole point of the fair comparison: a viewer who has already seen one opening cannot
judge the third cut fresh. Keep the tally below so nobody is used twice.

## What each round needs
| Round | Who | What they see | What we get |
|---|---|---|---|
| 1 | Fresh viewers, split between the two original openings | One opening, once, in the feed | Behaviour, unaided recall, product answer, one private follow-up from the Audience teammate |
| 2 (retest) | **Different** fresh viewers | Either the third cut or the original the creator would otherwise ship, assigned at random | The main measure, with counts and uncertainty |

The app enforces one cut per person per study by `deviceKey`, so a refresh gives the same
cut. It cannot stop the same human using a second phone, which is what the tally is for.

## What to say (30 seconds, no mention of the disagreement)
> "We're testing a video for a hackathon project. Takes about a minute on your phone: watch
> one short clip, swipe when you'd normally swipe, then type what you remember. No sign-up,
> no name, nothing recorded from your camera."

Do **not** say what the ad is for, which brand it is, what the argument is about, or what to
look out for. Telling them what the argument is tells them what to look for, and the answer
stops being unaided recall.

If they ask what it's for, after they finish: "A tool that brings real viewers into the room
where an ad gets made. You just were the audience."

## Where and when
- From ~14:00, other teams at the venue, between builds and during food breaks.
- Ask teams, not individuals — one person usually brings three.
- Target: round 1 ~10+ per opening, round 2 ~10+ per cut. Real numbers go on the Compare
  screen exactly as they are; a small sample is stated out loud, never hidden.

## Tally — keep this current so round 2 is fresh
| # | Round | Who (team or seat, no full names) | Cut seen | Done |
|---|---|---|---|---|
| 1 |  |  |  |  |
| 2 |  |  |  |  |

Mark anyone used in round 1 as off-limits for round 2.

## Consent, in one breath
Before they scan: "It records what you watched and what you type. The camera stays off. No
name attached." If they hesitate at all, thank them and move on — a reluctant viewer is a
bad data point and we do not need one.

## Judges, at demo time
Judges are round 3: they scan the QR, get split across the two openings, and answer before
anything is explained. Their answers go into the room live, next to the completed study.
Their counts are labelled as the live revision with zero prior viewers — never merged into
the completed study's numbers.

## QR code
`node tools/qr.mjs <viewer-app-url> docs/assets/viewer-qr.png` once the Base44 viewer app has
a published URL. Print it large, and have it on a slide as well as on paper.
