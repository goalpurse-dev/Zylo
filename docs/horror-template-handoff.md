# Horror Stories template handoff

## START HERE: state on 2026-12-03 (Scary Stories, look 2)

**Live vs local.** Live (main `e88879822`, Fly app `zyvo-scary-stories`, `SCARY_STORIES_ACCESS=all`) is the OLD version: 45 s episodes, 11 credits. Everything below is local on `laptop-transfer` (commits `6e2644b15` → `d1a57fc56`), not pushed, not deployed. The owner approved UNDER v3 and the wardrobe story on 2026-12-03.

**Where things are** (all in `scripts/horror-template/` unless noted)
- Characters: `characters.js` (heroes with 8 expressions, side characters, one villain per story `VILLAINS`). Sheet: `char-sheet.mjs`.
- Overlays: `overlays.js` (AFTER DARK tag + STORY #nnn, flag clock, captions, phone screens, cards, end card, safe zone, `COUNTRIES`, `MOODS`). Page: `story-page.js`. Look 2 is switched on per story by `look: 2`. Old stories render as before.
- Villain actions: `actions.js` (24 + `bust` / `person` with `who` HERO / cast label / VILLAIN / VILLAIN2).
- Places and the area map: `set-menu.js` (`PLACE_AREAS`, `LINKS`). The check is `writer/whereabouts.mjs`.
- Writer: `writer/write.mjs` + `writer/validate.mjs`. Laptop call: `node scripts/horror-template/writer/try.mjs <story> <ep> <eps> [out.json]` (paid). `REWRITE=<json>` fixes an existing script instead of writing a new one.
- Render on the laptop: `node scripts/horror-template/render-story.mjs <id>@<ep>` or `<path>.json`. `GUIDES=1` draws the safe zone on the frames.
- Demo story: `stories/under-v2.mjs`. Approved videos: `artifacts/horror-template/stories/under-v2-part-1.mp4` and `writer-voicemail-v3.mp4` (script `artifacts/horror-template/writer-voicemail-v3.json`). Safe-zone stills: `artifacts/horror-template/safe-zone/`.
- Tests: `node --test` inside `scripts/horror-template` (30 tests); `tests/director.test.mjs`, `tests/scaryApi.test.mjs`.

**Engine rules (owner decisions)**
- **Villain location:** every beat has `where: { you, him, him2? }`. He changes area only by a `move` to a connected area (footsteps / stairs / door / shadow / empty / seen), and the move is shown or heard. Footstep, stair and door sounds are added automatically. The check rejects:
  - teleports, and moves between areas that don't connect
  - him drawn where he isn't, or a shot of a room you aren't in
  - a flash-forward hook that never happens in the episode
  - a second villain or "somewhere else all along" twist without an early setup and a clear reveal

  The writer then rewrites. Hand-written stories go through the same check in `render-story.mjs`.
- **TikTok safe zone:** on 1080×1920, nothing important in the top 200 / bottom 450 / left 80 / right 160 px. On the 720×1280 canvas that is x 54–612, y 134–980 (`SAFE` in `overlays.js`). Cards are 75%, phones 77%, captions small at y 952 (made 20% smaller again on 2026-12-03, `CAP_SCALE` 0.8; UNDER re-rendered with it, awaiting the owner's look), face close-ups at most size 1.05 with the chin above y 850.
- **Export:** exactly 1080×1920, square pixels, 9:16, yuv420p, TV-range BT.709, no bars (`engine.mjs`).
- **Narration:** "you" (the viewer is the victim), never "I".
- **Episodes:** 70–80 s (170–200 words). Under 130 words goes back to the writer.
- **Country:** chosen in the picker ("4. Where it happens"), default US. It drives the flag, the 12/24 h clock, the 911/999/112/000 dial, signs and words. List: `SCARY_COUNTRIES` in `supabase/functions/_shared/director/scaryScenarios.js`.
- **Price:** 15 credits per episode (`SCARY_EPISODE_PRICE` in `_shared/director/styles.js`). Measured writer cost: $0.10–0.16 cold, about $0.055 warm.
- **Series name:** AFTER DARK. Our own villain designs; nothing copied from the references.

**Done 2026-12-03 evening (local, waiting for the owner's review):**
- Captions 20% smaller (`CAP_SCALE` in overlays.js).
- All 9 premade stories in look 2: episode 1 of each, scripts in `artifacts/horror-template/look2/<id>-1.json` (7 writer calls, $1.23), videos in `artifacts/horror-template/stories/<id>-1.mp4` (UNDER = `under-v2-part-1.mp4`, Voicemail = `writer-voicemail-v3.mp4`). On the site: `public/styles/scary-stories/<id>.mp4` + `clips/<id>.mp4|webp` via `publish-example.mjs <video> <id>`. The template shows one episode per story.
- Engine guards (look 2): a head never goes under the clock (camera tilts, same zoom; `HEAD_TOP` 256 in story-page.js); sets with a screen/note have `keepTop`, text sets `maxZoom`; a reflection placed too low is raised into the glass; the checker puts faceAtGlass/knockWindow on the set's window spot.
- Home: UNDER is the middle clip of the 3D Studio card; Scary Stories' own section (FeaturedTemplate, like In This Town); Live Now card + What's New entries (toprow.jsx). scary-api answers a logged-out visitor's `access` (yes only while SCARY_STORIES_ACCESS=all), so the template, menu and section show for guests (needs the scary-api deploy).

**Remaining plan (in order)**
1. Go live with the above (step 4 below), on the owner's go. Main gets only the Scary Stories + Home commits; on main the Home files differ (HomeV2Studio.jsx exists there), so replay onto origin/main and build/test before pushing.
2. Step 3: premade stories become full 5-episode example series (the writer plans the whole arc first). Add a **Full series** option that joins a user's finished episodes with PART cards (ffmpeg concat), priced only at the existing per-episode cost; tell the owner what it costs us.
3. Step 4: 5 new stories in new places, each with its own colour mood and villain (e.g. stuck lift, ski gondola, motorway at night, drive-thru, bathtub/flat), built with the drawing kit. Add their areas and links to `set-menu.js`. Build the missing actions: "sits in a seat and moves closer", "steps out of a wardrobe", "copies the hero's pose".
4. Go live (owner's go for each step):
   - Owner runs migration `supabase/migrations/20261231100000_scary_stories_country_price.sql` (price 15 + `scary_series.country`). It must run **before** the new scary-api.
   - Deploy `scary-api`.
   - Redeploy the Fly worker: `node scripts/horror-template/worker/stage.mjs`, then from the stage folder `~/.fly/pinned/flyctl.exe deploy --app zyvo-scary-stories --ha=false --remote-only --yes`.
   - The site changes reach main only on the owner's go, pushing only the Scary Stories commits.

**Owner limits for this work:** render on the laptop, free Kokoro voice only, no ElevenLabs or other paid calls, no parallel subagents. Script generations: 6 of the last 7 allowed are left (each try.mjs call costs about $0.05–0.16). Stay on `laptop-transfer`, don't push.

---

## History (older notes)

The owner wants a small new Zyvo template for fictional, second-person suspense stories grounded in familiar situations. One example is witnessing a serious crime from an apartment and realizing the person saw you. Generate one episode per request, then offer a **Full story** export once the chosen 1–6 episodes are complete. Start with one reusable set and a fixed shot library. Three.js is the proposed renderer, and the existing In This Town Three.js work is the first place to look for capture and export code.

## References reviewed

Source videos are local under `C:/Users/Huhta/Downloads`. The two newest Snaptik downloads were a standalone Part 1 and a different full story. The older five-minute file provided a second full story for comparison. Findings below come from frames sampled across each video and their on-screen captions. Both new files have audio tracks, but the voice, music, and sound effects were not reviewed. Claude's earlier notes, pasted by the owner, covered the older compilation and four separate cuts.

| File | Duration | Observations |
| --- | ---: | --- |
| `snaptik_7707999749789486358_v3.mp4` | 7:38 | Labeled **Full series**. Starts with a nighttime incident seen from a flat. Reuses the apartment, nearby windows, stairs, street, and a vehicle interior before switching to a brightly lit room for the reveal. The wall clock tracks story time. The separate countdown appears and restarts in later sequences. |
| `snaptik_7707655308990008598_v3.mp4` | 5:09 | The earlier tower-block compilation. A large one-minute timer opens the story. The sequence moves from flat and door inserts to a neighbour's window, then a lift versus stairwell sequence and an exterior reveal. Includes a time-jump card and small speaker tags. |
| `snaptik_7704756411837795606_v3.mp4` | 1:17 | Standalone Part 1. Binocular POV makes the witness hook easy to read. A lit window, repeated floor markers and an intercom insert show the threat getting closer without needing a new background for every line. A phone notification leads into a Part 2 end card. |

Both newer clips are vertical 576×1024. The useful visual grammar is simple 2D cutout characters, layered flats, recurring locations, dark exteriors with readable pools of light, and quick changes in framing. Keep captions in short, legible chunks with one accent word when it matters. Use wide shots for geography, close-ups for reactions, and inserts for new evidence. Claude's earlier pass estimated cuts every 1–2 seconds in fast sequences. Let slower reveals breathe. The fictional wall clock and countdown serve different purposes, and the countdown can be omitted when a story has no timed beat. Rule cards are optional story beats, with any fictional choices clearly framed as part of the drama. Make original cast designs, locations, dialogue, interface graphics, and endings.

## First playable version

1. Build one original two-episode sample around a witness in a late-night apartment. Use an apartment, a view across a courtyard, and an interior landing. Start with a hook in the first few seconds, alternate witness POV with reactions and evidence inserts, finish Episode 1 on a question, and give Episode 2 a payoff. Target roughly 60–80 seconds per episode for the first pass.
2. Use an orthographic Three.js camera and layered shapes or transparent cutouts. Begin with five shot presets: establishing wide, POV, reaction close-up, prop insert, and threshold reveal. Use pans, pushes, pose changes, and light changes to get variety from that one kit. Build one hand-authored scene list with finished narration and captions before adding automated planning.
3. Keep a lightweight series manifest with the premise, episode count, outline, recurring cast and set IDs, and a continuity summary. An episode record needs its ordered shot beats, narration/caption timing, optional story-clock and countdown cues, and the output path or asset ID. Save each episode independently. For a retry, reuse the saved inputs and replace only that episode's successful output. Keep later episodes as separate generation requests.
4. Give each episode a clean cut and optional separate standalone end card. **Full story** becomes available when every numbered episode has an output. Assemble the existing clean cuts in episode order, preserving narration, captions, and effects. Clip boundaries use saved trim points if an episode's social CTA is already baked in. Match video and audio settings for FFmpeg concat, with normalization when settings differ. Rebuilding the compilation uses the current rendered episodes.
5. After the sample renders locally, add a dedicated **Horror Stories** template entry and a compact episode list with **Generate next episode**, playback, retry, and **Full story**. Connect generation to the existing Zyvo job and export path where it fits. Check that the story premise, cast, and room geography carry from Episode 1 to 2, the episode ending works on its own, and the joined export has no extra end card, missing audio, or clipped captions.

## Where to start in the repo

- Product workspace is `C:/Users/Public/Zylo` on `laptop-transfer`. There was no horror template implementation found in the product paths searched.
- The engine worktree is `C:/Users/Public/Zylo-threejs` on `owner-threejs`. Its tracked source was inspected through the branch ref in the product workspace. Start with `scripts/threejsEngine/page/engine.js` and `page/captions.js` for the renderer entry point and caption treatment, and `scripts/threejsEngine/port/gpuRender.mjs` for frame capture and FFmpeg muxing. Reuse the pieces that work with an orthographic cutout scene. Keep the existing In This Town scene planner, asset solver, and Blender workflow out of the first prototype.
- See `src/components/viral-tools/thirty-days/videoEditor/ffmpegStitcher.js` for how Zyvo normalizes clips and joins them. It expects mostly silent generated clips and adds a narration track later, so take the concat pattern and preserve the already-mixed audio in each horror episode.
- Trace the product template entry through `src/components/create/TemplatePicker.jsx` and `src/components/create/useCatalog.js` when wiring the UI. `src/components/video-templates/templates.ts` defines prompt presets, so a preset alone would not supply the series workflow.

## One-minute first-person cut

**The Window Across** follows one killer from the witness's point of view. The opening jumps toward his face twice, then cuts back to the witness watching the victim collapse under the courtyard light. Teal sleeves identify the witness's hands at the window, curtains, front-door lock, and phone. Lobby and stair shots are separate live CCTV feeds. The killer looks up at the lobby camera before disappearing inside. The apartment door stays locked.

The three step cards in `motion.mjs` are written as choices in this story. Step 1 leaves the light on because the killer saw movement at the glass and a light going out could give away the flat. Step 2 follows the lobby door closing and shows the witness checking the deadbolt. Step 3 interrupts the killer's “Open up” and holds through the guard's text. The cards use a short entrance and a progress strip. The pulse trace runs beside the ETA until the stairwell goes dark.

| Time | Picture and sound |
| --- | --- |
| 0–2s | Face punch-ins at 0.24s and 0.81s with short bass hits. |
| 2–10s | The victim collapses. The killer looks up, then the curtain closes on the lit window. |
| 10–21s | The killer crosses the courtyard and slips past the lobby door before it closes. |
| 21–38s | The witness checks the deadbolt, calls the guard and watches the killer climb to the first floor. The guard ETA starts at 29.7s. |
| 38–48s | The peephole starts with the killer farther back, then jumps in on his face. Two generated bangs jolt the view while the front door stays locked. He says “Open up.” |
| 48–60s | The guard texts from outside. The hallway light goes out and the killer whispers “I saw you.” |

The [Ray narrator](https://elevenlabs.io/voices/Uh6UEmMIUnnL0GOOUghh) uses ElevenLabs Flash v2.5. Two new Ray lines for the step cards cost 16 reported credits. All narration stays at native speed. Eldrin plays the night guard with phone filtering. Sawyer plays the killer with muffled door filtering. The renderer verifies that each complete line fits its slot. The clock rolls from 01:14 to 01:15.

Run `node scripts/horror-template/generate-ray.mjs` to fill any missing narration in the local cache. Run `node scripts/horror-template/audio-pack.mjs` to fill any missing dialogue and effects. The effects cover the door bang, jump hit, concrete footstep, lobby hinge, electrical cut, courtyard rain and heartbeat. ElevenLabs reported 121 credits for all seven effects and three dialogue lines in this pass. The pack's generation code caps the effects at 11 seconds and the dialogue input at 120 characters.

Run `node scripts/horror-template/render.mjs` to export offline with the cached audio. The renderer uses Playwright, Chrome and FFmpeg on PATH. It reads the local Three.js build from the sibling engine worktree. Override that path with `ZYVO_THREE_BUILD` if needed.

The output is `artifacts/horror-template/the-window-across-steps.mp4`. Run `python scripts/horror-template/review_stills.py artifacts/horror-template/the-window-across-steps.mp4 artifacts/horror-template/steps-stills` with FFmpeg and Pillow installed to extract 120 frames at exact half-second intervals and generate five contact sheets. Each row covers two seconds in four frames. Run `node --test scripts/horror-template/motion.test.mjs` to check the hook cuts, location order, door impacts, timer, speech slots and CCTV separation.

The first still review caught the figure drifting above the last tread and a blackout that switched sides of the door. The final render keeps the figure's feet on the top landing and holds the peephole viewpoint while its light goes out.

## Part 2

The 45-second sequel opens on **PART 2** with three recap shots in 1.2 seconds. The witness watches the guard enter the lobby while the killer comes down the stairs. The feed cuts as the guard turns. When it returns, someone has the guard's phone and calls the witness. The episode uses 35 shots, including inserts for the guard's text, retreating footsteps, the dropped radio and the killer's phone. The longest shot is 2.33 seconds. Steps 4–6 continue the first episode's numbering. The lobby and stair feeds keep the hands outside the CCTV frame. The final card reads **THE WITNESS** and **PART 3 COMING SOON**.

Set `$env:ZYVO_HORROR_PART='2'` in PowerShell before running the same generation or render commands. Part 1 remains the default. Part 2 writes `artifacts/horror-template/the-window-across-part-2.mp4`. Its original Ray and Eldrin clips used 98 ElevenLabs credits. The recap and pacing pass uses the same soundtrack and incurred zero additional credits. The render and half-second still review run offline.

The next step after reviewing both episodes is a local Full story export.

## The whole series, free voice (2026-12-02)

The Witness is a finished three-part series in `artifacts/horror-template/series/`: Part 1 (62.5 s), Part 2 (45 s) and Part 3, the finale (46.5 s). In Part 3 the police are on the way, he climbs back to your door, they catch him in the lobby, and a video from the flat across the courtyard shows he was not alone. Every voice is the free local Kokoro model (`free-voice.mjs` + `kokoro.py`): narrator `am_michael`, guard `bm_george`, police dispatcher `bf_emma`, killer `am_fenrir` slowed and pitched down. A line longer than its slot is remade slightly faster. Sound effects are the cached pack, plus a siren made in code. Nothing in this pass made a paid call.

Render: `node scripts/horror-template/render.mjs` with `$env:ZYVO_HORROR_PART` set to 1, 2 or 3. `ZYVO_HORROR_VOICE=eleven` re-renders Parts 1 and 2 with the old paid takes. The app's example clips are `public/styles/the-witness/part-1..3.mp4`.

Scary Stories offers users only the stories the renderer can make (`ready: true` in `scaryScenarios.js`), which is The Witness for now. The other five stories have their sets painted in `sets.js` (check with `set-stills.mjs`) but no episodes yet.

## The story engine and the five other stories (2026-12-02)

A story is data: `scripts/horror-template/stories/<id>.mjs` lists BEATS (one spoken line + the shots under it). `timeline.mjs` times every cut to the voice, `story-page.js` draws each frame from the painted sets (`sets.js`, `paint.js`), and `render-story.mjs <id>` voices it (free Kokoro), mixes the sound (pack effects + code-made hum, rumble, siren, phone buzz) and renders. Output: `artifacts/horror-template/stories/<id>.mp4`; the app's clips are `public/styles/scary-stories/<id>.mp4`.

The five standalone episodes: UNDER (42.6 s), RING TWICE (41.5 s), THE MONITOR (44.6 s), BACK SEAT (36.9 s), LAST STOP (40.8 s). All six stories are now `ready` and offered in Scary Stories. `node --test scripts/horror-template/story.test.mjs` checks every story builds, uses real sets and keeps cuts quick.

## Round 3 (2026-12-03): villain voice, detail, three new stories, 2-5 episodes

- Villain voice: preset A "Deep and slow" (owner's pick) from `villain-voice.mjs`: Kokoro `am_onyx` slowed, pitched down, a whispered double, a breath, light grit and room. A cast member with `villain: true` gets it. Samples: `artifacts/horror-template/villain-voice/`.
- Detail: `set-details.js` paints props and movement over every set; `sfx.mjs` makes every sound in code, and each story picks its own `bed` (house, rain-house, nursery, car, train). The lay-by in BACK SEAT is lit by the other car's headlights.
- New stories: NIGHT SHIFT (night job, 3 episodes), GRANDMA'S RULES (rules), VOICEMAIL (paranormal); their places are in `sets-more.js`.
- Series: a story file with `episodes: [...]` renders per episode with `render-story.mjs <id>@<n>`. Episodes 2+ open with a PREVIOUSLY recap (shots with `recap: true`), each shows PART n, and every end card but the last points to the next part. A beat can set `clock` to jump the on-screen time.
- App: a series is 2, 3, 4 or 5 episodes (`WITNESS_EPISODES`); the picker's third step shows the episode count and the cost formula. `SCARY_EPISODE_PRICE` in `styles.js` is null until the owner sets it.

## Users make their own videos (2026-12-03, owner-only)

- Actions: `actions.js` (24 villain actions, each placed/sized/sided/timed/lit; an unknown one -> the closest + logged in `scary_action_wishes`, top list in the view `scary_action_wishes_top`). Demo: `artifacts/horror-template/stories/actions-demo.mp4`.
- Writer: `writer/write.mjs` (Claude Sonnet 5.5, cached system prompt = the stories, `set-menu.js`, the actions, the sounds; per-run variety picks; one repair round) + `writer/validate.mjs` (cleans to what the engine can draw, duplicate guard vs the last 40 episodes of that story). Laptop test: `node scripts/horror-template/writer/try.mjs <story> <episode> <episodes>` (a paid call).
- Engine as a function: `engine.mjs` (`render-story.mjs` is its CLI). The Witness places are in `sets-witness.js`.
- Worker: Fly app `zyvo-scary-stories`, one performance-2x machine, image built from `worker/stage.mjs` + `worker/Dockerfile`; wakes on POST /wake (Bearer WORKER_TOKEN), drains `scary_claim`, exits after 90 idle seconds. Deploy: `node scripts/horror-template/worker/stage.mjs` then `flyctl deploy --ha=false --remote-only` from the stage folder.
- Database: `supabase/migrations/20261230100000_scary_stories.sql` (series, runs, charge-first `scary_start`, `scary_refund`, `scary_sweep` every 10 min, wishes, bucket `scary-stories`, price row 11). API: `supabase/functions/scary-api` (+ `_shared/scary/api.js`), switch `SCARY_STORIES_ACCESS` (owner default | all | off), secrets `SCARY_WORKER_TOKEN` (= the worker's WORKER_TOKEN), optional `SCARY_WORKER_URL`.
- Site: the template's "Make episode 1 · N credits" (PromptBar, `directMake`), `/create/scary/:runId` (progress, video, next-episode popup), Maestro's next-episode card (`ScaryNextCard`, from the saved story), Home section (`ScaryHomeSection`).
