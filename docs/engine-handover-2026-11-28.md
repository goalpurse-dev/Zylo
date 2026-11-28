# Engine handover, 2026-11-28 (UI chat to the engine chat)

The owner sent engine work to the UI chat by accident. Everything below is local only: **nothing is deployed or pushed.** The live worker is still v29 (`owner-threejs-32469f2d`).

## Where

- **Engine:** `C:\Users\Public\Zylo-threejs`, branch `owner-threejs`. 7 commits on top of `32469f2d3`:
  - `52bb679ce` built rooms get set dressing
  - `870548bc0` how things act in a place + the seat fix
  - `3eb598202` learned behaviour holds for any story, with rule votes
  - `89ad5d972` a room's door piece is its way in; no story notes in paths
  - `ea854f311` outdoor sky moods + the "looks like its name" check
  - `4e91ac3b3` script shapes from the owner's 3 best videos
  - `7f48d8a6d` the worker image ships the learned and tested files
- **The /reference skill:** `C:\Users\Public\Zylo`, branch `laptop-transfer`, `.claude/skills/reference/scripts/run.mjs`. Commits `844c038da`, `990b97116`, `05689139d`, `ae65ee9ef`.

## Engine files changed

- `scripts/threejsEngine/port/behave.mjs` (new)
- `scripts/threejsEngine/port/placeMap.mjs`
- `scripts/threejsEngine/port/storyBuild.mjs`
- `scripts/threejsEngine/order/placeKit.mjs`
- `scripts/threejsEngine/page/places.js`
- `scripts/threejsEngine/tools/scriptShapes.mjs` (new)
- `scripts/blockyWorlds/studioWorker/buildContext.mjs`
- `reference/blocky-worlds/threejs/learned/script_shapes.json` (new, tracked)

## Added

1. **The place rules:** `behave.mjs`, which appends HOW THINGS ACT HERE to every place map. All 108 maps build with no errors. It covers:
   - each piece's uses, in the planner's own move words and marks
   - travel times from the things table (door to centre, across the place, cars, pavement)
   - background routines, states and times of day
   - CAN'T HERE: there is no swim move, so people stand at the edge
   - what /reference learned for that place
   - `checkBehave` keeps only our moves and real marks
   - `generalize` keeps only what holds for any story: plain roles, paths that move, no plot or event rules, no creature moves for people
2. **The seat fix:** `placeMap.mjs` marked every seat on a sofa, bed or bench (`<piece>:1-3`) as "blocked, inside a piece", so nobody could sit. Seats are now allowed inside their own piece.
3. **Room dressing:** `placeKit.mjs`. Built rooms get two framed pictures, a two-tone panelled lower wall with a rail, and a rug. A bare room's medium shot failed as 41% empty wall; it now passes. `spec.dress=false` turns it off.
4. **Outdoor sky moods:**
   - `placeKit.mjs` `MOODS`: clear, storm, red_sky, dusk_haze, golden, overcast, fog, eerie_green, snow. A mood sets the sky top and horizon, sun tint and strength, clouds, haze, fog and ground. An outdoor ground is never near-white unless the mood is snow.
   - `page/places.js` draws it. The scene fog is now set or cleared on every place; before, a fog stage's fog leaked into the next stage's sky.
   - The recipe schema has `mood`.
5. **"Looks like its name" check:** `storyBuild.mjs` `lookCheck`, free, on each built place's wide still:
   - the name's mood must equal the place's mood
   - the sky colour must be within 28 dE
   - heavy clouds must show
   - the ground must be within 40 dE
   - Tested on 4 stages plus one deliberately wrong one: storm, red sky, dusk and fog pass and read correctly by eye, and the wrong one is caught.
6. **Learned behaviour** in `learned/behave.json`:
   - 13 places, 32 lines shown to the planner, mostly paths (who walks where) and routines (who sits, reaches or pushes where), plus a few rules that only the stages built from a video keep.
   - A rule for a shared place counts only when 3 reference videos agree. 19 rules are waiting as single votes.
   - The raw first pass had copied plots (for example "Mom eats the giant burger on the sofa"), so it was cleaned. The raw copy is in `learned/behave.before_clean.json` (untracked; delete it when done).
7. **New pacing numbers** (`learned/rules.json`, 3 or more videos agree):
   - a cut about every 1.8 s
   - 2.93 words a second
   - first shot about 2.27 s
8. **Learned things, places and moments** from 10 references ($1.18): the owner's 3 best videos (7712875729075162407, 7711472675046034721, 7709868474952191265) plus 7 others. All are in the owner-only library (`library/*.json`, `learned/*.json`):
   - **Things:** the floating percentage tag, a briefcase, a giant cheeseburger, a billboard, a limousine, an artificial sun, a hooded figure, a lawn mower, a tall masked figure, a hunter, flying papers, taxis, stretched long legs, a basketball.
   - **Places:** `white_mansion_grounds`.
   - **Moments:** 15 staging recipes, for example a crowd lined up outside, looking up at towers, the hero pulls a lever, diving for cover.
9. **Script shapes:** `learned/script_shapes.json` from the owner's 3 best videos. It holds the shape only, never their words: each sentence's start, length and beat kind, the shot sizes and moves under it, and the pace (about 8 words per sentence, 2.7–2.9 words a second, cuts every 1.9–2.2 s). Nothing reads it yet.
10. **The matching fix** (in the /reference skill):
    - **People:** a thing counts as a cast person only when its last word is a person word or clothing (a "white delivery van" is a van). A person with a body change (long-necked, giant) is "close", not "have".
    - **Things table:** a kind matches only on the item's plain last word ("gold key" is not "gold", "yellow bus" is not "yellow").
    - **Places:** "have" needs the place's last word ("tropical island" is not the under-sea set).
    - **Places in the build:** pieces come from the kit, parts, library or the same video, or are logged as a miss; big pieces go to the back; blown-out rooms are dimmed on try 2; stages carry behaviour.
11. **The worker image** (`buildContext.mjs`): it now ships `staging_tested.json`, `place_cams_tested.json` and `learned/{things,staging,show_patterns,behave,rules,script_shapes}.json`. Every reader falls back to nothing when a file is missing, so **the live worker has never had these files: no tested cameras and no learned items.** Shipping them changes live behaviour, so test it before deploying.

## Removed

- **The 4 outdoor stages** from the first /reference pass (`teal_family_house`, `stormy_sky`, `dusk_grass_field`, `red_sky`), from `library/places.json`, `v2places/` and `learned/behave.json`. They passed the code checks but by eye were all the same white park, and the teal house had a dark slab over the hero. They were made before the sky moods existed.

## Half-done

- **The free bus test** compares tonight's live run b35e8287 with today's engine. It was stopped before it finished.
  - **Live baseline** (from its review pack): 39 shots; 28/39 passed the first-try gate; re-plan fixed 3; 10 wide fallbacks; 5 rows simplified to a safe shot.
  - **To re-run:** the pack is unpacked in the UI chat's scratchpad `bus_live/threejs-review`, and a copy sits in `reference/blocky-worlds/threejs/orders/bus_b35e_test` (git-ignored, partial). Run `renderV2.mjs --dir <that folder>` (no `--yes`, so no AI calls). The folder must be inside the engine folder: a run outside it errors 0/39, because place payload paths are relative to the repo.
  - It doesn't test the planner-side changes (behaviour text, seat fix, pacing), since the planner is a paid call.
- **The deploy** was not done. The owner's Fly login had expired (`fly auth login` needed).
  - **Runs** at the time: nothing running. b35e8287 is done but still shows `render.review.active=true` (looks stale; check it). 64409ce7 is a paused review: leave it.
  - **Build:** `buildContext.mjs --ref <commit> --kit C:/Users/Public/Zylo/reference/blocky-worlds/roblox-story-kit/unzipped/roblox-story-kit`, then `fly deploy --image-label owner-threejs-<sha8> --remote-only`.
  - **Rollback:** `fly deploy -a zyvo-blocky-studio --image registry.fly.io/zyvo-blocky-studio:owner-threejs-32469f2d --yes`
- **The owner's still-matching study** was not started. The idea: for 15 reference stills, write our engine's request for each, render, and compare until about 85% the same, then learn the camera and staging. If it's done, keep it internal and learn only generic camera and framing, never their designs.
- **Not wired yet:**
  - `script_shapes.json` is read by nothing (the writer is the production writer).
  - The planner sees the behaviour text, but no story has been planned with it yet (a paid call).
