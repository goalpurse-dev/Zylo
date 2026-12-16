# Seamless cutaway explainers: style and technique breakdown

Source: `video1.mp4` (how a swimming pool works, 66.6 s) and `video2.mp4` (how a toilet works, 70.7 s).
Both are 720×1280, 30 fps, H.264 + AAC stereo.
Method: frames at 1 fps (whole video), 4 fps (whole video) and 8 fps (±1 s around every candidate seam), all looked at by eye. Also ffmpeg scene scores with the caption band masked out, and a faster-whisper transcript with word timings.
Visual evidence: `breakdown.html` (published at https://claude.ai/artifact/QQix2ZP7BT2t9wWYQC9H8T).

## The short version

- **There are no hard cuts at all.** In both videos the camera never stops moving. About every 3–3.5 s it makes a fast move (0.3–0.8 s) to a new viewpoint, and that is where the joins hide.
- **The world never changes.** One cutaway diorama (house, lawn, soil wall, pipes) is on screen from the first frame to the last. The camera only moves around it and into it, so the viewer reads one place and one camera.
- **The camera moves on sentence beats.** Each move starts 0.3–0.5 s before a new sentence ("But…", "So you…", "This is a…"). The edit follows the script.
- **Scene-change scores barely react.** The highest masked score is 0.062 (video 1) and 0.085 (video 2). The one-word captions changing cause more spikes than the joins. Measured, the videos look like one continuous shot.
- **The scripts are one formula.** "If you dig a hole in your yard and…, you have a [thing]. But [problem]. So you [fix]… This is a [term]… Congratulations, you have built a [thing]." Both videos run at about 245 words per minute.

A caution on how they were made: the world is unusually consistent for AI video. The same house, the same window count and the same pipe routes hold for 70 s. Props fade or pop in the way 3D keyframes do. That looks a lot like a 3D render (a game-engine or Blender diorama). If they are AI clips, every clip was made from a frame of the previous clip plus a fixed reference of the diorama. The recipe in section 6 is written for AI generation and builds in that discipline.

---

## 1. Seamless transition techniques

41 transitions were logged (21 in video 1, 20 in video 2). Every one is listed with frames in the breakdown page.

| Rank | Technique | Count | How invisible | What it looks like |
|---|---|---|---|---|
| 1 | **Follow the flow** | 5 (all in video 2) | Best | The camera rides with the thing the voice is talking about: water down a pipe, gas up the vent pipe, the pipe out to the street. The motion is motivated, so the eye follows the water and not the frame. (V2 12.4, 14.6, 16.8, 51.9, 55.6 s) |
| 2 | **Push-in / dive into the cutaway** | 10 | Excellent | A fast push from the wide diorama into a macro of one part: the pool-floor valve, the sand filter, the skimmer wall, the S-bend, the cistern. Often it goes "through" a surface (the floor or the cut wall) so the frame fills with new detail mid-move. (V1 19.2, 32.1, 39.4; V2 21.5, 32.8, 45.7, 64.6 s) |
| 3 | **Pull-out back to wide** | 7 | Excellent | The mirror of 2: once the part has been explained, the camera snaps back out to the full diorama. The wide shot also resets the viewer's sense of place. (V1 24.8, 34.3, 44.4; V2 10.0, 30.4, 41.4 s) |
| 4 | **Arc / tilt / drift to a new angle** | 9 | Very good | A slow orbit or tilt (to top-down for the circulation arrows, up to the roof for the vent). These are calmer than the pushes and sit on the softer sentence starts. (V1 13.2, 30.3, 36.7, 42.3, 50.4, 54.0, 59.6; V2 19.8, 60.0 s) |
| 5 | **In-place morph / state change** | 4 | Good, and it reads as storytelling | The camera holds or drifts while the scene changes: the pit turns into a steel cage, then a concrete shell; the living room turns into a bathroom; groundwater dissolves back to soil. Nobody looks for a cut because something is clearly *meant* to change. (V1 5.9, 7.7, 26.5; V2 8.2 s) |
| 6 | **Light dip (time passing)** | 3 | Good | A quick dim-and-return or dusk grade shows days passing ("after a week in the sun", "one day the hole is full"). (V1 4.1, 27.9; V2 6.9 s) |
| 7 | **Lateral whip / truck** | 1 | Good | A fast sideways move across the yard, from the outhouse into the cutaway house. (V2 7.7 s) |
| — | Fade to black | 2 | n/a | Only at the very end, about 2 s after the last word. |

**Not used at all:** hard cuts, dissolves between two different places, white flashes, zooms through a black gap, match cuts on shape, or blur wipes. The "dark opening fills the frame" trick from your theory never shows up. These videos never need it, because they never leave the diorama.

The order of invisibility, in plain terms: a join is invisible when (a) the camera is already moving, (b) the move is motivated by what the voice says, and (c) the world on both sides is the same. All three are true at almost every join here.

## 2. Camera language

- **Always moving.** No locked-off frames. Between fast moves the camera drifts slowly, either a gentle push-in or a slight orbit. That drift is what makes a fast move feel like a speed change instead of a cut.
- **Two speeds.** A slow drift while a sentence is explained (about 3 s), then a fast move (0.3–0.8 s) on the next sentence. The fast moves ease in and ease out. There is no whip blur, just quick and smooth.
- **Home position.** An elevated three-quarter view of the whole diorama (house at the top, lawn in the middle, soil cross-section at the bottom). The camera keeps coming back to it: wide → into a detail → back out to wide.
- **Lens feel.** Wide (about a 24–35 mm look) for the diorama shots, then close-up "macro" cross-sections of parts (the valve, the S-bend, the tank). The perspective stays gentle with no fisheye.
- **Direction of travel.** Mostly *down and in*: from the house and lawn down into the ground and pipes. Sometimes *along* a pipe, and *up* only when the story goes up (the gas and the vent through the roof).
- **Framing for 9:16.** The subject sits in the middle band. The top quarter is house and sky, the bottom third is soil. The caption sits at about 52% of the height, so the middle of the frame is kept clear of key details at the moment a word shows.

## 3. Visual style

- **Look:** clean, stylised-realistic 3D. Think architectural visualisation or a premium mobile-game diorama. It is not photoreal and not cartoon.
- **The cutaway:** the ground is sliced open like a cake. There is a tall brown soil wall with chiselled rock texture, a grey concrete slab where there is a floor, and houses with the front wall and half the roof removed. Interiors are simple: a white tiled bathroom with a blue trim line and a checkered floor.
- **Setting:** a sunny suburban back yard. Striped mown lawn, a two-storey house with a terracotta roof and blue shutters, round trees, a fence and neighbouring houses. It is the same house the whole time.
- **Lighting:** bright soft daylight, light shadows, clear blue sky with puffy clouds. Night or dusk only appears as a brief time-passing dip.
- **Colour:** saturated but clean. Green grass, warm brown soil, cyan water, white plastic pipes, red accents on key parts (the valve cap, the flapper).
- **Water and pipes:** pipes are white or translucent. Water inside is a transparent cyan volume, and white dots or bubbles moving through it show the flow direction.
- **Explainer overlays, inside the 3D world:** big white arrows (water pushing up, flow direction), chevron rings for circulation, glowing yellow-green blobs for sewer gas, yellow squiggles for smell, green particles for germs. These are the "glowing" elements. There are no labels or text callouts in the scene.
- **Props appear by fading or popping in:** the pump, the umbrella, the swimmers. The world builds up step by step as the story goes on.
- **Detail level:** medium. Every object is readable at phone size and nothing is busy. One mechanism is in focus at a time.

## 4. Structure and pacing

Both videos use the same template almost word for word:

1. **Hook (0–3.5 s):** "If you dig a hole in your yard and [do the most naive thing], you have a [thing]." The picture is the naive version: a dug hole filled with water, a shed over a hole. The hook is the absurd-but-true starting point.
2. **Problem → fix chain (about 6–8 rounds, about 50 s):** "But [it fails in this way]. So you [add this part]." Each round adds one real component: steel and concrete, the hydrostatic valve, the pump and sand filter, the skimmer and drain, chlorine. Or: the pipe, the bucket of water, the S-bend trap, the siphon, the tank and float, the vent.
3. **Naming beats:** "This is a hydrostatic valve." / "This is a trap." / "This is a siphon." The viewer gets the real term after already understanding why it exists.
4. **Myth-bust payoff (near the end):** "And that strong pool smell is not the chlorine, it is chlorine that has already met somebody's sweat." / "That pipe sticking out of your roof is not a chimney, it is how your toilet breathes." This is the most shareable line.
5. **Closer:** "Add [two or three finishing touches]. Congratulations, you have built a [thing]." The picture shows the finished, lived-in version (a pool party, a finished bathroom), then fades to black about 2 s later.

**The journey:** outside (wide) → build it up → dive into each mechanism → back out → final hero wide shot → fade. Each fix gets one beat of about 3 s; each mechanism close-up lasts 3–6 s.

**Length:** 66–71 s, with about 20 visual beats per video.

## 5. Text, captions and audio

- **Captions:** one word at a time, centred at about 52% of the screen height. They are white, in a heavy rounded sans (Nunito Black / Fredoka style) with a soft dark outline or shadow, timed to each spoken word, with no highlight colour. There is no other on-screen text: no title card, no labels, no end card.
- **Voiceover:** one narrator, dry and matter-of-fact, very fast (about 245 words per minute: 262 words in 64 s, and 274 words in 68 s). The sentences are short, with almost no pauses (0.2–0.5 s between sentences). It is written in the second person ("you dig", "you add"), so the viewer is the one building the thing.
- **Music and sound:** there is a quiet background bed about 15 dB under the voice that keeps going after the voice ends. I could only measure the levels, not listen, so I can't say whether it is music, ambience or sound effects. Worth a listen on your side.

## 6. The recipe for Zyvo

### Your theory, checked

> Each clip's LAST frame becomes the reference image / first frame of the next clip, and every clip starts and ends on a "transition anchor" (camera entering an opening, surface filling the frame).

- **Last frame → first frame of the next clip: confirmed.** This is the method that fits what we see. It is the only AI method that would keep the camera position continuous across a join.
- **"Anchor = entering an opening / surface fills the frame": needs correcting.** These videos never use a frame-filling surface. Their anchor is a **clean, sharp frame of the same diorama from a known viewpoint**. Hiding the join takes two things together:
  1. **Same world, same light on both sides.** Pass a fixed "master diorama" image into every clip as a style and identity reference, not only the last frame, so the house, colours and soil texture never drift.
  2. **The camera is moving through the join.** End each clip *while the camera is still drifting slowly* (not frozen). Start the next clip's prompt with *the same drift, in the same direction*, and then the next action. A frozen last frame followed by a sudden new move is what makes AI joins visible.
- **Put the fast moves inside clips, not across joins.** A clip generator renders a fast push or pull smoothly inside one clip. The join is the risky moment, so put it in a calm drift, then make the fast move a second or two later inside the new clip.

### Clip plan

- Target 30–60 s. Use **8 s clips that each hold two beats**: beat A (drift plus action, about 4 s) → fast move → beat B (arrive and drift, about 4 s). That gives 4–7 joins per video instead of 20. Use 4 s clips for single beats or the hook, and 12 s clips for one long continuous follow-the-flow move.
- Every clip prompt restates in full: the diorama (house, yard, cutaway soil, materials), the lighting and grade, the camera position at the start, the camera move, the action, the overlay elements, and "9:16, no text". Never write "same as before".
- **Clip 1** starts from a generated master still: the wide diorama at the home angle.
- **For each later clip:** export the **last frame** of the previous clip (the final frame at full resolution, not a thumbnail) and upload it as the start or reference image. Upload the master diorama still as a second reference if the model takes two.
- **Joins:** clip N's prompt ends with "camera slowly drifting [direction], [state of the scene]". Clip N+1's prompt starts with "Continuing the slow [direction] drift from [same viewpoint and state]…".
- **Transitions to use, in order of preference:** follow the flow → push into a cutaway part → pull back to wide → slow arc → in-place state change → light dip for time passing.
- **Overlays** (arrows, flow dots, glowing gas, stink lines) are part of the clip prompt, so they belong to the 3D world. No 2D graphics on top.
- **Post:** stitch the clips with no transition (a straight join, or a 2–4 frame cross-fade only if a join pops). Add one-word captions centred at about 52% height. Add the voiceover (about 240 words per minute for the native pace; 190–210 is safer for TTS) and a quiet music bed about 15 dB under the voice. End with a 1.5–2 s fade to black.

### Script template

```
HOOK:     If you [naive first step], you have a [thing].
ROUND x6: But [concrete failure the viewer can picture]. So you [add one real part].
NAME x2-3: This is a [real term].
PAYOFF:   And that [familiar thing people misread] is not [what they think], it is [the real reason].
CLOSE:    Add [2-3 finishing touches]. Congratulations, you have built a [thing].
```

One visual beat per sentence. Each "So you…" is a push into the new part, and each "This is a…" is a hold or pull-out.

## 7. Expansion: bigger topics for the same format

Ranked by viral potential × how well the subject suits a continuous cutaway fly-through. Every one has a natural "naive start → problem → fix" chain and a myth-bust ending.

| # | Topic | Viral | Fly-through fit | The "naive start" hook | Myth-bust ending idea |
|---|---|---|---|---|---|
| 1 | **How a skyscraper stands up** | ★★★★★ | ★★★★★ | "If you stack bricks really high, you have a tower…" | The swaying tuned-mass damper ball at the top |
| 2 | **How a city's water reaches your tap** | ★★★★★ | ★★★★★ | "If you dig a well in your yard…" | The water tower is there for pressure: gravity pushes water up to your shower |
| 3 | **How a car engine works** | ★★★★★ | ★★★★ | "If you light fuel in a can, you get a bang…" | The "vroom" is the exhaust, not the engine |
| 4 | **How a cruise ship floats and runs** | ★★★★★ | ★★★★ | "If you put a steel box on water, it sinks…" | Most of the ship is under the waterline |
| 5 | **How a sewer system / treatment plant works** | ★★★★ | ★★★★★ | Direct sequel to video 2: "Where does it go after the toilet?" | The smell of a plant is the clean part working |
| 6 | **How a subway / metro tunnel is built** | ★★★★ | ★★★★★ | "If you dig a tunnel under a city, the buildings fall in…" | Some tunnel-boring machines are left buried where they stop |
| 7 | **How an airplane works** | ★★★★★ | ★★★ | "If you strap wings to a tube…" | The wings bend metres up in flight |
| 8 | **How a dam / hydroelectric plant works** | ★★★★ | ★★★★★ | "If you block a river with dirt…" | The curve faces the water on purpose |
| 9 | **How an elevator works** | ★★★★ | ★★★★★ | "If you pull a box up with a rope…" | The counterweight does most of the lifting |
| 10 | **How a nuclear power plant works** | ★★★★ | ★★★★ | "If you boil water to spin a fan…" | The big towers are only steam, not smoke |
| 11 | **How a fridge / air conditioner works** | ★★★★ | ★★★ | "If you put ice in a box…" | A fridge pumps heat out; it doesn't make cold |
| 12 | **How a submarine dives and surfaces** | ★★★★ | ★★★★ | "If you seal a boat and sink it…" | It sinks by letting water *in* on purpose |
| 13 | **How a factory makes [cans / chocolate / crisps]** | ★★★★ | ★★★★ | "If you melt aluminium in a pot…" | A surprising scale fact (e.g. cans per minute) |
| 14 | **How a stadium is built (retractable roof)** | ★★★ | ★★★★ | "If you put a roof on a football pitch, the grass dies…" | The grass is rolled outside to get sun |
| 15 | **How a volcano / geyser works** | ★★★★ | ★★★★ | "If you heat water underground…" | Natural cutaway; easy to make spectacular |

Notes:
- Topics 1, 2, 5, 6, 8 and 9 have the best fit: one fixed structure with an obvious inside to dive into and a flow (water, people, load) for the camera to follow.
- 3, 7 and 11 are more mechanical and less diorama-like. They are harder to keep in one continuous world, but have huge audiences.
- Keep house topics as the core series (heating, electricity from the street to the socket, the foundation, the septic tank, the water heater, the roof gutter). They are proven and cheap to produce, and the expansion topics are bigger "event" videos.
