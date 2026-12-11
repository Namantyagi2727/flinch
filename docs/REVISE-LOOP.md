# Closing the loop: applying what a person approved

## What was missing

Flinch stopped one step short of its own claim. The chain ran:

brief -> four formats -> testers watch, the camera reads reactions -> engagement table ->
six Oasis teammates study it -> Scorer recommends a format and changes to it -> a person approves

and then it stopped. The approved changes were stored on the `Recommendation` record as words and
nothing ever acted on them. The formats stayed exactly as the generator first wrote them, so a
second tester saw the same ad the first tester had just reacted to. "Optimise after the viewer's
response" was true of the research and false of the creative.

## What this adds

`reviseFormat` takes the newest **approved** recommendation for a brief, applies its
`proposedChanges` to the format it recommended, and writes the result as a **new version** of that
format. The sequence player picks the newest version up, so the next tester watches the revised
ad.

The revision is held to the same standard as the first draft. `base44/shared/brandrules.ts` holds
the mechanical checks - banned words, the word limit, exclamation marks, line length - lifted out
of `generateFormats` so both paths call one copy and cannot drift apart. On top of that the
revision runs the same model pass that reads every line against every brand rule and quotes the
rule it blocks on. A change the room proposed that would break a brand rule is rejected and
rewritten, up to three attempts; if it still cannot be written inside the rules, **nothing is
saved and the format is left as it was**. Every rejected line is kept on the new version's
`rejectedLines`, the same field the first generation uses, so the studio's "N lines rejected"
badge tells the truth about revisions too.

Guards, deliberately:

- Only an **approved** recommendation is acted on. A rejected one is not a mandate; an unapproved
  one has never been seen by a person. Without one the function returns 409 and explains why.
- An approved recommendation that proposed **no** changes returns 409 rather than inventing some.
- The model is told to change only what the approved changes ask for and to keep every other line
  word for word, so an approval of "soften the question in shot 1" does not quietly rewrite the
  whole hook.
- A change that cannot be made without breaking a brand rule is **not** made; the function reports
  what it did about each change in `appliedChanges`, including the ones it refused.

## What this does NOT add

**No video is rendered, before or after.** A format is a shot list - three of the real clips, two
seconds each, with a line drawn over them, played by `SequencePlayer`. A revision is a new shot
list. Nothing in this path produces an MP4, and the README's "No video is generated" line stays
true and should stay in place.

The honest claim after this merges is: Flinch regenerates the **creative** - the lines and the
asset choices - from what the camera measured and a person approved. It does not re-render footage.

## Wiring (two lines, for whoever owns the app)

In `src/studio/Room.jsx`:

```js
import ReviseFormat from "./ReviseFormat.jsx";
```

and below the recommendation panel, inside the same container:

```jsx
<ReviseFormat brief={brief} onRevised={() => load()} />
```

`onRevised` is optional; pass whatever that screen already uses to refetch. The card disables
itself and says so until a person has approved a recommendation, so it is safe to leave on screen
for the whole run.

Deploy as usual; `reviseFormat` needs no new secret. It uses the same `InvokeLLM` integration and
the same entities that are already live.

## One wording change the merge makes necessary

`README.md` currently says, correctly for today:

> Flinch does not re-render or regenerate the ad automatically after a test.

Once this is merged that sentence is wrong in one direction and right in another, so it should
become:

> After a test, Flinch regenerates the ad's lines and asset choices from the approved
> recommendation and saves them as a new version of that format. It does not re-render footage: a
> format is a shot list, not a video file.

Do not change it before the function is deployed. The line as it stands is accurate about what is
running, and an accurate line is worth more than an impressive one.

## Checks run

- `npm test` - 61 pass, 0 fail, including 8 new tests on the shared brand-rule checks.
- `npx vite build` - clean.
- `esbuild` parse of `reviseFormat/entry.ts`, `brandrules.ts` and `ReviseFormat.jsx` - clean.
- Not run: the function against the live app. It has not been deployed, so the loop has not been
  exercised end to end on a real approved recommendation. That is the one check left, and it needs
  a deploy.
