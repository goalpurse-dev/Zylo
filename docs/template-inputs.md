# Template inputs (one definition per template)

Generated from `supabase/functions/_shared/director/templateInputs.js` by `node scripts/director/templateInputsDoc.mjs`. The questions come from each template's own page (read 2026-11-29).
- Maestro asks every question marked **Maestro asks**, with its default so "go" works, and won't offer Generate while a required one is unanswered.
- Questions marked "its page asks" are answered on that page. The page's plan card lists the chat's choices so they can be picked the same.
- `tests/templateInputs.test.mjs` fails when a page's options stop matching.

## Where each template is made

| Template | Made | Lengths | Shape | Price comes from |
|---|---|---|---|---|
| In This Town | in the chat | 1 min, 1.5 min, 2 min | 9:16 | styles.js TOWN_PRICES (the chat) = the server's blocky-worlds:video-<s> |
| Cutaway Explainer | in the chat | 30 s, 1 min | 9:16 | cutaway/quote.js videoCredits (custom 30 / 60) |
| Blocky Stories | on its own page | 15 s, 30 s, 45 s, 1 min | 9:16 | Blocky Stories' own page estimate (blockyEstimates.js estimateStory) |
| AI Fruit Story | on its own page | 15 s, 30 s, 45 s, 1 min | 9:16, 16:9 | ai-fruit-story-v2/pricing/fruitV2Estimates.js estimateStory |
| 2AM Worlds | on its own page | 15 s, 30 s | 9:16 | twoAmApi.js totalCreditsForQuality (6 images) |
| 30 Days | on its own page | 45 s, 1 min | 9:16 | thirtyDaysApi.js estimateTotalCredits |
| Face ASMR | on its own page | 15 s, 30 s, 45 s | 9:16 | faceAsmrApi.js calcCredits |
| Clay Rescue | on its own page | 30 s, 45 s | 9:16 | clayRescueApi.js calcCredits |
| Micro Camera | on its own page | 15 s, 30 s | 9:16 | microCameraAnimalApi.js calcCredits |
| AI Cooking Matic | on its own page | 30 s | 9:16 | cookingMaticApi.js calcVisualCredits + the server's service fee |
| Kit Swap | on its own page | 15 s, 30 s | 9:16 | footballerNationalitySwapApi.js calcCredits |
| Cartoon Drive By | on its own page | 15 s | 9:16 | cartoonDriveByApi.js calcCredits |
| Behind the Scenes | on its own page | 15 s | 9:16 | behindTheScenesApi.js calcCredits |
| Long Form Explainer | on its own page | 8 min, 10 min, 12 min, 15 min | 16:9 | the quote-long-form-project function |

## Questions

| Template | Question | Required | Options / limits | Who asks |
|---|---|---|---|---|
| In This Town | The idea or your own script | yes | text | **Maestro asks** |
| In This Town | Length | yes | 60 (default) / 90 / 120 | **Maestro asks** |
| In This Town | Version | no | Funny / Spooky (default) / Wholesome | **Maestro asks** |
| Cutaway Explainer | What it explains | yes | text, up to 120 characters | **Maestro asks** |
| Cutaway Explainer | Length | yes | 30 / 60 (default) | **Maestro asks** |
| Blocky Stories | The idea | yes | text, 10-1000 characters | **Maestro asks** |
| Blocky Stories | One video or a series | yes | One video (default) / A series | **Maestro asks** |
| Blocky Stories | Episodes in the series (when mode = series) | yes | 3 / 4 / 5 / 6 / 7 / 8 (default) / 9 / 10 | **Maestro asks** |
| Blocky Stories | Length | yes | 15 / 20 / 30 (default) / 45 / 60 | **Maestro asks** |
| Blocky Stories | Characters (1-3; a series 2-5) | yes | text | its page asks |
| Blocky Stories | Quality | no | Standard (default) / Better / Best | its page asks |
| AI Fruit Story | The idea | yes | text, 10-1000 characters | **Maestro asks** |
| AI Fruit Story | One video or a series | yes | One video (default) / A series | **Maestro asks** |
| AI Fruit Story | Episodes in the series (when mode = series) | yes | 3 / 4 / 5 / 6 / 7 / 8 (default) / 9 / 10 | **Maestro asks** |
| AI Fruit Story | Length | yes | 15 / 20 (default) / 30 / 45 / 60 | **Maestro asks** |
| AI Fruit Story | Shape | yes | Tall (default) / Wide | **Maestro asks** |
| AI Fruit Story | Characters (1-3; a series 2-5) | yes | text | its page asks |
| AI Fruit Story | Quality | no | Standard (default) / Better / Best | its page asks |
| 2AM Worlds | The prompt | yes | text, up to 240 characters | **Maestro asks** |
| 2AM Worlds | Style | no | Auto (default) / Anime / Realistic / Dreamcore / Cinematic | **Maestro asks** |
| 2AM Worlds | Quality | no | Standard (default) / Better / Best | its page asks |
| 30 Days | The universe | yes | text, 2-120 characters | **Maestro asks** |
| 30 Days | One video or a series | yes | One video (default) / A 30-day series | **Maestro asks** |
| 30 Days | Days per episode (when mode = series) | yes | 1 (30 episodes) (default) / 2 (15) / 3 (10) / 5 (6) | **Maestro asks** |
| 30 Days | Look | no | text | its page asks |
| 30 Days | Quality | no | Standard (default) / Better / Best | its page asks |
| Face ASMR | Length | yes | 15 / 30 (default) / 45 | **Maestro asks** |
| Face ASMR | Each scene: a description or a photo | yes | text | its page asks |
| Face ASMR | Background | no | text | its page asks |
| Face ASMR | Quality | no | Standard (default) / Better / Best | its page asks |
| Clay Rescue | Length | yes | 30 (default) / 45 | **Maestro asks** |
| Clay Rescue | Who picks the rescues | yes | The AI picks them (default) / I write each one | **Maestro asks** |
| Clay Rescue | Each rescue's problem and fix (20 characters each) (when aiMode = me) | yes | text | its page asks |
| Clay Rescue | Quality | no | Standard (default) / Better / Best | its page asks |
| Micro Camera | One animal | yes | text, up to 40 characters | **Maestro asks** |
| Micro Camera | Length | yes | 15 (default) / 30 | **Maestro asks** |
| Micro Camera | Quality | no | Standard (default) / Better / Best | its page asks |
| AI Cooking Matic | The dish (or let the AI choose) | no | text | **Maestro asks** |
| AI Cooking Matic | Vibe | no | text | its page asks |
| Kit Swap | How many swaps | yes | 3 (default) / 4 / 5 | **Maestro asks** |
| Kit Swap | Each swap: the footballer and the nationality | yes | text | its page asks |
| Kit Swap | Quality | no | Standard (default) / Better / Best | its page asks |
| Cartoon Drive By | The world | yes | text, 8-180 characters | **Maestro asks** |
| Cartoon Drive By | Vehicle | no | Car (default) / Bus / Train / Camper van | **Maestro asks** |
| Cartoon Drive By | Mood | no | text | its page asks |
| Cartoon Drive By | Quality | no | Standard (default) / Better / Best | its page asks |
| Behind the Scenes | The place | yes | text, 8-180 characters | **Maestro asks** |
| Behind the Scenes | What happens on set | no | text | its page asks |
| Behind the Scenes | Camera | no | Tank edge (default) / Gantry / Crane follow | **Maestro asks** |
| Behind the Scenes | Quality | no | Standard (default) / Better / Best | its page asks |
| Long Form Explainer | The topic | yes | text | **Maestro asks** |
| Long Form Explainer | Niche | yes | text | its page asks |
| Long Form Explainer | Voice | yes | text | its page asks |
| Long Form Explainer | Length (minutes) | yes | 8 min / 10 min (default) / 12 min / 15 min | **Maestro asks** |
| Long Form Explainer | How deep it explains | no | Simple / Balanced (default) / Deep | **Maestro asks** |

## Next (after launch)

- The template pages read their options from this definition too. Today they keep their own lists, and the test catches drift.
- Cutaway's sound-effects switch on its page is never sent to the server (cutawayApi.js:118). That's a page bug, separate from this.
