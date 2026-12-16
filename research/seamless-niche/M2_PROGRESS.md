# M2 progress log (the automatic planner)

Read this first in a new session. Then read M2_PLAN.md, BUILD_PLAN.md (spend tally), CREATOR_PLAYBOOK.md and ANIMATION_STUDY.md.

## Where things are

- **Code:** the worktree `C:\Users\Public\Zylo-cutaway`, branch `laptop-transfer`. M2 code is in `scripts/cutaway/proto3d/m2/` (next to the renderer and `kit/`).
- **Render folder:** the renderer runs from a folder that holds `node_modules` (three, puppeteer-core, n8ao, postprocessing) and `assets/` (Poly Haven CC0 textures and HDRI). It is currently in the session scratchpad: `C:\Users\Huhta\AppData\Local\Temp\claude\c--Users-Public-Zylo\9fd93e59-a925-49a7-beab-dadbb576d507\scratchpad\proto`. If it is gone, rebuild it:
  - copy `scripts/cutaway/proto3d/*` into a new folder;
  - run `npm install three@0.169.0 puppeteer-core@23.5.0 n8ao@1.9.4 postprocessing@6.36.3` there;
  - run `node fetchAssets.mjs ./assets`.
- **ffmpeg:** `C:\Users\Huhta\AppData\Local\Microsoft\WinGet\Packages\Gyan.FFmpeg_Microsoft.Winget.Source_8wekyb3d8bbwe\ffmpeg-9.0.2-full_build\bin\ffmpeg.exe`.
- **The approved videos (the references for "identical"):**
  - the landfill silent render: `research/seamless-niche/work/m1full_v2/full_end_silent.mp4`, with times in `work/m1full_v2/times.json`;
  - the French drain silent render: `work/m2drain/drain_end_silent.mp4`, with times in `work/m2drain/times.json`.

## Rules (from the owner's M2 kickoff, 2026-10-21)

- Branch: laptop-transfer only. Never main, never production, never deploy cutaway-api. Pushing laptop-transfer to its Vercel preview is fine.
- Budget: $10 total for M2 paid calls, tracked in BUILD_PLAN.md. Ask only if one action would cost more than $1, or the total would pass $10.
- Models: Sonnet 5.5 by default. Opus 5.5 only where Sonnet measurably fails the checks; log why.
- Small decisions: make them, log them here, keep going.
- Gates: Gate 1 (Step A frames side by side) is shown, then work continues. Gate 2 (water well + golden set) is the main review.

## The formats (Step A)

**Layout** (`m2/layouts/<key>.json`): everything a topic's video is built from, minus the words.
- `world`: the patches to the R1 home world:
  - the cut: `{x0, x1, z0, depth}`, which opens on the face;
  - the house position and its porch;
  - the road;
  - the trees;
  - the zones the stones and roots keep clear of.
- `parts`: kit parts in build order (the order matters: the world's random generator is shared, so the same order gives the same stones, bags and leaves). Each part is `{id, kind, params, focus?}`.
- `cues`: what moves when. A cue drives one channel of one part:
  - from anchor `a` to anchor `b` (or for a duration `d`; with neither, it is a step);
  - with an amplitude `amp` and an easing `e`: lin, out, in2, inOut, back, bump or step.
  - A channel's value is its base plus the sum of its cues.
  - Anchors are `{w, n, o}` (the n-th word w of the script, plus o seconds), `{s, w, o}` (word w in the sentence whose role is s), `{abs}` (seconds), or `{mark}` (speechEnd, signPop, lengthEnd, lengthNoEnd).
- `camera`: keys `{at, pos, tgt, only?}`. The golden layouts keep their hand-tuned keys; new layouts get keys from the camera director (Step B).
- `audio`: sound effects on anchors, chimes, number cards, the rain bed.
- `facts`, `post`, `parts list`: for the result page.

**Timeline** (`timeline.json`, made by `m2/compile.mjs` from a layout and the voice's word times):
- every cue resolved to seconds (channel ramps);
- camera keys in seconds;
- the end card times (the sign pops 0.4 s after the measured end of the voice, and holds 1.75 s after its 0.45 s pop);
- the audio and caption spec.

**Why parts read their own cue times:** each part keeps the exact formula of the approved hand-built code, so re-rendering a golden layout can match the approved frames, and the format is proven complete. New topics use the same parts with planner-made cues.

## Done

- 2026-10-21: read the context; designed the formats (above).
- 2026-10-21, **Step A done (Gate 1 passed).** The landfill and the French drain are saved as layouts and re-render the approved videos:
  - code (all in `scripts/cutaway/proto3d/m2/`):
    - `curves.js`: the easings, channels and anchors;
    - `compile.mjs`: layout + words -> timeline;
    - `format.js`: the layout check;
    - `parts.js`: 41 part kinds, each with its channel list;
    - `materials.js`: the named materials;
    - `runtime.js`: builds the parts in order and plays the timeline;
    - `makePage.mjs`: one page builder for any layout (the world changes come from `layout.world`);
    - `stills.mjs`: lossless stills at given times;
    - `layouts/makeGolden.mjs`: writes `layouts/landfill.json` and `layouts/french_drain.json`.
  - Each golden cue names its word by finding it at the approved time, so a layout stores words, not seconds.
  - **Result:** frames every 0.5 s, the M2 page against a re-render of the approved page (both lossless PNG):
    - landfill (79 frames): 37 are pixel-identical; the rest are 68-96 dB PSNR;
    - French drain (81 frames): 46 are pixel-identical; the rest are 62-78 dB PSNR.
    - Above 50 dB the difference cannot be seen. The leftovers are last-digit rounding in cue offsets.
  - The approved page against its own mp4 is 33-36 dB: that is the jpeg and h264 encoding, not the scene.
  - The Gate 1 sheets are `work/m2gate1/gate1_landfill.jpg` and `gate1_drain.jpg`: each pair is the approved video frame, then the M2 re-render. The PSNR logs are next to them.
  - tests: `tests/cutawayM2.test.mjs` (11 tests): the easings, channels, anchors, end card marks, compiler, format check, kind list, and the golden layouts compiling to the approved cue times.

- 2026-10-21, **Step B done** (commit dea36af2):
  - `m2/focus.js`: a focus box for every part kind.
  - `m2/director.js`: the camera director.
    - It turns shots (focus parts or a region box, a view, a width) into keys.
    - A move starts 0.4 s before its sentence or word and settles 0.45 s after it.
    - A shot holds with a slow 3% push-in.
    - It drops shots that come less than 1.2 s after the previous move.
    - The end: a pull back until the sign pops, then a push toward the sign.
    - It projects boxes to the screen, which the checks use. This was checked against real renders: the parts land inside their predicted boxes.
  - `m2/verbs.js`: the kit verbs with the account's timing (show, hide, grow, fill, lift, lower, storm, clear...). A beat list says "this verb on this word of this sentence role".
  - `compile.mjs`:
    - it expands beats, adds the sign pop, and runs the director when the layout has no hand-made keys;
    - a new anchor, `{s: role}`, is that sentence's start.
  - `m2/audio.mjs`: the generic sound and captions. It rebuilt both golden mixes and caption files **byte-identical** to the approved ones.
  - `m2/make.mjs`: one command from a layout and a voice to the finished video and its web copy, with `PROGRESS` lines for the UI.
    - It remade the French drain from its saved layout in 4.6 min, 3.4 min of it rendering on the laptop GPU.
    - The result is 42.7 dB from the approved final, which is encoding noise.
  - `m2/layouts/*.template.json` (made by `makeTemplates.mjs`): the landfill and the French drain as beat templates.
    - Each has sentence roles, verbs on words, director shots, and sound on words.
    - This is what a saved topic re-uses, and what the planner writes for a new topic.
    - Rendered on the approved voices next to the hand-built videos:
      - the drain is close, including the crack and holes close-ups;
      - the landfill frames are a little wider than the hand-built ones.
  - `m2/sheet.mjs`: comparison and contact sheets.
  - Tests: 16 M2 tests, 74 Cutaway tests in all, all passing.

- 2026-10-22, **Steps C-E built** (commit ab9ae236 and after):
  - **Step C, the planner** (`m2/planner.mjs`, `llm.mjs`, `plan.js`, `catalog.js`, `solver.js`), on Sonnet 5.5:
    1. The script, in the account's formula, with sentence roles, surprises and cards. Code checks it, with one repair round.
    2. The fact-check, in two calls.
       - Research with web search, which must search every claim; it retries once and refuses to go on with no searches.
       - Then a JSON verdict per claim (keep, reword or drop) with sources, made only from the research notes.
       - It is two calls because a single call with JSON output once skipped searching and marked its own facts "unverified".
    3. The scene plan: a whole layout written from the kit catalog, with the approved French drain layout as the worked example.
       - The layout comes back as JSON text: a full JSON schema compiles to a grammar the API refuses as too large.
    4. The layout solver (free). It checks:
       - settings, boxes and points;
       - the house against the cut;
       - library sounds, the sign, the dig and the name beat;
       - panels sticking out of the ground;
       - words missing from their sentences (a dry compile on draft word times);
       - the director's frames.
    5. One repair round with the solver's problems.
    - A saved layout skips steps 3-5; only its beats' words are re-anchored if they don't fit the new script.
    - Every paid step is cached in the run folder (`steps/`), so a re-run never pays twice.
    - Calls are streamed, and retried on a dropped connection. Every call is logged to `work/m2spend.jsonl`.
  - **The voice** (`m2/voice.mjs`): one ElevenLabs take with Eric's settings, re-timed by silence. Capped at $0.20, never paid twice.
  - **Step D, the checks** (`m2/checks.mjs`):
    - timeline checks: the end card 0.4 s after the voice, a calm end, nothing new for more than 2.5 s, the camera cadence, the named part at 15% width or more;
    - preview frames: one still per sentence, checked by Sonnet vision. Failing beats get one repair round, then are checked again. If any still fail, the video stops before the full render;
    - measured checks: the scene-change score (a cut shows as a spike), mean HSV saturation, a 1 fps contact sheet.
    - Calibrated on the approved videos: saturation 0.428 (drain) and 0.422 (landfill); scene-change at most 7 of 100; 2.1-2.7 fast moves per 10 s.
  - **The end-to-end runner** (`m2/run.mjs`): plan → voice → checks → preview → render → sound → video → measured checks.
  - **Step E, the localhost runner** (`m2/localServer.mjs`), plus the template wired to it.
    - The page's dev server proxies `/m2api` to it.
    - Run the template with `VITE_CUTAWAY_LOCAL=1` and start `node scripts/cutaway/proto3d/m2/localServer.mjs`.
    - It runs the kit check first (the free rules, then Haiku), reuses saved layouts, saves each new layout after its video, and writes the post text.
    - The template shows the real steps, the facts with their sources, the preview frames during the render, and a "couldn't be made, you weren't charged" panel.
- 2026-10-22, **the water well, first new layout**:
  - Run 1 stopped before the render, as designed. After the repair, 2 beats still failed the preview check:
    - the narrow shaft did not read in the wide hook shot;
    - the myth-bust showed nothing.
  - Fixes:
    - a kit `dark` option for a shaft's inside (off by default, so the golden videos are unchanged);
    - prompt guidance: frame a small cut on the hook; a myth-bust shows the wrong idea, then takes it away;
    - a solver rule for panels that stick up out of the ground (the clay seal grew upward in run 1).
  - Run 2 is going.

- 2026-10-22, **the water well: first video from a new layout, no hand work** (`work/m2run_water_well/water_well_end.mp4`, made in about 9 minutes).
  - This run cost $0.46: the plan $0.30, the voice $0.05, the vision check and repair the rest.
  - Contact sheet review: it reads, but it is below the French drain:
    - there are long close shots of plain soil;
    - saturation measured 0.52;
    - the end card was cut off.
  - Fixes:
    - the end camera frames the sign;
    - the narrowest field is 4 m;
    - the grading is corrected from the preview's measured saturation (1.38 → about 0.98 here; the golden videos keep 1.38).
- 2026-10-22, **vision check calibrated on the approved videos** (`work/m2calib`, $0.06): they fail it too.
  - The French drain fails 3 of 13 frames (hook, stakes, fabric); the landfill fails 2 of 12.
  - The golden French drain remake failed the same two beats as the approved one (hook, fabric).
  - So the gate is: after the one repair round, at most 2 failing beats, and never the hero beat.
- 2026-10-22, **golden French drain remade automatically** (`work/m2golden/french_drain`; the planner's worked example was the landfill, not the drain itself).
  - Saturation 0.403, scene-change 5.7; it passed the gate.
  - Side by side with the hand-built video (`work/m2golden/compare_french_drain.jpg`) it is close but distinguishable:
    - one odd wide shot as the gravel pours;
    - the book shot is late;
    - the end card was cut off (fixed since).
- 2026-10-22, **Step E checked in the template** (`work/m2stepE`, localhost:5180 with `VITE_CUTAWAY_LOCAL=1`):
  - Recent Creations lists the M2 videos made on this computer;
  - a finished run opens and plays the real 1080x1920 video, with the fact-check sources;
  - a topic the kit can't build ("how a smartphone works") is refused before anything is paid.

- 2026-10-22, **the Anthropic API balance ran out** (HTTP 400 "credit balance is too low") during the second proof chain.
  - Stopped: the septic tank at 60 s (its plan and voice are paid and cached; the vision check and render are left), the French drain on its saved layout at 60 s, and the last water well and golden drain re-renders.
  - Spend: $5.55 measured, plus up to $1.15 for dropped calls.
- 2026-10-22, **owner request: a vending machine video** (`work/vending/final/vending_machine_end.mp4`, 41.8 s; added to the breakdown artifact, version 19).
  - The script was written and fact-checked in-session, by my own web searches; no Anthropic API calls.
  - New kit parts: `vendingMachine` (cut open on its right side) and `miniMachines`.
  - The layout was hand-planned in the M2 format (`layouts/makeVending.mjs`) and rendered on one Eric take ($0.058).
  - Checks: saturation 0.426, scene-change 5.4, all clean.

- 2026-10-22, **Step F done, Gate 2 page published** (https://claude.ai/artifact/N2BJfeJ9wr4YvyUek4isuo).
  - New world settings: a street or a park instead of the yard; the house, the worker, the far trees and the road are now optional. The planner picks a setting per topic. The vending machine was re-rendered on a street.
  - Re-runs after the top-up: the French drain on its saved layout at 60 s (0.404), the water well (0.425), the golden French drain (0.41). All passed.
  - **A storm drain generated from the template's Generate button** (localhost:5180, local mode), with no hand work:
    - the planner chose the street setting by itself;
    - it took about 10 minutes and cost $0.84;
    - it passed the gate, and the result view shows the post text, the fact-checks and 66 credits.
  - Costs measured (one pass): saved layout $0.64 (30 s) and $0.63 (60 s); new layout $0.73 (30 s) and about $1.10 (60 s).
  - Spend: $7.08 measured, plus up to $1.15 for dropped calls.
  - Definition of done: all items met. Waiting for the owner's Gate 2 verdict.

## Next

- Owner: the Gate 2 verdict (accept the difference, or what to tune).
- Earlier item: top up the Anthropic balance (done), then finish: the septic tank at 60 s, the French drain saved layout at 60 s, the water well and golden drain re-renders, one generation started from the template's Generate button, and Gate 2.
- Finish the water well. Then Step F: the French drain on its saved layout (a new script), the golden remakes (the planner plans both topics from scratch on the approved scripts and voices), the cost measurements (saved and new layout at 30 and 60 s), and Gate 2.

## Gate 2 tuning round (2026-10-22 to 23)

The owner's verdict on Gate 2: not accepted yet; tune before M3 (camera, scene variety, cost). Another $8 was approved for this round. Everything here is on laptop-transfer; nothing is deployed.

### The creator's newer videos

The study of creator2/ is in ANIMATION_STUDY.md section 6 and CREATOR_PLAYBOOK.md section 3b:
- every video opens close on its own hook object;
- each video has 1-3 worlds;
- non-home topics get their own world;
- the framing is tight.

### Camera director

The limits were measured on the two hand-built paths (`m2/shotStudy.mjs`, `m2/framing.js`):
- their story keys are at most 33% open lawn or sky (40% on the last pull-back);
- never under 3.8% on the main subject;
- no turn between keys over 19.3 degrees.

The rules are therefore at most 40% empty, at least 3% on the subject, and turns of 20 degrees or less.

- **Every shot is measured by a ray grid** against the ground, the cut face, the house, the setting and the parts.
  - A shot that fails is re-aimed toward the subject, then widened to hold it, then replaced by the home view.
  - The main subject is the cut together with the hero part (or a part marked `main`).
  - Thin side-story props count by their real shape; the end sign is left out.
- **The shot vocabulary** (wide 0.9, mid 0.7, close 0.42, detail 0.2 of the home distance) comes from the same study. Every view stays within 20 degrees of home.
- **Side-story props** (flag, book, newspaper) are moved beside the cut, inside the home frame, when they stand out on the lawn. This applies to new layouts and to saved ones when they load. The worker is off unless asked for.
- **Per-sentence camera checks** are in `timelineChecks`, and they pass on both approved videos.
- **The golden French drain**, re-planned, has no camera problem left (it was at most 36% empty). Its Gate 2 lawn shots were 59-71% empty.

### Scene variety

- **New settings** in `kit/backdrops.js`, each built once: garage and driveway; a room in section (with the storey above); a car wash bay. A far row of buildings sits behind them, and the indoor floors cover the turf band. The street covers the shop front.
- **The opening:** the hook's first shot is the first frame (no house shot first). The planner is told how the previous video opened (`m2/layouts/openings.jsonl`), and a repeat is refused once and sent back for a repair.
- **Non-home topics:** 15 candidates with their surprise facts and kit readiness are in NON_HOME_CATALOG.md. The top 5 are built:
  - the vending machine (done before);
  - car wash, traffic light, fire hydrant and ATM (`m2/cityParts.js`, with a generic car).
  They are in the premade list; the vending machine has a saved layout.

### Cost

- A saved layout keeps its checked facts (no fact-check), re-anchors only its missing words ($0.002 instead of $0.15), and gets no preview repair when only the hook is flagged.
- **Measured: $0.31** for a 30 s French drain on its saved layout, including one $0.17 repair (fix3 was flagged as well as the hook). The target was about $0.40.

### Bugs found and fixed on the way

- A script line with two sentences shifted every later role by one. Each role is now one sentence (an inner break becomes a semicolon).
- A layout with no house reported a house standing on the cut.
- Panels standing on the surface (a canopy) were refused.
- Anchors still missing after the repair failed the plan; those actions now start with their sentence.

### The final videos

| Video | Setting | Opens on | Cost | Camera checks | Preview check |
|---|---|---|---|---|---|
| French drain (golden, re-planned) | yard | the trench region, close | $0.42 | pass | hook, myth fact flagged (gate passed) |
| Landfill (golden, re-planned) | yard | the yard and the pit (its first shot frames the bags, which drop in later) | $1.23 (two plans) | 43% and 45% empty on two home shots | passed |
| Car wash (new) | car wash bay | the car, close | $1.00 (two passes) | the end is not calm (return flow still on); the subject is small on the last shot | problem beat flagged (gate passed) |
| Traffic light (new) | street | the traffic light, mid | $0.58 (two passes) | the subject (the road loop) is about 1% of the frame in 8 sentences | fact, myth fact flagged |
| Sump pump (new) | yard | the dig, close | $0.95 (two passes) | the subject is small in 2 sentences; one 24-degree turn | fact, finish flagged |

The costs per video include the first passes that stopped before the render (the bugs above). A new 30 s layout that passes in one go costs about $0.66 for the plan and $0.34 for the voice and preview check (about $1.00), against $0.73 at Gate 2: the preview repairs cost more now ($0.10-0.25 each).

### Still open

- **The hook object is often not there yet in the first frame.** The car hasn't driven in, and the cut isn't dug, so the car wash opens on the bay wall and the sump pump on the house. The fix: the opening check should require the hook part to be visible at 0.3 s (a "show at the first word").
- **The street's home view frames the shop front, not a small cut.** The traffic light's loop is then tiny. The home view should frame the cut and the hero when the cut is small.
- **The room setting exists, but the sump pump planner chose the yard.**

### Spend

- The round: $4.49 measured, no dropped calls, of the $8.
- All of M2: $11.57 measured plus up to $1.15 for dropped calls, so at most $12.72 of $18.

## M2 finished (2026-10-23): Gate 2 passed

The owner passed Gate 2 ("production quality"). This round finished M2. Up to $3 was approved to verify it; $1.74 was spent.

- **Openings.** The part the hook's first shot frames gets its first action moved to the start of the video (`fixOpening`, `planner.mjs`):
  - at 0.3 s it is already there (a car parked, a light standing) or under way (a dig mostly open, framed at mid distance);
  - the opening shot keeps its own aim; it only has to avoid open lawn and sky.
- **Small subjects.** When the named part would be under 15% of the frame width in the home view, or the subject under 3% of the frame, the home view frames the cut and the named part instead of the whole setting (`homeView`, `heroBox`). The traffic light's loop went from 26% to 69% of the width.
- **Settings.** Each topic is steered to its setting:
  - a premade topic's own (`topics.js` setting), also when a custom topic names it;
  - the room for indoor and basement topics (`INDOOR`).
- **Bug fixed:** a layout with no house and no porch broke the page build.
- **Verified with paid runs:**
  - traffic light re-made: $0.70, passed, every camera check clean. It opens on the light, and the home view frames the loop.
  - car wash re-made: $1.05. The preview gate rightly stopped it: the planner had turned it into a driveway-washing story with no setting, which is what the setting steer above now prevents.
  - The first car wash plan, re-rendered for free with the new code, opens with the car already in the bay.
  - First frames: `work/tune/m2finish/first_frames.jpg`.

## M3 and M4 plans

- **M3_PLAN.md:** render on our Fly.io render server. It has no GPU, and Fly no longer offers GPUs.
  - Measured free on this laptop: software rendering takes 3.2-4.1 s a frame at 1080p, against 0.27 s on the laptop GPU.
  - Recommended: a separate Fly app, with each video split over 10-20 performance-16x machines. That is about 9-15 minutes and $0.96-1.74 of render per video.
- **LAUNCH_CHECKLIST.md:** the M4 checklist (deploy, credits and refunds, caps, layout approval, alerts, keys).
- **Spend:** M2 is at $13.31 measured plus up to $1.15 for dropped calls, of $18.

## Decisions

- 2026-10-22: the scene plan's reply is JSON text inside a tiny schema. The full layout schema was refused as "compiled grammar too large".
- 2026-10-22: one preview repair round, as in the plan. A beat that still fails stops the video before the render, and the user is not charged.
- 2026-10-22: a new layout made on localhost is saved with `approved: false` and re-used for the same topic. The rule that only owner-approved layouts are re-used for users applies when it goes live.

- 2026-10-21: camera cadence.
  - The rule says "about one fast move per 10 s".
  - The approved French drain moves about every 3-4 s (10 large moves in 37 s), and so does the landfill.
  - The director follows the approved videos: no two moves less than 1.2 s apart.
  - Step D's check flags more than about one move per 3 s, not one per 10 s. Otherwise both approved videos would fail it.
- 2026-10-21: the bands.
  - Big parts (the pit, the trench) cross the caption band in the approved videos.
  - The director keeps only the hero shot (the "This is a…" sentence) clear of the card and caption bands.
  - Other shots keep the width asked for and sit low in the frame.
- 2026-10-21: the caption font (Lilita One) is read from `work/m2drain/fonts`, where the approved videos took it. It should move into the render worker's assets in M3.

- 2026-10-21: the M2 code lives in `scripts/cutaway/proto3d/m2/`, so the browser page can import the kit and the layout runtime from one server root.
- 2026-10-21: the end-card version is what is compared for the landfill. Its old no-end-card length was voiceEnd + 1.5; the M2 rule is speechEnd + 1.5, as on the French drain, so the no-end-card landfill ends 0.38 s earlier than the old one.
- 2026-10-21: the `back` easing is exactly 0 before its start (the kit pop), not 2e-16.
- 2026-10-21: the golden layouts use `anchorMatch: "exact"` (words with their punctuation, as the hand-built regexes did). New layouts match words without punctuation.
- 2026-10-21: "identical" is checked by PSNR of frames every 0.5 s against the approved silent renders. A re-render of the approved page itself is measured first as the baseline (GPU noise).

## Open problems

- The laptop's connection drops on long calls (ECONNRESET), and once it slept overnight in the middle of one. Calls are now streamed and retried, but a call cut off mid-reply may still be billed. Those calls are counted at a worst-case estimate.

## Spend

- M2 so far: $13.31 measured plus up to $1.15 for dropped calls, at most $14.46 of $18 ($10 approved on 2026-10-21, $8 for the tuning round, and $3 to verify the M2 finish, of which $1.74 was used). The tally is in BUILD_PLAN.md, rebuilt from the call log by `m2/tally.mjs`.
