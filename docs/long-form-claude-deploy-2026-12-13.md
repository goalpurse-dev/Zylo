# Long Form on Claude: deploy record (2026-12-13)

Branch `lf-claude-deploy`: commit bd13936a9 (every OpenAI text call through `_shared/ai.js` → Claude) plus this note.
Nothing was reverted: every other change these functions pick up since their live deploy is finished, already on main,
and does not touch billing (review below).

## What is live before this deploy (the rollback point)

Branch `live-snapshot` (05bf214c9, 2026-11-05 10:24 UTC) holds the exact deployed code of every function.
No Long Form function below was deployed after that, so `live-snapshot/<function>/` IS the live "October version".
Rollback of one function: from `live-snapshot/<function>/` (it has `supabase/functions/...` and `src/lib/...`), run
`supabase functions deploy <function> --project-ref ilpiwoxubnevmxxikyvx --use-api`.

## Changes since the live version (besides the Claude swap)

| Change | What it does | Finished | Billing |
|---|---|---|---|
| a1c5413f1 (5 Nov) Claude backup | openaiFetch import + calls; replaced by the swap (ai.js) | yes (superseded) | no |
| 11745a070 (27 Sep) "Save all my work" | graphicSpec BULLET_LIST cards + derivation fix, duplicate-graphic gate keyed on beat facts, "text-shaped" fact regex without bare digits, constants moved to src/lib/longFormPipelineConstants.ts (shot-length words/min 150 → 145, same as the live script pipeline) | yes; BULLET_LIST already live in 7 functions incl. the scene drawer | no (prices are SQL) |
| 3ab39cb8d (29 Sep) Fly render / autopilot | only adds `requireUserOrAutopilot` to shared/auth.ts; existing `requireUser` unchanged | yes | no |
| dd9c54eb9 / 18edc4f88 (1–3 Oct) progressive holds, refund rule | in these functions: one comment in longFormReservations.ts; the code is already live (autopilot functions, SQL) | yes | comment only |
| scenes.ts (7 Oct) | update-long-form-scene gets the scenes.ts already live in advance-long-form-autopilot, render-long-form-scene, get-long-form-scenes | yes | no |
| cc32fcbe6, 24e5c648f, 7d956237b, 8d68b4919 | already in the live code of these functions (deployed as drafts before the commit) | yes | no change |

Site check: main (Vercel) calls 54 Long Form functions, all live; main's function code equals live except the swap.

Prices (live quote code + live tool_prices, 2026-12-13): v2 25/min → 60 s 25, 90 s 38, 120 s 50; v3 75/min → 75 / 113 / 150;
v4 110/min → 110 / 165 / 220. Not touched by this deploy (quote-long-form-project and the price SQL are not in it).

Tests (free): Long Form unit tests 806/821 (the 15 failures are old source-text tests whose expected text was already gone
before the swap); replay 325/326 (job-worker toolsNeverStuck, not Long Form).

## Deploy order (callees before callers), one at a time, logs checked after each

1. analyze-long-form-narration-contract, build-stickman-production-bible, build-stickman-beat-plan
2. generate-long-form-ideas, generate-long-form-story-plan, generate-long-form-research
3. advance-long-form-research, advance-long-form-script
4. advance-long-form-visual-world, advance-long-form-visual-plan, repair-long-form-visual-plan-focal-subjects,
   repair-long-form-visual-plan-semantic-bindings
5. compile-long-form-scenes, quote-long-form-generation, repair-long-form-storyboard, escalate-long-form-scene-to-generate,
   charge-long-form-episode-generation, start-long-form-scene-generation
6. advance-long-form-scene-generation, retry-long-form-scene, render-long-form-scene, update-long-form-scene

Not in this deploy: long-form-teaser (live 2026-12-10 from code that differs from main; needs its own check),
long-form-thumbnails (already on Claude since 2026-12-12).
