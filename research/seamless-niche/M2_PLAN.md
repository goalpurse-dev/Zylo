# M2: the automatic planner (plan only, not built)

Goal: any topic the kit can build becomes a video like the hand-built French drain, with no hand work. This covers script, facts, scene, timeline, render and checks.

## 1. The pipeline

| Step | What happens | Who does it |
|---|---|---|
| 1. Script | Writes the creator's formula: hook "If you…, you have…", "But…" / "So you…" loops, "This is a…", the myth-bust, "Congratulations…". Sized to 30 or 60 s at Eric's measured pace (about 210-230 wpm). It also lists the surprise claims it wants to use. | Claude (one call) |
| 2. Fact-check | Each surprise claim is searched on the web. Each one is kept with its sources, reworded to what the sources really say (as with "New England", not "Massachusetts"), or dropped (as with "holes face down"). If fewer than 2 claims survive, the script call runs once more with the verified facts. | Claude with web search |
| 3. Scene plan | Picks a layout: a saved one from the library (section 2), or a new one designed from kit parts only (section 3). It names each part's settings: positions, sizes, path points, materials. A code layout solver checks that nothing overlaps, every cut opens on the face, and pipes run through soil or gravel. | Claude for a new layout; code for a saved one |
| 4. Timeline | Maps every sentence to kit verbs on its words: dig, fill, lift, grow-along, wipe, pop, rain, flow, arrows, outline, card, light dip. It uses the voice's real word times. Cue timing follows our rules: a part appears on the word that names it, a fast camera move starts 0.3-0.5 s before a sentence, and the end card pops 0.4 s after the measured end of the voice. | Claude writes the beat list; code compiles it to keys |
| 5. Camera | The camera director works from the parts' focus boxes. Its rules: the home angle, drift between moves, about one fast move per 10 s, the named part at least 15% of the frame width and away from the caption band (47-57%) and the card band (25-35%). | Code |
| 6. Voice and sound | One ElevenLabs take, then the re-time by real silences (never sped up). Library sounds placed by the timeline. The rain bed and the chime follow the French drain rules. | ElevenLabs + code |
| 7. Checks | Section 5. | Code + Claude vision |
| 8. Render | Full render, captions, cards, mix. Where it runs (browser or GPU server) is decided in M3. | Code |

The beat list is a small JSON file. The planner may only use kit verbs, kit parts and their settings: no code, no free text inside the scene. The engine refuses any plan that breaks the format and sends it back for one repair round.

## 2. The layout library

Every finished, approved topic saves a layout file. It holds:
- **The world:** house position, porch on or off, road, trees, the cut(s).
- **Every part with its settings**, and its focus box for the camera.
- **The beat template:** which part does what, in which order, keyed to sentence roles (hook, loop 1, loop 2, name, myth-bust, finish) rather than to times.
- **The verified facts** with their sources and the date they were checked.
- **The home angle**, and any close-ups that worked (for example the holes close-up).
- **Approved by the owner: yes/no.** Only approved layouts are reused for users.

Reusing a layout:
- A repeat topic (a second French drain video) reuses the layout and its facts.
- Only the script wording, the voice and the word times are new. The beat template is mapped onto the new sentences, so no new scene planning and no new fact-check are needed.
- A related topic (a "curtain drain") can start from a saved layout and change only what differs. That counts as a new layout, but a cheaper one.
- The landfill and the French drain become the first two layouts. Converting them is the first proof that the format is complete: they must re-render identically from their layout files.

## 3. When a topic needs a part the kit doesn't have

1. **The topic list is limited to what the kit can build.** Each catalog topic lists the parts it needs, and the topic box only suggests topics whose parts all exist.
2. **A typed topic that needs a missing part:**
   - **Minor part** (a prop that isn't named on a "This is a…" line): the planner may build a stand-in from kit primitives (boxes, cylinders, sheets, pipes) with library materials. This is checked like everything else.
   - **Hero part** (the thing the video names): no video is made, and the user isn't charged. The tool says the topic isn't available yet and offers the closest kit topics. The request is logged to a parts backlog.
3. **The parts backlog.** The most-requested missing parts are built by hand into the kit, as the trench, gravel, perforated pipe and rain were for the French drain. Once a part is added and tested, its topics join the topic list.
4. **Later, optional:** an AI-designed composite part (Claude assembles primitives into a new part). It is reviewed once by the owner and then saved to the kit. Not in M2.

## 4. Real cost per video

Prices used:
- **Claude:** Opus 5.5 at $4 per million input tokens and $20 per million output; web search $0.01 per search; an image is about 1,600 tokens.
- **ElevenLabs:** Eric costs $0.054-0.059 per 37-41 s (measured on the landfill and the French drain).
- **Sound effects:** library sounds are free once cached; a new one is about $0.007-0.03 (the rain was $0.007).
- **Render:** a GPU server at about $0.80 an hour, at the 2-2.5 min per 40 s we measured on the laptop. This is an estimate until M3.

| Step | (a) saved layout, 30 s | (a) 60 s | (b) new layout, 30 s | (b) 60 s |
|---|---|---|---|---|
| Script | $0.10 | $0.13 | $0.10 | $0.13 |
| Fact-check (5-8 searches) | $0 (saved facts) | $0 | $0.15 | $0.18 |
| Scene plan + layout solver | $0 | $0 | $0.30 | $0.38 |
| Timeline (beat list) + repair round | $0.10 | $0.15 | $0.15 | $0.22 |
| Preview-frame vision check (~1.5 rounds) | $0.10 | $0.16 | $0.15 | $0.24 |
| Voice (one take) | $0.045 | $0.09 | $0.045 | $0.09 |
| New sound effects | $0 | $0 | $0.02 | $0.03 |
| Render on a GPU server (M3) | $0.03 | $0.06 | $0.03 | $0.06 |
| **Total** | **≈ $0.38** | **≈ $0.59** | **≈ $0.95** | **≈ $1.33** |

Notes:
- The same calls on Sonnet 5.5 cost about half, so a new layout would come to about $0.55 / $0.75. I'd test both on the proof topics and keep Sonnet 5.5 only where its plans pass the same checks.
- Rendering in the user's own browser (an M3 option) makes the render $0.
- A new layout is paid once. Every later video of that topic costs the saved-layout price.
- At the 2.5-3× credit markup in BUILD_PLAN.md, a saved-layout video is about 35-42 credits for 30 s and 55-66 for 60 s. A new layout is about 89-106 for 30 s and 124-149 for 60 s. One option: charge users the saved-layout price, and let the first new layout of a topic be our cost.

## 5. Reaching hand-built quality

The bar is the French drain as you approved it. The checks run in this order:

1. **Code checks on the plan**, free, before anything is rendered:
   - every named part is on screen when it is named, at least 15% of the frame width, and outside the caption and card bands;
   - nothing overlaps (layout solver);
   - beats are at least 2.5 s;
   - at most about one fast move per 10 s;
   - no stretch of more than 2.5 s with nothing new;
   - the end card is 0.4 s after the voice;
   - every surprise has its sources;
   - the end is calm, and the problem is gone (no rain or leaks after "Congratulations").
2. **Preview frames:**
   - one still per beat at its key moment, 13-25 frames, a few seconds on a GPU;
   - Claude checks each one against that beat's sentence ("the gravel pours into the trench", "the pipe's holes are visible", "the book is above the card");
   - a failed beat goes back for one repair of that beat only, and its frames are checked again;
   - if a beat still fails, the video stops before the full render and the user isn't charged.
3. **Measured checks on the full render**, free:
   - scene-change score under 0.1 at every join;
   - saturation 0.38-0.45 (the creator is 0.41);
   - voice loudness, and effects 20 dB under the voice;
   - a 1 fps contact sheet for the record.
4. **A golden set:**
   - the landfill and the French drain are re-made automatically from their scripts;
   - they must pass every check;
   - and you compare them side by side with the hand-built ones.

   M2 is done only when you can't tell which is which, or you accept the difference.
5. **Owner review:** the first 10 automatic videos for users are held for your approval before they are released. After that, every 20th is sampled.

## 6. Time and build cost

| Part | Time | Paid calls (asked before each run) |
|---|---|---|
| Scene and layout format; landfill and French drain converted to layouts that re-render identically | 4-5 days | $0 |
| Timeline compiler (beat list → keys) and the camera director from focus boxes | 4-5 days | $0 |
| The planner prompts: script, fact-check, scene plan, repair, tuned on 5-10 runs | 4-5 days | ≈ $3-5 |
| The checks: code checks, preview-frame vision check, measured checks | 3 days | ≈ $0.50 |
| Proof: 2 new topics with no hand edits (one new layout, e.g. a septic tank; one repeat reusing a saved layout) + the golden set | 3 days | ≈ $3 |

**Total: about 3-4 weeks of sessions, about $7-9 in paid calls**, each run asked first with its exact cost. The template stays owner-only throughout. Nothing is deployed until M4.
