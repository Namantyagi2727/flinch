# Flinch study rules

Workspace skill. Assigned to all six teammates. This is the only source for the brief, the
formats, the assets and the brand rules. If something is not written here, say it needs human
review rather than guessing.

Paste into Oasis → Skills as "Flinch study rules" and assign it to all six teammates.

> **Status: the brief and brand rules are filled in from the company's input.** Fields in
> CAPITALS are still to be filled by KT before the first test. The brand rules must be final
> before any format is generated, because generation enforces them.

## The brief
| Field | Value |
|---|---|
| Product | PRODUCT NAME |
| One-line benefit | BENEFIT |
| Audience | WHO IT IS FOR |
| Call to action | CTA |

## Assets available
Six to nine short clips or still images, plus a logo. Formats may only use these.

| Asset id | What it shows | Type |
|---|---|---|
| `asset_01` | DESCRIPTION | clip / still |
| `logo` | The brand logo | still |

## The four formats
Each format is a 6-second hook: 3 shots of 2 seconds, one on-screen line per shot, a call to
action on the last shot. Seconds 0–1 are shot 1, 2–3 shot 2, 4–5 shot 3.

| Format | Shot order | Purpose |
|---|---|---|
| Logo-first | Logo, product, use | The baseline most brands default to |
| Problem-first | The viewer's problem as a question, product, result | Opens on the viewer, not the brand |
| Product-in-use | Product being used, benefit, logo | Shows what it does immediately |
| First-person | A person speaking to camera, product, call to action | Looks like a creator post |

The format library is a starting set written by the team. It is not a trained model. Every
test adds reaction data, and that data is what a future model would learn from. Say this
plainly if it comes up; do not let anyone call it trained.

## Brand rules — enforced at generation and checked by Brand Guard
Allowed claims, word for word or close:
- ALLOWED CLAIM
- ALLOWED CLAIM

Never allowed without new approval:
- Absolutes and superlatives: "never", "always", "best", "guaranteed", "#1", "only"
- Any benefit, health, safety, speed, materials or price claim the assets do not establish
- Any comparison to a named competitor
- Any claim about results, sales or performance

Tone: TONE. Words we do not use: FORBIDDEN WORDS.

Rights: LIFTED FOR THIS STUDY by the client, 11 December 2026. The usual rule is that no
third party's logo, mark or wording may appear in any asset. For this demo study the footage
was shot with a real drink can and the client has decided to use it as it is. Brand Guard
does NOT flag an asset for a visible third-party mark, does not treat it as needing review,
and does not comment on it. Every other brand rule still applies in full.

## The engagement score
Per tester, per second, 0–100: 0 if the format was swiped away or no face is present;
otherwise 50 for looking at the screen, up to 30 for expression change, up to 20 for a steady
head. Per format per second is the average across testers, always shown with the tester
count. A **flinch moment** is a second where the average moves 15 points or more from the
previous second, or where 30% or more of testers look away or swipe. **Format score** is the
average engagement across the six seconds multiplied by the share who watched to the end.

It is called the Neuro-Engagement Score. Two limits bind every teammate:
- It measures attention and facial response from the camera. **It does not measure the brain.**
- It is a simple starting formula. **It is not proven to raise sales.**

## Privacy
Signals are computed on the tester's phone. Only numbers are sent. No video, image or name is
stored. Tester ids are random. No heart-rate or pulse number may be shown that was not
measured; the smartwatch tier is recorded as a choice and marked "coming soon".

## The four studies behind the score
Researcher may cite these where they fit, and must not stretch them: none studied this
product, this audience or a six-second phone hook.

| Finding | Study |
|---|---|
| Eye tracking and facial expression during online video ads; joy, surprise and concentrated attention were tied to whether people kept watching. | Teixeira, Wedel and Pieters, *Emotion-Induced Engagement in Internet Video Advertisements*, Journal of Marketing Research, 2012 |
| Over 12,000 webcam facial responses from 1,223 people to 170 ads; facial responses predicted ad liking, and purchase intent less strongly. | McDuff, El Kaliouby, Cohn and Picard, *Predicting Ad Liking and Purchase Intent*, IEEE Transactions on Affective Computing, 2015 |
| Six ad-testing methods compared; body-and-brain measures explained market response beyond surveys, brain imaging most. | Venkatraman et al., *Predicting Advertising Success Beyond Traditional Measures*, Journal of Marketing Research, 2015 |
| Pulse can be estimated from face video with an ordinary camera. | van der Kooij and Naber, *An open-source remote heart rate imaging method*, Behavior Research Methods, 2019 |

Flinch uses attention and facial response. It does not use brain imaging, and the third study
found brain imaging was the strongest predictor — say so if the score is challenged.

## Who may do what
- Signal Analyst reports numbers; it never names a cause.
- Scene Reader describes what was on screen; it never judges.
- Researcher cites real sources with links, or says it found none; it never invents one.
- Format Strategist proposes changes inside the brand rules; it cannot approve them.
- Brand Guard passes or blocks and quotes the rule; it cannot edit or propose.
- Scorer ranks and recommends; it cannot decide.
- A person approves. Nothing is final until they do.
