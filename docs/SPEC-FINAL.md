# Flinch: final build spec

Date: Friday, December 11, 2026. Submission cutoff: 4:00 PM ET.

**This file replaces the earlier direction. Where it conflicts with anything already built,
this file wins.** `docs/PLAN.md` and `docs/CONTRACT.md` describe the earlier build and are
superseded on every point this file covers.

## 0. What changed from the current build
| Area | Before | Now |
|---|---|---|
| Who makes the ad versions | The creator brings two cuts | Flinch generates the formats itself from the company's input |
| What testers do | Watch, then answer recall questions and a follow-up | Watch only. No questions. |
| What is measured | Swipes and typed answers | Reaction signals from the phone's front camera, second by second, plus watch time |
| What Oasis does | Interviews viewers, proposes a third cut | A multi-agent research room that studies every flinch moment and recommends the winning format |
| What the customer sees | Cuts side by side with recall counts | One chart: engagement per second for every format, with the flinch moments marked, and a recommended format with evidence |
| Customer | A creator and client in dispute | A company or agency (B2B). Testers are a paid panel, not the customer. |

Remove or hide: the recall question screens, the personal follow-up, the private
predictions, the "third cut from viewer answers" flow.

## 1. The product in one paragraph
A company gives Flinch its product, its audience, its brand rules and a few assets. Flinch
generates several short ad formats. Paid testers watch them on their phones. With their
permission, the front camera reads their reactions second by second, on the phone. A team of
AI agents in an Oasis room studies every spike and dip, works out what was on screen at that
moment, looks up research that could explain it, scores every format, and recommends one. A
person approves the recommendation. The company gets a research-backed ad format and the
evidence behind it.

One line for the pitch: "Flinch makes the ad formats, watches real people watch them, and
tells you which one to run and why."

## 2. Event rules this build must satisfy
- [ ] Built on Base44. Every screen a judge sees runs as a Base44 app.
- [ ] Oasis is a core part. The research and the recommendation happen in an Oasis room.
- [ ] Public GitHub repo or published Base44 app link.
- [ ] All work built today.
- [ ] Track 4, The Creative Department. Best Use of Oasis selected.
- [ ] Live-demo video link in the submission.
- [ ] Submitted by 4:00 PM ET.

**Naman owns the architecture.** He decides how the build satisfies the Base44 rule and the
Oasis rule, and which parts run where. Both rules are fixed requirements.

## 3. End-to-end flow
1. The company fills in a brief: product name, one-line benefit, audience, brand rules, call
   to action, and 6 to 9 assets (short clips or still images) plus a logo.
2. The Format Generator produces 4 formats of a 6-second hook.
3. Testers open the tester page on their phones, consent, and watch all 4 formats in random
   order.
4. While they watch, the page computes reaction signals on the phone and sends only numbers.
5. The backend turns signals into an engagement score per second per format, and finds the
   flinch moments.
6. The results go into the Oasis room.
7. The agents study the flinch moments, research them, propose format changes, and score
   every format.
8. A person approves the recommended format in the room.
9. The dashboard shows the chart, the scores, the recommendation and the evidence.

## 4. Component A: Format Generator (the creative engine)
Input: the brief from step 1. Output: 4 formats. Each format is a 6-second hook made of
3 shots of 2 seconds, one on-screen line per shot, and a call to action on the last shot.

| Format | Shot order | Purpose |
|---|---|---|
| Logo-first | Logo, product, use | The baseline most brands default to |
| Problem-first | The viewer's problem as a question, product, result | Opens on the viewer, not the brand |
| Product-in-use | Product being used, benefit, logo | Shows what it does immediately |
| First-person | A person speaking to camera, product, call to action | Looks like a creator post |

How generation works today: an AI model takes the brief and the format library, chooses which
asset goes in which shot, and writes the on-screen lines and the call to action inside the
brand rules. Each format is stored as structured data (shot list, lines, call to action) and
played by a sequence player. **No video is generated.**

Say this honestly in the app and the pitch: the format library is a starting set written by
the team. It is not yet a trained model. Every test adds reaction data, and that data is what
a future model would learn from.

Brand rules are enforced at generation. Any line that breaks a rule is rejected and rewritten
before a tester sees it.

## 5. Component B: Tester page (Base44, phone web)
Screens:
1. **Consent.** Plain words: "Your front camera will be used to detect whether you are
   looking at the screen and how your face moves. This happens on your phone. No video or
   image is stored or sent. Only numbers are sent." A choice to continue or leave.
2. **Tier.** "Phone only" or "Phone and smartwatch". Record the choice. See section 9. Today
   the watch tier is shown as "coming soon".
3. **Camera check.** Confirm a face is visible and the light is good enough.
4. **Feed.** The 4 formats in random order, full screen, one after another. The tester can
   swipe to skip.
5. **Thanks.**

Signals, computed on the phone once per second:

| Signal | Meaning |
|---|---|
| `face_present` | A face is in view |
| `looking_at_screen` | Head and eyes are pointed at the screen |
| `blink` | A blink happened in this second |
| `head_motion` | How much the head moved |
| `expression_change` | How much the face moved compared with the previous second |
| `watched` | The format was still playing (not swiped away) |

Use an in-browser face-landmark library. **Naman owns the choice of library and the proof
that it runs on a real phone.**

Pulse from the camera: possible with an ordinary camera in good light with a still face, and
noisy otherwise. If Naman builds it, average it across testers and label it "experimental" on
screen. If it is not built, the demo says "pulse is next" and shows no pulse number. **Do not
present a pulse reading that was not measured.**

Fallback if camera tracking does not work by 2:15 PM: use `watched` and swipe time only. The
rest of the product stays the same.

## 6. Component C: Engagement score
Keep the formula simple and visible. It is a transparent starting point, not a validated
measure.

Per tester, per second (0 to 100):
- 0 if the format was swiped away or no face is present
- Otherwise: 50 if looking at the screen, plus up to 30 for expression change, plus up to 20
  for a steady head

Per format, per second: the average across testers, with the number of testers shown.

**Flinch moment:** a second where the average moves by 15 points or more from the previous
second, up or down, or where 30% or more of testers look away or swipe.

**Format score:** average engagement across the 6 seconds, multiplied by the share of testers
who watched to the end.

Name on screen and in the pitch: **Neuro-Engagement Score**. Two limits on how it is
described:
- It measures attention and reaction from the camera. Do not say it measures the brain.
- It is a simple starting formula. Do not say it is proven to raise sales.

## 7. Component D: Dashboard (Base44)
| Element | What it shows |
|---|---|
| Engagement chart | One line per format, seconds 0 to 6 on the x axis, engagement on the y axis, a marker on each flinch moment |
| Moment detail | Click a marker: the shot and line on screen at that second, how many testers reacted, and the agents' explanation |
| Format scores | A table: format, score, testers, share who finished |
| Recommendation | The winning format, the changes proposed to it, and who approved |
| Evidence | The research sources the agents cited, as links |
| Labels | Number of testers, "engagement score from camera signals", and "experimental" on anything unproven |

## 8. Component E: The Oasis room (the core)
One room. Six AI teammates and one human approver. The teammates hand work to each other in
the room.

| Teammate | Job | Instruction to give it |
|---|---|---|
| Signal Analyst | Finds the flinch moments | "You receive engagement per second for each format. List every flinch moment: format, second, direction, size, number of testers. Report numbers only. Do not explain causes." |
| Scene Reader | Says what was playing | "For each flinch moment, state exactly what was on screen: the shot, the on-screen line, and where in the format it sits. Describe only. Do not judge." |
| Researcher | Finds research that could explain it | "For each flinch moment, find published research or industry findings that could explain the reaction. Give a link for every claim. If you find nothing, say so. Never invent a source." |
| Format Strategist | Proposes changes | "Using the moments, scenes and research, propose specific changes to each format's shot order, lines and call to action. Stay inside the brand rules." |
| Brand Guard | Checks the rules | "Check every proposed change against the brand rules. Pass or block each one and quote the rule." |
| Scorer | Ranks and recommends | "Rank all formats by format score. Name the recommended format and the changes to make. State the number of testers and what is still uncertain." |
| Approver (person) | Decides | Approves or rejects the recommendation in the room |

If time is short, merge Brand Guard into Format Strategist.

Message order: Signal Analyst, Scene Reader, Researcher, Format Strategist, Brand Guard,
Scorer, then the human approval.

Getting data in and out:
- **Plan A:** the Base44 backend posts the engagement table into the room through the Oasis
  API with a workspace key kept on the server, and reads the Scorer's recommendation back to
  the dashboard.
- **Plan B, if Plan A is not working by 2:45 PM:** paste the table into the room by hand and
  paste the recommendation into the dashboard. Label it "transferred by hand" and say so in
  the demo.

Oasis features to use and show: the room with people and agents together, teammates handing
off, the brand rules as a policy, the human approval, and memory holding the lesson from this
study.

What to show the Oasis judges: one flinch moment traced through the room, from the number, to
the scene, to the research link, to the proposed change, to the approval.

## 9. Tester tiers (business design)
| Tier | What is measured | Pay |
|---|---|---|
| Phone only | Camera signals and watch time | Lower |
| Phone and smartwatch | The above plus heart rate from the watch | Higher |

Facts that limit this today:
- A web page cannot read heart rate from a smartwatch or from the phone's health data.
- Reading it needs an installed phone app that the tester gives health permission to.
- That app is not part of today's build.

Today: show both tiers, record the choice, and mark the watch tier "coming soon". **Do not
show any heart-rate number that was not measured.**

## 10. What is stored
| Record | Fields |
|---|---|
| Brief | Product, benefit, audience, brand rules, call to action, assets |
| Format | Name, shot list, lines, call to action, version |
| Session | Tester id (random, no name), tier, format order |
| Signal | Session, format, second, the six signals |
| Moment | Format, second, direction, size, testers |
| Finding | Moment, scene description, research links, explanation |
| Recommendation | Format, proposed changes, scores, approver, time |

**No video, image or name is stored.**

## 11. Definition of done
- [ ] A brief produces 4 playable formats inside the brand rules.
- [ ] A tester on a real phone consents, watches, and their signals arrive as numbers.
- [ ] At least 10 testers have completed a session.
- [ ] The dashboard shows a line per format with flinch moments marked and tester counts.
- [ ] The Oasis room has run once from Signal Analyst to human approval on real data.
- [ ] The recommendation and its research links appear on the dashboard.
- [ ] Everything unproven carries a label.
- [ ] A demo video is recorded and its link is in the submission.

## 12. Task split
| By | Naman | KT |
|---|---|---|
| 2:00 PM | Face tracking running in a Base44 page on a real phone, or the fallback decision made | Film or collect 6 to 9 assets and a logo. Write the brief and the brand rules. Confirm the Base44 rule with an organizer. |
| 2:20 PM | Format Generator produces 4 formats. Sequence player plays them. | Create the Oasis room and the six teammates with the instructions in section 8 |
| 2:45 PM | Signals stored. Engagement score and flinch moments computed. Oasis bridge working, or Plan B chosen. | Get 10 or more attendees to complete a session |
| 3:10 PM | Dashboard chart, scores and recommendation | Run the room on the real data. Approve the recommendation. |
| 3:25 PM | Fix what broke. Freeze. | Record the demo video. Write the LinkedIn post. |
| 3:45 PM | Check the public link opens for an outsider | Submit: Track 4, Best Use of Oasis, video link, app or repo link. LinkedIn post live with every required tag. |

If behind, cut in this order: camera pulse, `expression_change`, the Oasis API bridge (use
Plan B), the moment-detail click. **Never cut the Oasis room run or the human approval.**

## 13. The pitch, 90 seconds
"Brands can now make endless ads and cannot tell which ones work. Flinch does three things.

First, it makes the formats. You give it your product and your rules, and it generates four
different openings.

Second, it watches real people watch them. Testers opt in, and their phone's camera reads, on
the phone, whether they are looking and how they react, second by second. No video leaves the
phone.

Third, a research team of AI agents in Oasis studies every moment people flinched. One finds
the moment. One says what was on screen. One finds research that could explain it. One
proposes the fix. One checks the brand rules. One scores every format. A person approves the
result.

This chart is real people from this room, today. This is the format they held attention on,
and this is why. It is a small sample and the score is a starting formula. The loop is real,
and every test makes the next ad smarter."

## 14. Things to say honestly if asked
- The sample is small. It shows the loop works, not that sales rise.
- The Neuro-Engagement Score is a simple formula built from attention and facial-response
  signals. It does not read the brain.
- The format library is written by the team. It is not yet a trained model.
- Watch heart rate is designed, not built.
- If anything was transferred by hand, it was labelled.

## 15. About the science (text for the app's About page and the pitch)
**The science behind the Neuro-Engagement Score**

Flinch measures two things that peer-reviewed research has linked to how well video ads work:
where attention goes, and how the face responds.

| Finding | Study |
|---|---|
| Researchers tracked viewers' eyes and facial expressions while they watched online video ads, and recorded when they skipped. Joy and surprise on the face, and how concentrated attention was, were tied to whether people kept watching. | Teixeira, Wedel and Pieters, "Emotion-Induced Engagement in Internet Video Advertisements," Journal of Marketing Research, 2012. [Link](https://research.tilburguniversity.edu/en/publications/emotion-induced-engagement-in-internet-video-ads/) |
| Using ordinary webcams over the internet, researchers collected more than 12,000 facial responses from 1,223 people to 170 ads. Facial responses alone predicted whether people liked an ad, and predicted a change in purchase intent less strongly. | McDuff, El Kaliouby, Cohn and Picard, "Predicting Ad Liking and Purchase Intent," IEEE Transactions on Affective Computing, 2015. [Link](https://www.media.mit.edu/publications/predicting-ad-liking-and-purchase-intent-large-scale-analysis-of-facial-responses-to-ads/) |
| A study comparing six ways of testing TV ads, including eye tracking, biometrics and brain imaging, found that body-and-brain measures explained real market response beyond what surveys captured. Brain imaging added the most. | Venkatraman and colleagues, "Predicting Advertising Success Beyond Traditional Measures," Journal of Marketing Research, 2015. [Link](https://stanford.edu/~knutson/nfc/venkatraman15.pdf) |
| Pulse can be estimated from video of a face using an ordinary camera. | van der Kooij and Naber, "An open-source remote heart rate imaging method," Behavior Research Methods, 2019. [Link](https://link.springer.com/article/10.3758%2Fs13428-019-01256-8) |

What Flinch uses today: attention (is the viewer looking at the screen) and facial response
(how much the face moves), captured on the phone with the viewer's permission. No video
leaves the phone.

What Flinch does not claim: it does not read the brain, and a small test cannot prove an ad
will sell more. The third study above found brain imaging was the strongest predictor, and
Flinch does not use brain imaging.

One line for the pitch: "The signals Flinch reads are the ones consumer-neuroscience labs use
to study ads. We put them in a phone and gave them to a creative team."

> These summaries come from the papers' abstracts and listings. **Read each paper before
> quoting a number on stage.**
