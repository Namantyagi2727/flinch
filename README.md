# Flinch

**Flinch makes the ad formats, watches real people watch them, and tells you which one to run and why.**

Built at Madison Avenue: The Media and Advertising Hackathon (localhost:nyc + Plug and Play, NYC, 2026-12-11). Track 4: The Creative Department.

**Live app:** https://flinch-df48fc76.base44.app (the studio needs a Base44 sign-in; testers open a test's link or QR code with no login).

## What it does
1. **Brief.** A company gives Flinch its product, one-line benefit, audience, brand rules, call to action, and 6 to 9 assets plus a logo.
2. **Format Generator.** Flinch produces four 6-second hook formats (Logo-first, Problem-first, Product-in-use, First-person). Each is 3 shots of 2 seconds with one on-screen line per shot and the call to action on the last. An AI model picks the asset for each shot and writes the lines; a line that breaks a brand rule is rejected and rewritten before anyone sees it. Formats are structured data played by a sequence player. No video is generated.
3. **Testers.** A tester opens the phone page, consents, and watches all four formats in random order. No questions.
4. **Signals.** With permission, the front camera is read on the phone, once per second: face present, looking at the screen, blink, head motion, expression change, still watching. Only those numbers are sent. No video, image or name is stored or leaves the phone.
5. **Score.** The backend turns signals into an engagement score per second per format and finds the flinch moments.
6. **Research room.** The engagement table goes into an Oasis room where six AI teammates work in order: Signal Analyst, Scene Reader, Researcher, Format Strategist, Brand Guard, Scorer.
7. **Approval.** A person approves or rejects the Scorer's recommendation in the room.
8. **Dashboard.** Engagement per second for every format with flinch moments marked, format scores, the approved recommendation, and the research links behind it.

## Who it is for
A company or agency that can now make endless ad variations and cannot tell which ones hold attention. They are the customer. Testers are a paid panel, phone only today; a phone-plus-smartwatch tier that adds heart rate is designed, not built, and testers see it as "coming soon".

## How it makes money
The customer is the company or agency (B2B); testers are a paid panel. Pricing is a hypothesis we have not tested with customers yet: about **$1,500 per study** (four generated formats, a 50-person tester panel, the Oasis research report and recommendation), or **$4,000 a month** for an agency running up to four studies. Tester pay comes out of the study price. The moat is the reaction data: every study adds second-by-second evidence about which openings hold attention, which is what a future format model would learn from.

## The score, and its limits
Per tester, per second (0 to 100): 0 if the ad was swiped away or no face is in view; otherwise 50 if looking at the screen, plus up to 30 for expression change, plus up to 20 for a steady head. Per format per second: the average across testers. **Flinch moment:** the average moves 15 points or more from the previous second, or 30% or more of testers look away or swipe. **Format score:** average engagement over the 6 seconds times the share who watched to the end. On screen it is called the Audience Attention Score (the study spec's name for it is the Neuro-Engagement Score).

- It measures attention and facial response from the camera. It does not read the brain.
- It is a simple starting formula. A small test cannot prove an ad will sell more.
- The format library is a starting set written by the team, not a trained model.
- The output is a recommended format plus proposed changes, approved by a person. After approval, "Apply the approved changes" on the dashboard saves those changes as a new version of that format, which the test can show to fresh testers (live, not yet exercised on an approved recommendation at submission time). Formats are shot lists played in order; rendering the revised format as a video with VEED is built on a branch and not live.
- No pulse or heart rate is measured today, and none is shown.
- Anything moved between Oasis and the app by hand is stored and labelled "transferred by hand".

## Where Base44 does the work
- Hosts every screen: the studio and the tester page (`src/`, React, deployed with the Base44 CLI).
- Database (`base44/entities`): Brief, Format, Session, Signal, Moment, Recommendation, with row-level rules so the studio needs a sign-in and tester sessions and signals are reachable only through functions.
- Auth for the studio (Google or email with a one-time code), file storage for the assets, and the AI model call (InvokeLLM) that writes the formats inside the brand rules.
- Realtime: the dashboard subscribes to Base44 realtime events, so the chart, tester count and flinch moments update as each tester finishes (it falls back to a 5-second refresh and says which one is running).
- Email: when a person approves the recommendation, Base44's SendEmail sends the approver a report with the recommended format, the proposed changes, the scores with tester counts and the cited research links.
- Backend functions (`base44/functions`): `generateFormats` (generator with brand-rule rejection), `testerStart` and `testerSignals` (random order, numbers-only intake), `engagement` (score, flinch moments, format score; formula in `base44/shared/engagement.ts`, tested in `tests/engagement.test.ts`), and the Oasis bridge `roomPostEngagement`, `roomFeed`, `roomSay`, `recommend`.

## Where Oasis does the work
- One room with six teammates and a human approver. The research and the recommendation happen there (`oasis/`: prompts, the brand-rules skill, setup script).
- The Base44 backend posts the engagement table into the room through the Oasis API and hands it to the Signal Analyst; teammates hand off to each other; the studio's Research room page is a live window onto the room.
- The Scorer's recommendation is read back from the room, and a person approves it. The dashboard shows the approver, the proposed changes and the sources the teammates cited.

## Where the face tracking runs
In the tester's browser: MediaPipe Face Landmarker (`src/tester/face.js`), with the model and runtime served from the app itself. Frames never leave the page.

## How it maps to the judging
| Criterion | Where to look |
|---|---|
| Design | A phone-first tester flow (consent, camera check, four formats) and the Audience Lab: an interactive chart with a line per format, tooltips, format toggles and clickable flinch markers that open a moment inspector showing the shot on screen and the teammates' findings; format rankings and a CSV export of the aggregated results. The Research Room shows the six teammates and the human approval as one pipeline |
| Uniqueness | Formats generated from the brief, watched by real people with on-phone face signals, then researched by an AI team: a flinch moment is traced from the number to the scene to a cited source to a proposed change to a human approval |
| Technical execution | Runs live on real phones (the number of completed testers is shown on the dashboard, never estimated); on-device MediaPipe; Base44 entities, row-level rules, functions and AI calls; Oasis REST bridge with sender-matched replies; tests in `tests/` |
| Business execution | B2B customer, per-study and monthly pricing above, paid tester panel |

## Demo
Product video (latest): https://drive.google.com/file/d/1HzacqJ17kTtMim-VJufQzpwvGtPjmPa7/view?usp=sharing · Hackathon demo (recorded on the day): https://drive.google.com/file/d/1dP7GYP9HYcUyzXLFZTAczqo6dXDb-pme/view?usp=sharing. Live app: https://flinch-df48fc76.base44.app · LinkedIn post: https://lnkd.in/p/gKDZhyVm

## The ads
The four formats as finished video, in `assets/`:

- `final-ad-*.mp4` — the **six-second** ads. These are the ones testers actually watched, so every score, flinch moment and ranking on the dashboard comes from these and only these.
- `final-*-music.mp4` — **twelve-second** showcase cuts of the same four formats, four shots each, with a different licensed track per ad from VEED's free stock library. Made for showing people. **No tester has ever seen them**, and no number in the app comes from them.
- `showcase-*.mp4` — the same twelve-second cuts with the footage's own room audio instead of music.

`render/final-ad.mjs` builds the six-second ads and `render/showcase-ad.mjs` the longer cuts, both with ffmpeg from the clips in `assets/raw/` (not committed). The six-second format is deliberately fixed: the score averages exactly six measured seconds and the chart's shot bands are drawn at 0–2s, 2–4s and 4s on, so changing the length would make the sessions already collected incomparable.

## Run it yourself
```
npm install
npx base44@latest login
npx base44@latest link --create --name <name>
npx base44@latest deploy
npx base44@latest secrets set OASIS_API_KEY=...
npm test
```
`npm run build` is **not** a meaningful check on this project: without the Base44 app id injected it emits a bundle with none of the app's own code in it. To verify a build, run `npx base44@latest build --app-id <id>`.

Oasis setup: see `oasis/README.md`. The build spec is [docs/SPEC-FINAL.md](docs/SPEC-FINAL.md); `docs/PLAN.md` and `docs/CONTRACT.md` describe an earlier direction and are superseded.

Team: Naman (@Namantyagi2727), Khyati (@khyatithapliyal).
