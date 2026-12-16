# How the creator animates (motion only)

Sources:
- the pool (`video1,9.4mview.mp4`, 9.4M views), the road (`2.2mviews.mp4`, 2.2M views) and the toilet (`video2,4.4m.mp4`, 4.4M views);
- each read from 2 fps sheets across the whole video and 10 fps strips of 13 single events;
- the camera curve measured frame by frame on the pool's push-in to the valve.

Frames are in `work/anim/` and on the breakdown page (section "Animation study"). Cost: $0.

## 1. Every type of animation

| Type | Examples (time) | How often | How long | Easing |
|---|---|---|---|---|
| **Pop in place** (an object appears at full position, often with a tiny scale overshoot) | pool: pump 30.6 s, filter tank 32.3, tiles/ladder/board 59.5-61.5, umbrella/chairs/people 61.9-62.5 (staggered ~0.1 s); toilet: shed posts, walls, roof 1.3-2.3 | The most common: 10-15 per video | 0.15-0.3 s each; groups are staggered | ease-out with a small overshoot (back) |
| **Build or grow along a path** | pool: pipe grows segment by segment 30.9-32.5, pipe loop 34.5-36.5; road: line paint draws near-to-far 62.9-63.1, cracks spread 52-54 | 3-5 per video | 0.3 s (lines) to 1.6 s (pipes) | linear, constant speed |
| **Wipe or spread across a surface** | pool: rebar cage 7.9-8.2, concrete "sprayed" over the cage 9.8-10.6; road: stone layer wipes in under falling rocks 13.5-14 | 2-4 per video | 0.3-0.8 s | linear |
| **Fill and drain** (a water or waste level rises or falls) | pool: fill 1.4-2.6, refill 11-12, drain 13-14, groundwater rises 14.5; toilet: pit fills 6.8-7.6, bowl fills and siphons 33-38 | 3-6 per video | 0.5-1.5 s | ease-out when filling, linear when draining |
| **Fall, drop or slide in** (gravity) | pool: dirt chunks burst out of the hole in arcs 0-0.9, mud walls cave in 6-7.5; road: rocks rain down 13.6-15; toilet: bucket pours | 2-4 per video | 0.6-1.0 s | ease-in (accelerating) then a stop or bounce |
| **Rise or float** | pool: the empty shell floats up 16.6-18.0; road: the crown rises 24-27, the ice lens swells 46-48 | 1-2 per video | 1-1.5 s | slow, near linear |
| **Vehicles driving** | road: a car or truck drives toward the camera about 8 times, the roller 18.1-19.4; toilet and septic: pump trucks | road: all the way through; pool: none | 1-2 s per pass | constant speed, eases in and out at stops |
| **Particles** (looping, small) | road: rain 4-7 and 21-31, dust 33.5-34, tar steam 36-42, snow 43-48, red stress dots 58-62; pool: leaves and dirt 37.5-39, germs 51-53; toilet: flow dots in pipes, green gas | Most beats have some | Loops while the beat lasts | constant |
| **Explainer marks** (arrows, chevrons, squiggles) | pool: soak arrows down 4-5.5, up arrows 15-24 (pulsing), a ring of chevrons circling 45-50, smell squiggles 55-59; toilet: stink lines | 35-50% of the time | Loop for the whole beat | bob or pulse, about 1 cycle per second |
| **Colour and light changes** | pool: dusk dip 4.0, two quick light dips for "a week passes" 27.5-28.5, water turns green 28.5-30 and clears 34.5-36.5; toilet: day-night dip 6.9-7.5 | 2-4 per video | dips 0.3-0.6 s; colour fades 1.5 s | ease in-out |
| **People and life** | pool: one swimmer 55-59, a crowd pops in at the end 62-65; road: traffic all the way | 1-2 per video, mostly at the end | pop in 0.2 s, then idle loops | — |
| **World change by camera** (through a wall to another room) | toilet: yard to bathroom 8.0, bathroom to the street pipe 10-12 | toilet only | about 0.5 s inside a fast move | ease in-out |

Pace: about 35 separate animated events in the pool's 66 s (about 5 per 10 s), plus looping particles and marks almost all the time. Something is always moving.

## 2. What moves with the camera, and what happens while it holds

- **State changes happen while the camera holds or drifts slowly.** The cage, the concrete, the pump, the pipe and the people all appear while the framing barely changes, so the eye sees them land in place.
- **Fast camera moves sit between beats.** They start about 0.3-0.5 s before a new sentence ("But…", "So you…", "This is a…"). The next change starts as the move settles.
- **Some things never stop:** particles, vehicles, looping marks and water flow. They keep moving through camera moves too, which hides any join.

## 3. The camera path

- **One home angle per world:** the pool always faces the house; the road is a ground-level front view for about 85% of the video. Views change by zoom and tilt (down to almost top-down for the pool's pipes), rarely by turning round.
- **Slow drift almost all the time.** Measured on the pool: about 0.3-1% zoom per frame between moves. The automatic count found the camera fully still in 57-70% of frame steps, at a precision of about 1% of the frame.
- **Crash push-in, measured** (pool, valve, 19.2-20.2 s):
  - 2.6× zoom in 1.0 s;
  - eases in over about 0.4 s;
  - cruises at about 4% zoom per frame;
  - stops quickly, in about 0.15 s;
  - then goes straight back into a slow drift.
- Crash pull-outs are similar but shorter, about 0.5 s.
- **About 1 fast move per 10 s**, plus slow arcs and tilts.

## 4. Real 3D render or AI video?

**Almost certainly a real-time 3D render**, most likely a game engine (the lighting looks like Unreal Engine) or Blender with stock asset packs. The evidence:

1. **Identical geometry from different angles and zooms over 66 s.** The house keeps its window count, the pipes keep their routes, and the near top-down view at 45 s matches the 3/4 view.
2. **Hard pops.** Objects appear in a single frame with a scale overshoot. AI video morphs things in; it can't pop them cleanly.
3. **Perfect straight wipes, and pipes that grow at constant speed.** Particles keep consistent physics (falling rocks, rain).
4. **Lighting behaves like a scene light.** Shadows keep one direction, and the dusk and "week passes" dips change the whole frame at once.
5. **Tiling textures:** lawn mowing stripes, soil and gravel patterns repeat exactly.
6. **Stock rigged characters** (the swimmers) and stock vehicles that look the same in every pass.
7. **No AI artifacts in any frame:** no warping, no texture flicker, no objects melting into each other. The newer videos are native 60 fps.

That explains the measurement in HOUSE_STYLE_V2.md: their frames have plenty of fine texture, but it never moves, because it's real geometry.

## 5. What this means for us

The creator's look comes from a 3D world with keyframed parts, not from video generation. The closest we can get is the same method: a real 3D scene, parts animated on their words, one home angle and a code-driven camera. See PRODUCTION_PLAN.md and the 10 s prototype (`proto_blocky.mp4`).

## 6. The newer videos (creator2/, studied 2026-10-22): openings, settings, non-home topics

There are four videos (about 68-74 s each). For each one I looked at the first 3 s at 4 frames a second and the whole video at one frame every 2 s. The sheets are in `creator2/study/`.

| Video (views) | Topic | First 3 s: the object, how close, the setting | Worlds in the video |
|---|---|---|---|
| 1.8M | Air conditioner | Inside a room cutaway (window, armchair, ceiling lamp, roof slice). A 1 s push-in to the window, which fills half the frame. The 95°F card shows from the first frame. | Room interior (most of the video) → backyard for the outdoor unit → the wall cavity. Close-ups of the coils and fan are drawn as flat diagrams. |
| 1.5M | Shower / water heater | A wooden bucket hanging from a tree branch in the yard. Medium framing, pushing in until the bucket's holes fill the upper frame. The house is a soft background, never the subject. | Yard → a house cross-section (attic, bathroom, utility room) → under the floor (drain and trap). The mixing valve is a full-frame coloured diagram. |
| 500k | Gas station tank | The hole being dug, extremely close: dirt clumps fill the frame, with the tree and house tiny behind. | Yard pit → tank cross-sections (round diagrams, "TWO WALLS", "LEAK!") → a gas station forecourt with a pump, a pickup truck, the canopy and a price sign. |
| 300k (newest) | Escalator | Stair blocks falling and stacking into a flight of stairs, close. A plain building interior: a concrete wall with columns, a floor slab, the ground cut below. | One neutral building interior. Truss, yellow sprocket and comb close-ups, and a flat motor/brake panel. No house at all. |

What this says:
- **Every video opens close on its own hook object.** The bucket, the window, the stair blocks, the hole: the first frame already shows the naive thing the hook line names. None opens on a house establishing shot. The wide view of the whole build comes at the end.
- **1-3 worlds per video, joined by camera moves through walls or floors.** He goes from the yard into the house, or from the room out to the yard. (Corrected 2026-10-25: scene detection finds no cuts in the AC and shower videos, but 10 in the gas station and 8 in the escalator; see section 7.) The house is often in the background, but in the newer videos it is scenery, not the subject.
- **Non-home topics get their own world:**
  - a gas station forecourt (pump, canopy, price sign, a truck) built beside the familiar yard;
  - a plain building interior for the escalator.
  The escalator (newest, 300k) is the weakest of the four, and the only one with no outdoor or home element. The plain wall backdrop looks bare.
- **Framing is tighter than in the first study.** About 55-70% of the frames are close-ups on the part being explained, often a flat labelled diagram that fills the frame (the mixing valve, the evaporator coil, the sprocket and comb, the tank wall). Mid shots carry the story; the widest shot is the last one.
- **New: text labels on parts**, in caps on short-lived cards next to the part: AIR HOLE, SPRING, COMB, BRUSHES, SHOELACE, BREAKS HERE, LEAK!, TWO WALLS, HOLD THE HANDRAIL. These are in addition to the number cards (95°F, 160°F, 30°). A "YOU BUILT IT" brand sticker sits on finished machines.
- **The camera never shows empty ground or sky.** Even on the move, the frame is full of the subject or its surroundings (walls, room, forecourt).

## 7. His traffic light (creator2/snaptik_7700041725…, his newest post; studied 2026-10-25, $0)

Sources: 1 fps sheets of all 67 s, the first 3 s at 8 fps, 10 fps strips around two camera changes, ffmpeg scene detection, a local faster-whisper transcript with word times, a spectrogram and an EBU R128 loudness reading. Sheets: `creator2/study/tl/`. The other new file in creator2 (`snaptik_7695467468…`, 169 s) is a different account and format: a 2D stick-figure "zombie outbreak, 30th floor" survival story. It isn't this creator's style and isn't studied here.

| What | His traffic light |
|---|---|
| Opening (first 3 s) | At the intersection, from a raised corner: road, crosswalk, curb, the grey signal cabinet already in view, the house only as a backdrop. A stop-sign pole drops into place at 0.0-0.6 s on "If you put a stop sign…". No ground cut. |
| World | A real-scale four-way crossing: lanes, a stop line, a crosswalk, kerbs, mast arms with two signal heads each, a street-name sign, the cabinet on a concrete pad. Pickups and a fire truck drive through it. **No cutaway at all**: the one underground part (the wire loop) is drawn as a glowing cyan outline on the road surface, with magnetic-field arcs over it. |
| Camera | A new viewpoint for almost every sentence: the corner overview, behind a pickup at driver's eye height, the signal head filling the frame (LED dots visible), the cabinet with its door open, low on the road for the loop, the fire truck from the kerb, the walk button and countdown, a long road view at the end. **16 hard cuts** (scene score > 0.3), nearly all on a "But…" or "So…" sentence start. |
| The system works on the words | The lights change state on their words: the light turns yellow on "yellow", ALL RED on "every light is red". Cars stop at the line and wait, the 3 AM car sits at a red with nobody coming, the fire truck's road turns green, and the walk countdown ticks 9-8-7-6 into the ending. |
| Explainer layer | One-word captions mid-frame (as ours). Short caps cards on or next to the object, coloured by meaning: 3 TO 6 SECONDS (yellow), ALL RED and BAD WIRE (red), RUNS THE LIGHTS / ONLY WATCHES (green/yellow), 4+ HOURS, HEATER (orange), INDUCTIVE LOOP (teal, on the naming line), a 3:00 AM clock card. |
| Lighting | A night version of the same scene for "at three in the morning" (dark sky, signals glowing), back to day after it. |
| Script | 260 words, 66.5 s, 235 words a minute. 8 "But" problems, 1 naming line ("This is an inductive loop"), a myth-style twist ("that box does not run the lights, it only watches them"), "Add a button … and a countdown. Congratulations! You have built a traffic light." Sentence pauses are 0.3-0.6 s, with one 25 s stretch (31-56 s) almost without a pause. |
| Sound | -15.9 LUFS integrated, loudness range 3.8 LU (loud and dense). A continuous low engine/road rumble under the voice, heaviest while the car sits on the loop (24-33 s) and when the fire truck comes (57-64 s). Broadband hits on the cuts, a tonal beep near the walk signal. Ours measure -24.7 LUFS: about 9 dB quieter. |
| Ending | The working crossing from down the road: a car drives away, the countdown ticks. No pull-back to a diorama. |

**Cuts are new, and so far they come with fewer views.** Scene detection on his other videos: pool 9.4M 0 cuts, road 2.2M 0, AC 1.8M 1, shower 1.5M 0, against gas station 500k 10, escalator 300k 8, traffic light 16. His hits are one continuous shot. With no posting dates, age mixes into the views, so treat this as a hint, not proof. It supports keeping our "one continuous shot".
