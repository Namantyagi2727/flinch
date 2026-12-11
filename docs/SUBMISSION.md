# Submission text

Draft, for Khyati and Naman to approve. Numbers in CAPITALS are filled in from the real run
before submitting — **do not submit a placeholder number.**

## Checklist (spec section 2 and 11)
- [ ] Track 4, The Creative Department selected
- [ ] Best Use of Oasis selected
- [ ] Public GitHub repo or published Base44 app link
- [ ] Live-demo video link included
- [ ] Submitted before 16:00 ET
- [ ] LinkedIn post live before 16:00 ET, tagging every page required for Best Content
- [ ] Backup recording saved
- [ ] Everything unproven labelled on screen

## One-line summary
Flinch makes the ad formats, watches real people watch them, and tells you which one to run
and why.

## Short description (for the submission form)
Brands can make endless ads and cannot tell which ones work. Flinch takes a company's
product, audience, brand rules and a handful of assets, and generates four six-second ad
formats. Paid testers watch all four on their phones. With their permission the front camera
reads, on the device, whether they are looking and how their face moves, second by second —
only numbers are sent, no video or image ever leaves the phone. Flinch turns those signals
into engagement per second and finds the moments people flinched.

Those moments go into an Oasis room with six AI teammates, each with different standing. One
finds the moments in the numbers and may not name a cause. One says exactly what was on
screen and may not judge it. One finds published research that could explain it and must give
a link for every claim. One proposes specific format changes inside the brand rules. One
checks every change and quotes the rule it blocks on. One ranks the formats and recommends
one, with the tester count and what is still uncertain. A person approves it; nothing is final
until they do.

The company gets a recommended format and the whole trace behind it: a number, a scene, a
source, a change, a brand check and a signature.

Built on Base44, with Oasis as the core. Tested on TESTERS people at the venue today.

## Why Oasis (for Best Use of Oasis)
The room is the product. Remove it and what is left is a chart. The six teammates have
deliberately different powers — the one that reads the signals cannot explain them, the one
that explains cannot propose, the one that proposes cannot approve its own work, the one that
checks cannot edit — and they hand off to each other in the room without a person carrying
messages. That separation is why a recommendation can be clicked open and followed back to
the second of footage that caused it, and why a brand rule blocking a line is visible rather
than asserted.

## Where Base44 and Oasis do real work (for the submission form and the video)
**Base44**
- Hosts every screen a judge sees: the studio (brief, formats, research room window, dashboard) and the tester phone page.
- Stores the data: Brief, Format, Session, Signal, Moment, Recommendation, with rules so the studio needs a sign-in and tester data is reachable only through backend functions.
- Runs the backend functions: the format generator (AI model call plus brand-rule rejection), numbers-only signal intake, the engagement score and flinch moments, and the bridge to Oasis.
- Handles studio sign-in and stores the uploaded assets.

**Oasis**
- One room, six AI teammates and a human approver: Signal Analyst, Scene Reader, Researcher, Format Strategist, Brand Guard, Scorer.
- The Base44 backend posts the engagement table into the room through the Oasis API; the teammates hand off to each other there; the Scorer's recommendation is read back to the dashboard.
- A person approves the recommendation, and the approval is posted back into the room.
- If any step was moved by hand instead of through the API, the app stores and shows it as "transferred by hand".

## Customer and revenue
Customer: a company or agency deciding which ad format to run. Testers are a paid panel (phone only; phone plus smartwatch is designed, not built).
Revenue model (decided by Naman; a pricing hypothesis, not yet tested with customers): about **$1,500 per study** (four generated formats, a 50-person tester panel, the Oasis research report and recommendation), or **$4,000 a month** for an agency running up to four studies. Tester pay comes out of the study price.

## Numbers to fill in before submitting
| Placeholder | Where it comes from |
|---|---|
| `TESTERS` | The real completed-session count on the dashboard |
| `https://drive.google.com/file/d/1dP7GYP9HYcUyzXLFZTAczqo6dXDb-pme/view?usp=sharing` | The recorded demo video |
| `REPO OR APP LINK` | https://github.com/Namantyagi2727/flinch or https://flinch-df48fc76.base44.app |
| `TAGS` | The pages listed under Prizes on the event page |

The LinkedIn post draft is in [LINKEDIN.md](LINKEDIN.md).
