# The brief and the brand rules

What a company gives Flinch. The Format Generator reads this, and the brand rules are
enforced at generation and checked by Brand Guard in the room. **It must be final before any
format is generated.**

> **Draft for Khyati to approve or change.** Filled in for the water bottle, since those
> clips already exist. Swap the product freely — only the shape of this page matters.

## The brief
| Field | Value |
|---|---|
| Product name | INVENTED BRAND NAME — a reusable water bottle |
| One-line benefit | Opens with one hand, so you can drink without putting anything down |
| Audience | People who commute, carry a bag and a laptop, and drink on the move |
| Call to action | "See it" |

The brand is invented. No real manufacturer's logo, label or wording may appear in any asset,
and no claim is made on a real company's behalf.

## Assets — 6 to 9, plus a logo
Short clips or stills. The Format Generator picks which asset goes in which shot; it cannot
invent one. Give it enough variety to build four different openings.

| Asset id | What it shows | Type | Serves which format |
|---|---|---|---|
| `asset_01` | Hands full — laptop, bag, charger — unable to get a drink | clip | Problem-first, opening |
| `asset_02` | One thumb flicks the lid open, close on the hands | clip | Product-in-use, opening |
| `asset_03` | Drinking while still holding everything | clip | the result shot in any format |
| `asset_04` | The bottle alone, still, clean background | still or clip | Logo-first, middle |
| `asset_05` | Hands full **and** the lid opening in one frame | clip | Product-in-use |
| `asset_06` | A person talking to camera, holding the bottle | clip | First-person, opening |
| `asset_07` | The bottle going into a bag, or on a desk beside a laptop | clip | context, any format |
| `logo` | The invented brand's logo on a plain background | still | Logo-first, opening |

Vertical, 2 seconds or longer each, same place and light. A still works wherever a clip is
hard to get — the player holds it for its two seconds.

For the logo: a word set in a plain typeface on a plain background is enough. It must not
resemble a real brand's mark.

## Brand rules
One rule per line, exactly as pasted into Studio → Brief and into
`oasis/skills/flinch-study-rules.md`. Every banned word or phrase is in double quotes so the
generator can reject a line mechanically as well as through the model, and so Brand Guard can
quote the rule it blocked on.

```
Only these claims are allowed: "Opens with one hand", "Open it with your hands full", "One hand. That's it."
Never say "best", "#1", "guaranteed", "never", "always" or "only".
Never say "revolutionary", "game-changing", "hydration journey" or "never leaks".
Never claim anything about insulation, temperature, ice, heat, materials, BPA, health, safety, leaks, capacity or price.
Never name or compare to another brand.
Never claim results, sales or performance.
Every on-screen line is six words or fewer.
No exclamation marks and no slang.
The call to action is "See it".
No third party's logo, mark or wording may appear in any asset.
```

Nothing but the one-handed open is established by the assets. Every other claim would be
written rather than shown, and Brand Guard will block it — which is the point. A judge asking
"how do you stop it making things up?" gets a real answer with a real block to look at.

Six words is not arbitrary: the line has to be read inside a two-second shot on a phone.
