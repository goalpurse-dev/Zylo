# Horror Stories template handoff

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

## One-minute prototype

**The Window Across** now runs 60 seconds. The opener returns to the courtyard after the knocks to show that the figure is still outside. It identifies the sound as coming from the witness's bedroom, introduces a second speaker there, and shows the handle turning before the door opens. The witness retreats to the kitchen and calls the night guard while watching two different doors. The voice at the front door claims to be security while the actual guard is still in the lift.

The [Ray narrator](https://elevenlabs.io/voices/Uh6UEmMIUnnL0GOOUghh) uses ElevenLabs Flash v2.5. The 605-character script used 134 credits as reported by ElevenLabs, including the first-line access check. The generation script caps input at 850 characters and caches each exact line locally. The villain and guard use different pitch and filtering on local speech synthesis. Ambience, pulse, knocks, buzzer and render run locally. Re-exporting the cached narration costs no additional credits.

From the product workspace, run `node scripts/horror-template/generate-ray.mjs` to generate any missing narrator clips with the configured ElevenLabs key. Then run `node scripts/horror-template/render.mjs` offline. It uses the repo's Playwright, installed Chrome, PowerShell 7 with an enabled Windows speech voice, and FFmpeg/ffprobe on PATH. The Three.js build defaults to the sibling engine worktree. Set `ZYVO_THREE_BUILD` to another local Three.js build folder if needed. The default export is `artifacts/horror-template/the-window-across-60s.mp4`, with an optional output path as the first argument. The MP3 cache and exported video stay local.

### Motion pass

I sampled the standalone reference at four frames per second over its opening four seconds. The background holds while the figures' shoulders, arms, and heads change pose. At the look-up reveal there is a brief color-offset flash and then a held face close-up. In the older compilation around 48–54 seconds, the figure advances into the landing, the cut isolates the door and shadow, and the reaction shot holds before the door rattles. Use clear silhouettes, short pose changes and inserts, then give the viewer time to register what moved.

The prototype has an editable timeline in `scripts/horror-template/motion.mjs`. The draw functions in `opening.js` turn sampled values into poses on separate Three.js texture layers. The FFmpeg render script uses the same knock and door cues for audio.

| Time | What moves |
| --- | --- |
| 0.00–2.85s | The figure crosses the courtyard with alternating knee and foot poses, a swinging arm and a pulsing tug on the trailing silhouette. The strides settle into a stop. |
| 3.07–3.67s | The head rises and turns toward the window in close-up. A blink around 4.20s and light breathing keep the held pose alive. |
| 7.18s, 7.56s | Each strike flexes the closed door panel and rattles the hardware. The latch remains engaged and the second hit is stronger. |
| 7.95–9.92s | A cut back to the courtyard confirms the first figure's location before the witness looks toward the bedroom again. |
| 13.78–14.61s | The handle turns in close-up. The latch retracts and a click marks when it clears the strike plate. |
| 15.04–18.85s | The bedroom door swings inward. Light and the silhouette behind it become visible through the growing gap. The lever returns and the latch extends again after the door clears the jamb. The witness steps back before the door comes to a stop. |
| 20.05–29.70s | The witness backs into the kitchen and calls the night guard. His 30-second estimate starts the countdown. |
| 29.70–59.70s | The ETA and pulse share the story timeline. The clock moves from 01:14 to 01:15 at 24 seconds. The guard reports passing floor three, the front-door buzzer interrupts, and his last text confirms he is still in the lift. The front-door bolt stays locked. |

Run `node --test scripts/horror-template/motion.test.mjs` to check the location sequence, latch order, countdown, clock and speech slots. The bedroom uses an ordinary passage latch linked to a handle on both sides. The front door has its own deadbolt and never opens.

The next step after reviewing the opener is to extend the same art and shot language to the original two-episode sample and local Full story export.
