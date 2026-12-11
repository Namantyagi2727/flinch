# Flinch

**Flinch makes the ad formats, watches real people watch them, and tells you which one to run
and why.**

Built at Madison Avenue: The Media and Advertising Hackathon (localhost:nyc + Plug and Play,
NYC, 2026-12-11). Track 4: The Creative Department.

- Built on **Base44** (app, database, backend functions, hosting)
- **Oasis** is the core: a six-teammate research room studies every moment people flinched and
  recommends a format. A person approves it.

**Live app:** https://flinch-df48fc76.base44.app — the studio needs a Base44 sign-in; testers
open a brief's link or QR code with no login.

## How one test runs
1. **Brief.** A company enters its product, the one-line benefit, the audience, the call to
   action and its brand rules, and uploads 6–9 labelled assets plus a logo.
2. **Four formats.** Flinch generates four 6-second hooks from those assets — Logo-first,
   Problem-first, Product-in-use, First-person. Each is 3 shots of 2 seconds with one
   on-screen line per shot and a call to action on the last. A line that breaks a brand rule
   is rejected and rewritten before any tester sees it. No video is generated: a format is
   structured data played by a sequence player.
3. **Testers.** A phone opens the tester link, consents, passes a camera check, and watches
   all four formats in random order. **There are no questions.** They can swipe to skip.
4. **Signals, on the phone.** Once a second the page computes face present, looking at screen,
   blink, head motion, expression change and whether the format was still playing. **Only
   numbers are sent. No video or image leaves the phone or is stored.**
5. **Score.** Per tester per second, 0–100: 0 if swiped away or no face; otherwise 50 for
   looking at the screen, up to 30 for expression change, up to 20 for a steady head. A
   **flinch moment** is a second where the average moves 15+ points, or where 30%+ of testers
   look away or swipe. A **format score** is average engagement over the six seconds times the
   share who finished.
6. **The room.** The engagement table goes into one Oasis room with six teammates. Signal
   Analyst lists the flinch moments. Scene Reader says what was on screen. Researcher finds
   published research that could explain it, with a link per claim. Format Strategist proposes
   specific changes. Brand Guard passes or blocks each one and quotes the rule. Scorer ranks
   the formats and recommends one with its tester count and its uncertainty.
7. **A person approves.** Nothing is final until they do.
8. **Dashboard.** Engagement per second per format with the flinch moments marked, the scores,
   the recommendation, and the research links behind it.

## Where Base44 does the work
- Hosts the whole app: the tester page and the studio, deployed with the Base44 CLI.
- Database: Brief, Format, Session, Signal, Moment, Recommendation.
- Auth for the studio; file storage for the brief's assets and logo.
- Backend functions: format generation with brand-rule rejection, tester session start,
  signal capture, the engagement and flinch-moment computation, the Oasis bridge, and the
  recommendation read-back.

## Where Oasis does the work
One room, six teammates with different standing, and a human approver. The separation is the
product, not decoration:

| Teammate | Does | Cannot |
|---|---|---|
| Signal Analyst | Lists flinch moments from the numbers | Name a cause |
| Scene Reader | Says what was on screen at that second | Judge it |
| Researcher | Cites research with a link per claim | Invent a source |
| Format Strategist | Proposes specific changes | Leave the brand rules |
| Brand Guard | Passes or blocks, quoting the rule | Edit or propose |
| Scorer | Ranks and recommends | Decide |

Each ends by mentioning the next, so the chain runs without a person carrying messages, and
the recommendation arrives with its whole trace: a number, a scene, a source, a change, a
check, and a signature.

Prompts are in [`oasis/prompts/`](oasis/prompts), the shared rules in
[`oasis/skills/flinch-study-rules.md`](oasis/skills/flinch-study-rules.md), and the room
message formats in [`oasis/README.md`](oasis/README.md).

## What we do not claim
- **The sample is small.** It shows the loop works, not that sales rise.
- **The Neuro-Engagement Score** is a simple, published formula over camera attention and
  facial response. **It does not read the brain**, and it is not proven to raise sales.
- **The format library is written by us.** It is not a trained model. Every test adds reaction
  data, and that data is what a future model would learn from.
- **Watch heart rate is designed, not built.** The tier is recorded and marked "coming soon";
  no heart-rate number is shown, because none is measured.
- Anything transferred by hand is labelled as such on screen.

The research behind the signals is in [`docs/SPEC-FINAL.md`](docs/SPEC-FINAL.md) section 15.

## Run it yourself
```
npm install
npx base44@latest login
npx base44@latest link            # or: link --create --name <name>
npx base44@latest deploy          # entities, functions and the site
npx base44@latest secrets set OASIS_API_KEY=...
npx base44@latest secrets set VEED_API_KEY=...   # First-person format, generated with VEED
npm test                          # backend unit tests
```

Set up the Oasis room (needs `OASIS_API_KEY` in `.env` at the repo root, or in the shell):
```
node oasis/oasis.mjs setup        # six teammates and the room
node oasis/oasis.mjs smoke        # each one answers a message sent over REST
```

[`docs/SPEC-FINAL.md`](docs/SPEC-FINAL.md) is the build spec and the source of truth.
`docs/PLAN.md` and `docs/CONTRACT.md` describe an earlier direction and are superseded.

Team: Naman (@Namantyagi2727), Khyati (@khyatithapliyal).
