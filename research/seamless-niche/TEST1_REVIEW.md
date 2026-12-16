# Test 1 review: rain gutter (video3) vs the references

Visual evidence: the "Video 3 (test) vs references" section at the top of `breakdown.html` (https://claude.ai/artifact/QQix2ZP7BT2t9wWYQC9H8T). It has the scorecard, the second-by-second sync table, side-by-side strips at five matching moments, and the join frames.

## What the file actually is

- **Basics:** 13.47 s, 1080×1920, H.264 + AAC stereo 44.1 kHz. It is labelled 30 fps, but **one frame in five is a repeat** (83 of 404 frames). The real motion is 24 fps stretched to 30. The references have under 0.3% repeats.
- **The join** is at about 8.0 s and is invisible: the camera is already rising out of the soil when clip 2 takes over. The chaining method works.
- **Clip 2 is cut short.** Clip 1 runs a full 8 s, but clip 2 stops at 5.5 s of 8. So the planned last frame (image C, sunny with the gutter) never appears. The narration is cut too: it ends on "…run a pipe down the corner, and…" at 13.2 s.
- **The first frame doesn't look like heavy rain.** The sky is pale blue with no rain, the rain fades in from about 1.2 s, and it only turns into a dark storm at the very end. Either image B's rain was too light, or the model drifted away from it.
- **Narration:** 39 words, about 178 words per minute, with 1.9 s of pauses. The references run at about 245.

## Measurements (video 1 / video 2 / video 3)

| Measure | V1 | V2 | V3 |
|---|---|---|---|
| Visual events per 10 s (anything new appears, changes or starts moving), counted by eye | 9.3 | 7.8 | 9.6 |
| Seconds with an explainer overlay (arrows, flow dots, glow, stink lines) | 45% | 40% | **0%** |
| Longest stretch with nothing new on screen | ≈2.5 s | ≈3 s | **3.8 s** (6.4–10.2 s, 28% of the video) |
| Fast camera moves per 10 s (all moves incl. slow arcs) | 1.2 (3.0) | 2.1 (2.8) | 1.5 (2.2) |
| Size of the thing named, at the moment it is named | 25–50% | 25–50% | **2–65%** (runoff 2%, splash 35%, soil and crack 65%, gutter 5%, downspout 4%) |
| Narration seconds where picture and words match | — | — | 4 of 14 match, 4 partly, **6 off** |
| One-word captions | yes | yes | **no** |

**On your point (1), "not enough happening":** video 3 isn't short on events. It has as many per second as the references. What's missing is events you can *see* and *understand*:
- There's no explainer layer at all: no arrows, flow dots or darkened wet soil.
- The two most important events (the runoff and the gutter) are tiny in the frame.
- 3.8 s in the middle has nothing new: the crack holds, then the camera climbs a blank wall.

**Did the prompts get their camera moves?**
- **Clip 1, "drift, then quickly push down into the soil": yes.** The push runs 3.2–4.8 s, ends on the puddle in front of the door, then dives into the soil.
- **Clip 2, "pull back up to the roof edge": only partly.** It's a slow 2.2 s climb up the blank façade instead of a pull back, then a pull-out to wide (11.0–12.6 s).
- **Clip 2, "gutter and downspout appear": no.** They're already fitted when the camera arrives.
- **Clip 2, "follow the water out away from the house": no.** The water dumps at the base of the wall.
- **Clip 2, "sun comes out": no.** The sky gets darker, at least within the 5.5 s that was kept.

**The rain:** it reads as pipes, for three reasons.
- **Shape:** the runoff is two rigid, constant-width, perfectly clear columns from two points on the roof edge, with glossy highlights and no drops breaking off. A continuous cylinder from a point is how a pipe or tap looks. In the close-up at 4 s it's one thick glass rod.
- **The soil:** water underground is a clear glass wedge, so it reads as an object rather than wet soil.
- **How video 1 does it:** it never draws water as clear glass. Standing water is a flat cyan volume. Soaking is the ground *darkening* plus white down arrows (4.1–5.9 s). Flow is white dots or arrows inside cyan pipes. The water is always tinted, and its motion is always shown by overlays rather than by the shape of the water.

---

## Top 5 reasons video 3 is weaker, ranked by impact

### 1. The picture tells the opposite story at the payoff

**What happens:** while you say the fix ("hang a channel… run a pipe down the corner"), the screen shows water dumped at the foundation corner, water sheeting down the walls and a *darker* storm. Then it ends mid-sentence. The viewer never sees the problem solved.

**Why:**
- The only image that showed the solved state (C) was the last frame of an 8 s clip, and that part was cut off.
- A last-frame image only controls the final frame, not the 7 s before it.
- Clip 2's prompt asked for four changes in one clip (pull back, gutter appears, follow the water, sun out). The model did them loosely and in its own order.

**Rules for the master prompt:**
- R1. Every state the narration names (problem, fix, result) is its own keyframe image, placed at the moment its sentence starts. Never leave it to the end of a long clip.
- R2. One clip = one beat = one change. A clip may hold one action plus one camera move, nothing more.
- R3. The payoff (the fix working) gets at least 2 s on screen and lands on its sentence. Never trim the end of the clip that carries it. The video ends on the solved, calm state.

### 2. Narration and picture aren't locked together

**What happens:** 6 of 14 seconds are off.
- The crack appears 2.3 s before "cracks".
- On the word "cracks" the camera is already leaving.
- "Hang a channel" plays over a blank wall and a gutter that is already fitted.
- "Right next to your walls" plays when the wall is out of frame.

**Why:** the narration was written and recorded after the clips existed, and the clip prompts had no timing.

**Rules:**
- R4. Narration first. Write and record (or TTS) the narration before any image is made, transcribe it with word timings, and cut it into beats of about 3 s, one per clause.
- R5. Each state change lands on its verb. The crack happens on "cracks" and the gutter goes up on "hang", within ±0.3 s. Write the timing into the clip prompt ("at about 2.5 s, the foundation cracks").
- R6. A camera move starts 0.3–0.7 s before the new sentence and arrives as it begins, the way the references do it.

### 3. The camera isn't on the thing being talked about

**What happens:**
- The rain off the edge is about 2% of the frame.
- The gutter is about 5%, and so is the downspout.
- The house is about 30% of the frame, with lots of empty pale sky above it.
- The move from the soil to the roof climbs 2 s of blank wall.

In the references, the named thing fills 25–50% of the frame when it is named.

**Rules:**
- R7. When something is named, it fills 25–50% of the frame. Make close keyframes for every part the narration names.
- R8. The camera never travels along an empty surface. Big moves go through the wide shot (pull out, then push in) or follow the thing that moves (water down the downspout). Fast moves last 1 s or less.
- R9. Design the master image for the story. The cutaway plane runs right along the wall the story is about, so the drip line, the soil and the foundation sit in one vertical line and one frame. In video 3's master, the soil cut is in front of the lawn, away from the wall, so the camera had nowhere honest to go.
- R10. The wide shot is tight: the house and the cutaway fill 60–70% of the frame, with no big empty sky. The references' world also runs out to the frame edges (yard, fence, neighbours) instead of floating on a pale void.

### 4. No explainer layer, and a dead stretch in the middle

**What happens:** 0% of the time has an overlay (the references have one 40–45% of the time), and there's 3.8 s with nothing new. This is the main reason it feels like "not enough happening", even though the raw event count is fine.

**Rules:**
- R11. Every beat has one moving explainer overlay, built into the 3D scene in the clip prompt:
  - white arrows for direction or pressure
  - white dots moving inside a pipe for flow
  - darkening soil plus small down arrows for soaking
  - a puff of dust for a crack
  - glow for gas or heat
- R12. Nothing new for more than 2.5 s is a failure. Every beat has an action, an overlay or a prop appearing.
- R13. New parts appear on screen when they are named: they slide, drop or fade into place. They are never already there when the camera arrives.

### 5. The water reads as glass and pipes

**What happens:** described above.

**Rules:**
- R14. Water is always tinted light blue or cyan, never "clear" or "transparent". Avoid the words glass, crystal, transparent and stream in water prompts.
- R15. Rain is many thin, short, motion-blurred streaks across the whole frame. Roof runoff is a curtain of separate drops along the *whole* eave, breaking into splashes where it lands. Never a single column from a point: a column from a point reads as a pipe.
- R16. Water in the ground is shown as soil turning darker and shinier, plus down arrows, not as a water shape. Water in a pipe is a cyan pipe with white dots moving.
- R17. Show the wet result (splashes, puddles, dark wet strips, drips) so the eye knows it's water.

### Also fix (finishing, quick wins)

- **R18. Captions:** one word at a time, white heavy rounded sans with a dark outline, centred at about 52% of the screen height. Keep the important action out of that band at the moment of each word.
- **R19. Frame rate:** the generated clips are 24 fps. Set the CapCut project and export to 24 fps (or use frame interpolation). Don't let it repeat frames to fill 30 fps.
- **R20. Narration:** 220–245 words per minute, pauses under 0.5 s, using the formula "If you…, you have… But… So you… This is a… Congratulations…".
- **R21. Audio:** add a quiet music bed about 15 dB under the voice.

---

## The proposed fix: one keyframe per sentence, short first+last-frame clips

**Verdict: yes, adopt it, with four adjustments.** It directly fixes reasons 1–3: what's on screen at each sentence is locked, the framing is locked, and the payoff can't be skipped. It also keeps every image tied to one master, which is what keeps the world identical.

### Adjustments

1. **Key the beats, not the sentences.** One keyframe per *beat*, where a beat is a clause with one visible change (about 3 s). "It hammers the ground… and soaks down… until it cracks" is one sentence but two beats.
2. **Build each clip as "action, then move".** A first+last-frame clip tends to slow down as it lands on its last frame. Use that instead of fighting it:
   - Each clip starts on its beat's keyframe and drifts slowly while the beat's action happens.
   - In its last 0.6–0.8 s it makes the fast move to the next beat's framing.
   - The next keyframe is therefore the *arrival frame*, and it lands as the next sentence starts. This is exactly the references' rhythm (move, arrive, drift), and the join sits where the camera naturally eases out.
   - Add "the camera keeps drifting slowly at the very end" to each prompt so the arrival never freezes.
3. **Use the identical file at each join.** The last frame of clip N and the first frame of clip N+1 must be the same image file (keyframe K). In the edit, delete the first frame of clip N+1 so that frame doesn't play twice.
4. **Clip length.** 3–4 s clips match the beats. I don't know p-video@2's allowed durations. If its minimum is longer (for example 5 s), generate at the minimum and speed the clip up to the beat length (1.25–1.7×). That also makes the moves snappier, which suits this style. Write the action timing in the prompt as fractions ("in the last fifth, push…") so it survives the speed change.

**Cost:** 5 clips and 6 keyframes instead of 2 clips and 3 images for 15 s. In return, every beat is controlled.

**Main risk:** small differences between keyframes (a window or bush redrawn slightly differently) make the clip between them "morph" those details. Crop-first editing (next section) is what controls this.

### Should close-ups be cropped and upscaled from the master first?

**Yes. Use "edit wide, crop close".**

- **Do every story change on the wide image first:** rain → gutter → sun. Each wide state is an edit of the previous one, and each change is approved once.
- **Make each close keyframe by cropping that approved wide image.** Crop to 9:16, upscale it with a faithful upscaler (low creativity or denoise, so it sharpens rather than redraws), and only then do the small close-up edit (splashes, wet soil, arrows).
- Because the close-up *is* a piece of the wide shot, the house, colours, light and texture match exactly. A push from the wide shot to a crop is a pure zoom path, which video models handle very cleanly.
- The gutter added in the wide shot is the same gutter in the close-up, because it was cropped from that image, not drawn twice.

**Limits:**
- A crop can only make a push-in or pull-out along the same line of sight. It can't produce a new angle (an orbit, or a view from ground level). For a new angle you need a separate edit ("same house, camera lowered to ground level"), which will drift more. Keep new angles rare.
- Crops below about 35% of the frame width get soft even after upscaling. Plan the master so the parts you'll zoom into are reasonably large (rule R10).
- Keep the crop box 9:16 so nothing gets stretched.

---

## Rebuilt plan: the same 15 s gutter video

### Step 0: narration first

Record this before making any image. It's 50 words in 15 s (about 200 words per minute; faster is fine). Then transcribe it and move each keyframe to the real start time of its beat.

| Beat | Time | Narration | Verb that must land on screen |
|---|---|---|---|
| B1 | 0.0–3.0 | "Put a roof on a house, and the rain pours off the edge." | "pours" (about 2.0 s): the drip curtain is falling |
| B2 | 3.0–6.0 | "It hammers the ground right against your walls…" | "hammers" (about 3.4 s): splashes at the wall base |
| B3 | 6.0–9.0 | "…soaks down to your foundation, and cracks it." | "cracks" (about 8.4 s): the crack bursts |
| B4 | 9.0–12.0 | "So you hang a channel along the roof edge to catch it…" | "hang" (about 9.4 s): the gutter slides into place |
| B5 | 12.0–15.0 | "…and a pipe down the corner carries it away from your walls." | "carries" (about 13.3 s): water leaves through the extension, away from the wall |

(A 15 s video can't fit the "Congratulations, you have built a gutter" closer. In a 30 s version, add it as a sixth beat over the sunny wide shot.)

### Step 1: master and wide states (edit wide)

**M, the master (new).** Remake it so the cutaway is at the wall (R9) and the world fills the frame (R10). Image prompt:

> Vertical 9:16 image. Stylised-realistic 3D architectural cutaway diorama, clean premium game-art look, soft daylight, clear blue sky with a few white clouds. A two-storey cream house with a terracotta tile roof, white window frames and a dark front door, seen from an elevated three-quarter front-left view with a wide lens. The house has NO gutters and NO downspouts. The ground directly in front of the house is sliced away along the front wall, so the cut face runs right under the front wall: a thin grass layer, dark topsoil, brown soil with small pebbles, and the grey concrete foundation of the house exposed in cross-section beneath the front wall. Striped green lawn to the sides, flower pots and round shrubs by the wall, a fence and trees behind. The house and cross-section fill about 70% of the frame; the scene continues to the frame edges, with no floating base and no empty background. No people, no text.

**W1, rain.** Edit of M:

> Same image, same camera, same house, same composition; change only the weather. Heavy rain storm: overcast grey sky, softer and slightly dimmer light, thin short diagonal rain streaks across the whole frame, wet shiny roof tiles. Along the ENTIRE front edge of the roof, rainwater falls off the eave as a wide curtain of separate light-blue drops and short broken dashes, landing in a line of small splashes on the ground right against the base of the front wall. The water is tinted light blue. No gutter, no pipes, no solid streams of water.

**W2, gutter in rain.** Edit of W1:

> Same image, same camera, same rain, same house; add only a rain gutter system. A white half-round gutter now runs along the whole front edge of the roof, with a white downspout running down the front-left corner of the house. At its foot, a short white extension pipe leads 1.5 metres out across the lawn onto a small grey splash block. No water falls off the roof edge any more: light-blue water runs inside the gutter toward the corner (white dots show the flow), down the downspout, and out of the extension onto the splash block, far from the wall. The concrete foundation in the cross-section shows one jagged crack.

**W3, gutter in sun.** Edit of W2:

> Same image, same camera, same house, same gutter and downspout; change only the weather. The rain has stopped and the sun is breaking through: bright warm light, blue sky with clouds clearing, wet shiny roof, a few drops on the grass. A last small trickle of light-blue water leaves the extension pipe onto the splash block. The soil in the cross-section next to the wall is light brown and dry. Keep the crack in the foundation.

### Step 2: keyframes (crop close, then edit)

Crop boxes assume a 1080×1920 master; scale them for other sizes. Every crop is 9:16. "Upscale" means a faithful upscale to 1080×1920 before any edit.

| Key | Time | Made from | Framing | What it shows | Edit prompt after cropping |
|---|---|---|---|---|---|
| K1 | 0.0 | W1, crop about 900×1600 centred on the house | Wide. House and cut fill about 75%; the drip curtain spans the eave | Storm, rain pouring off the whole eave | none |
| K2 | 3.0 | W1, crop about 430×770 on the base of the front wall, from window sill height down to just under the grass. Upscale 2.5× | Close. The drip line and wall base fill about 40% | Drops splashing at the wall base | "Same image. The ground right along the base of the wall is soaked: a dark, shiny wet strip with small puddles where light-blue drops splash. Keep everything else identical." |
| K3 | 6.0 | W1, crop about 430×770 on the cut face directly under the front wall, from the grass down to the foundation. Upscale 2.5× | Close cross-section. Soil and foundation fill about 70% | Wet soil column halfway down, foundation still intact | "Same image. Under the wall, a dark wet column of soil reaches from the grass halfway down toward the concrete foundation, darker and shinier than the dry soil around it, with three small white arrows pointing down inside it. The foundation is intact. Keep everything else identical." |
| K4 | 9.0 | W1, crop about 650×1150 on the roof and upper floor. Upscale 1.7× | Medium. The eave spans about 80% of the width | Rain curtain off the eave, no gutter yet | none |
| K5 | 12.0 | W2, crop about 490×870 on the lower front-left corner: the downspout's lower half, the extension and the splash block, plus the cut face below. Upscale 2.2× | Medium-close. The downspout, extension and splash block fill about 40% | Water running down the pipe and out onto the splash block, away from the wall | none (all of it comes from W2) |
| K6 | 15.0 | W3, the same crop box as K1 | Wide, same as K1 | Sun out, gutter working, dry soil | none |

Approve each keyframe before moving on. If an edit changes anything other than what was asked, redo it rather than continuing.

### Step 3: clips (first frame → last frame)

Each clip is 3 s (see adjustment 4 if the model needs longer). Every prompt restates the whole scene on purpose. If p-video accepts a negative prompt, use this one for every clip: *glass tubes, solid water columns, clear transparent water, text, captions, new objects, people, changes to the house, camera shake*.

**Clip 1: first frame K1, last frame K2 (0–3 s)**

> Stylised-realistic 3D architectural cutaway diorama, vertical 9:16. A two-storey cream house with a terracotta tile roof and white windows; the ground in front is cut away along the front wall, showing grass, dark topsoil, brown soil with pebbles and the grey concrete foundation. Heavy rain under an overcast grey sky, thin short diagonal rain streaks, wet shiny roof. Along the whole front edge of the roof, rainwater falls as a wide curtain of separate light-blue drops that splash where they land against the base of the wall. For the first 2.3 seconds the camera drifts slowly closer; in the last 0.7 seconds it pushes quickly down and in to a close view of the base of the front wall, where the drops splash into a dark wet strip. The camera is still drifting slowly at the very end. Same house, same lighting, no text.

**Clip 2: first frame K2, last frame K3 (3–6 s)**

> Stylised-realistic 3D architectural cutaway diorama, vertical 9:16. Close view of the base of a cream house wall in heavy rain: a curtain of separate light-blue drops falls from the roof edge above and splashes hard into the soaked, dark, shiny strip of ground along the wall, with small puddles growing; thin diagonal rain streaks; overcast grey light. Below the grass, the ground is cut away in cross-section: dark topsoil, brown soil with pebbles, grey concrete foundation under the wall. As the drops hit, the soil directly under the wall starts turning darker and shinier. For the first 2.3 seconds the camera drifts slowly; in the last 0.7 seconds it pushes quickly down through the grass line into the soil cross-section under the wall, ending close on the dark wet column of soil with small white arrows pointing down. The camera is still drifting slowly at the very end. No text.

**Clip 3: first frame K3, last frame K4 (6–9 s)**

> Stylised-realistic 3D architectural cutaway diorama, vertical 9:16. Close cross-section of the ground under the front wall of a cream house during heavy rain: grass on top, dark topsoil, brown soil with pebbles, and a grey concrete foundation at the bottom. A dark, shiny wet column of soil grows downward from the grass, with small white arrows moving down inside it, until it reaches the concrete foundation at about 2 seconds. At about 2.3 seconds a jagged crack bursts across the foundation with a small puff of grey dust. The camera holds and drifts slowly. In the last 0.7 seconds it pulls back and rises fast, under one second, up to a view of the terracotta roof and upper floor, where a curtain of light-blue drops still falls off the roof edge in heavy rain. The camera is still drifting slowly at the very end. Same house, same light, no text.

**Clip 4: first frame K4, last frame K5 (9–12 s)**

> Stylised-realistic 3D architectural cutaway diorama, vertical 9:16. Medium view of the terracotta tile roof and upper floor of a cream house with white windows, in heavy rain under an overcast grey sky; a curtain of separate light-blue drops falls off the whole front edge of the roof. At about 0.4 seconds a white half-round rain gutter slides into place along the entire roof edge from left to right; the falling drop curtain stops as the gutter catches the water. Light-blue water runs along inside the gutter toward the left corner, with white dots showing the flow. A white downspout drops into place down the front-left corner. In the last 0.8 seconds the camera follows the water fast down the downspout to the ground, arriving at the bottom of the pipe, where a short white extension carries the water out across the lawn to a grey splash block, away from the wall. The camera is still drifting slowly at the very end. Same house, no text.

**Clip 5: first frame K5, last frame K6 (12–15 s)**

> Stylised-realistic 3D architectural cutaway diorama, vertical 9:16. The lower front-left corner of a cream house with a terracotta roof: a white downspout comes down the corner into a short white extension pipe that carries light-blue water 1.5 metres out across the striped lawn onto a grey splash block, with white dots showing the flow away from the house. Below the grass, the ground is cut away in cross-section: the soil along the wall slowly lightens from dark wet brown to dry light brown, and the crack in the grey concrete foundation stays still. The rain eases and stops, and warm sunlight breaks through, brightening the scene. For the first 1.5 seconds the camera drifts slowly; then it pulls back smoothly to a wide view of the whole house with its new gutter and downspout in sunshine, the cut-away ground in front, and blue sky with clearing clouds. The camera is still drifting slowly at the very end. No text.

### Step 4: assemble

1. Put the clips in order. At each join, delete the first frame of the incoming clip (it's the same image as the last frame of the outgoing clip).
2. If any clip came out longer than its beat, speed it up to fit rather than trimming its end. The end is where the next keyframe and the payoff are.
3. Lay the narration in. Check each verb against the picture: pours, hammers, cracks, hang, carries. Nudge a clip's speed by up to ±10% so its event lands on its word.
4. Add one-word captions: white heavy rounded sans with a dark outline, at about 52% of the height.
5. Add a quiet music bed about 15 dB under the voice.
6. Export 1080×1920 at **24 fps**.
