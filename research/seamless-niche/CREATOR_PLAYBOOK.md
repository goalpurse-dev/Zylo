# Creator playbook: the "you built it" cutaway explainer account

Private research. 13 videos from one account (under a week old, 15M+ views in total). Patterns only: never reuse their footage, scripts or exact lines.

Files in `research/seamless-niche/` (the names give the views; there were no posting dates in the names). The catalog table with every measure is at the top of `breakdown.html` (https://claude.ai/artifact/QQix2ZP7BT2t9wWYQC9H8T).

**Method:** for each video, 1 fps frames (all looked at), ffmpeg scene scores, a faster-whisper transcript with word times, the voice split from the background with demucs (htdemucs), loudness measured on each part, a spectrogram of the background, and a detector for the recurring two-tone chime. The planned sound-event model (PANNs) couldn't run: Windows Application Control blocks one of scipy's DLLs on this laptop, and I didn't work around it. Sound types below therefore come from spectrograms and loudness, not from a classifier. I couldn't listen to anything.

**One big caution:** with 13 videos and no posting dates, view counts mix quality with *age*. Video 1 (pool, 9.4M) and video 2 (toilet, 4.4M) are 720p/30 fps like video 9 (well). The other ten are 1080p/60 fps, so these three are probably the earliest posts and have had longest to collect views. Treat every "top vs bottom" finding as a strong hint, not proof.

---

## 1. What the top videos have that the weak ones don't

| Group | Videos | Views |
|---|---|---|
| Top | pool, toilet, road, septic, roof | 2.1M–9.4M |
| Middle | fireplace, AC, shower, well, washer | 0.67M–1.6M |
| Bottom | fridge, dishwasher, stove | 107k–220k |

**What does NOT separate them.** The script machine is identical in every video:
- 257–295 words, 61–75 s long, 237–260 words per minute
- hook ends at 3.1–5.4 s
- 4–7 "But…" loops and 4–7 "So you…" fixes
- 2–4 naming lines ("This is a ___")
- every one ends on "Congratulations, you have built a ___"
- the closing myth-bust ("X is not Y, it is Z") appears in good and bad videos alike

Overlay share doesn't predict views either: fireplace and AC have the most (about 70%) and sit in the middle.

**What does separate them, strongest first:**

1. **Topic type: outdoor or structural with dirt and pipes vs a kitchen appliance.**
   - All five top videos are things built *into the yard or the house itself*: a pool, a toilet with its sewer pipe, a road, a septic tank, a roof. The frame always shows the lawn, the house and a big **soil cross-section**.
   - All three bottom videos are *appliances in a kitchen*: fridge, dishwasher, stove. Most of their frames are a white kitchen box with small valves.
   - Washer (670k) is the best appliance, and it still sits on a soil cut.
   - A soil cut and a whole-system scale look like the strongest single signal.
2. **How early the first concrete surprise lands.**
   - Top five: the pool floats out at 15.9 s, the septic "mess sorts itself" at 11.9 s, the road's mud-to-axles and stones-like-marbles at 3.8/9.1 s, the toilet's "it stinks, the flies love it, the hole is full" at 4.1 s, the roof's snow weighing six cars at 33.9 s.
   - Bottom three: the stove's first real surprise is at **47.7 s**, the dishwasher's at **60.3 s** (its 34 s line is a joke, not a fact), and the fridge's at **54.2 s**.
   - The fridge has a fact at 16.4 s, but "ice in sawdust lasts all summer" is mild.
   - **Rule of thumb from the account: something gross, dangerous or physically big by about 15 s, and a real "huh" fact by 35 s.**
3. **The number of concrete surprises.** Top videos have 3–4 spread through the video (beginning, middle, end). The bottom have 1–2, bunched at the end.
4. **Physical failure you can see.** Top videos show things *going wrong* in a big way:
   - the empty pool rising out of the ground
   - wheels sinking into mud
   - frost lifting a road
   - a roof sagging under snow
   - sewage soaking toward a well

   The bottom videos' failures are small and abstract (grease smearing, a flame going yellow, a dish rack).
5. **A topic that repeats one already posted does worse.** The fridge (220k) re-explains the same boil-and-compress loop as the AC (1.3M), even the line "so you make your own cold". Viewers have seen it.
6. **Shorter sentences.**
   - Top five average 14.7–19.6 words per sentence.
   - The dishwasher averages **26.7** (one run-on chain), and the stove 23.3.
   - The pace in words per minute is the same everywhere, but long chains with no full stops lose the "But… / So you…" rhythm.
7. **Life and stakes in the scene.** The road has traffic all the way through and the septic video brings in a pump truck. The pool ends with swimmers. Appliance videos have no people, vehicles or weather.
8. **Hook wording.**
   - Every hook is "If you [one naive action], you have a [thing]." The best ones are a single absurd-but-true step that almost works: dig a hole and fill it with water; scrape the grass and drive on it; run every drain to a hole in the yard.
   - Weak hooks describe the job the machine replaces ("scrub every plate by hand, you have a dishwasher"; "stir it with a stick, you have a washing machine"), so the joke is that *you* are the machine. That's a weaker image than an object you can picture.
9. **Ending:** no difference. All end on "Congratulations" over a wide pull-back of the finished thing. In the oldest three a 2.2–2.7 s hold follows the last word; in the newer ones it's 0.6 s. Several end on a small sign or "follow" card built into the scene.

## 2. The script formula

```
HOOK (0-4 s)     If you [one naive physical action], you have a [thing].
                 (Optional, used in the well/fridge: "because [the real reason it almost works]".)
LOOP x4-6        But [a failure you can see: it floods, it stinks, it sinks, it explodes].
                 So you [add one real part, described physically, no jargon].
                 This is a [real term].          <- 2-4 times, on the most important parts
MYTH-BUST        And that [thing everyone knows] is not [what they think]. It is [the mechanism].
(about 55-60 s)  (7 of 13 videos; it is the most quotable line)
FINISH           Add [two or three finishing touches].
                 Congratulations, you have built a [thing].
```

**Numbers to hit:**
- 255–295 words, about 240 words a minute, 60–72 s
- sentences averaging 15–19 words (with no run-on chains past 30)
- 4–6 "But" loops
- 2–4 "This is a…" lines

**Rules for the surprise facts** (from what the account does, and what its winners do more of):
- **Three or four per video:** one by about 15 s, one in the middle (25–40 s), and the myth-bust near the end (50–60 s).
- **Make each one physical and concrete, ideally with a number:** "weighs as much as six cars", "one truck does the damage of almost 10,000 cars", "air can only push it 33 feet", "50 pounds of concrete", "boils at 40 below".
- **Put the number on screen as a big text card**, built into the scene: "= 6 CARS", "= 9,600 CARS", "33 ft", "50 lb", "YEAR 2 / YEAR 4", temperatures in °F. Comparison cards ("= 6 CARS", RPM) are bold yellow; unit and time cards ("33 ft", "50 lb", "YEAR 2") are white. This is the only on-screen text apart from the captions.
- **Use the myth-bust shape**, "That [familiar thing] is not [assumption], it is [mechanism]". It works best on something the viewer has seen or heard in real life: the roof vent, the pool smell, the gurgle, the rotten-egg gas smell, icicles, the AC drip, the dishwasher cap.
- **Gross, dangerous or funny beats count as surprises.** Examples: it stinks; a sealed tank of boiling water is a bomb; "you will only forget to open it once"; "you never have to rinse your plates first, but you will anyway".
- **Never re-explain a mechanism the account has already explained**, such as the compressor cycle or the S-bend trap. A nod back ("the same floating ball as in your toilet") is fine and even liked.

## 3. The sound recipe

Measured on all 13 after splitting the voice from everything else (demucs). I couldn't listen, so the kinds of sound come from spectrograms.

**Recipe:**

| Layer | What it is | Level vs the voice |
|---|---|---|
| Voice | One dry, close narrator, about 240 words per minute, no reverb. Pauses only at sentence ends (4–15 gaps over 0.35 s per video). | about −21 dB (median loudness of speech) |
| Bed | **No music.** No beat, no melody, no chords in any of the 13. There's a steady low tone or room hum running under the whole video, plus outdoor ambience (birdsong-like chirps at 4–8 kHz) whenever the shot is outside. | 16–34 dB under the voice (median about 23 dB) |
| Event sounds | Sounds that belong to what's on screen: rain hiss while it rains, engine rumble when the trucks drive, a roaring flame, rushing water, a humming motor. These are broadband blocks that start and stop with the on-screen event, sometimes reaching the voice's level for a second. | 10–25 dB under the voice, louder in gaps |
| The chime | A short two-tone "ding" (two steady tones around 1.2–2.6 kHz together). It plays on **32 of the 42 "This is a ___" naming lines (76%)**, within about a second, and also on most number cards and on "Congratulations". 2–10 per video. | clearly audible, about 20 dB under the voice |

**What I checked and didn't find:**
- **No whoosh on every camera move.** The background's sudden hits are only slightly more likely near a fast camera move than chance would give (19% vs 16% on average). Sound follows the *event* (a splash, an engine, a flame), not the camera.
- **No sound effect for each new part appearing.** Hits are no more frequent near the "So you…" lines than chance. The cue for new information is the chime on the *name*, not a sound when the part appears.
- **Loudness doesn't track views.** The pool (34 dB under the voice) and the road and roof (16 dB under) are all top videos. The newer videos simply have louder, busier event sound than the oldest ones.

**For Zyvo:**
- Keep the generated clips silent (as now).
- Add the voice at full level.
- Put a quiet ambient bed about 25 dB under it: an outdoor or room tone, not music.
- Add event sounds from a small fixed library (rain, water rush, drip, engine, flame, motor hum, crack), placed by the beat plan's action and 10–20 dB under the voice.
- Play one chime on every "This is a…" word, every number card and "Congratulations".
- No whooshes.

## 3b. Openings and settings (from the newer videos, 2026-10-22; ANIMATION_STUDY.md section 6)

- **Open close on the hook object, not on the house.** The first frame shows the naive thing the hook names (the hole, the bucket, the window, the stair blocks), at medium-close range. Push in during the hook line. Show the wide view of the finished build last.
- **Give each topic its own setting.** Home topics use the yard and the house's rooms (a room interior, the attic, under the floor). Non-home topics use their own world: a forecourt, a building interior. Keep a familiar outdoor or home element in the frame where it fits; the bare building-interior video did worst.
- **Move between 1-3 worlds with camera moves through walls or floors.** His hits never cut. His newer, lower-view videos do (8-16 hard cuts each, see 3c), so we keep the one continuous shot.
- **Frame tight.** Most shots are close on the part being explained, and a flat labelled diagram is fine for a mechanism. No shot shows mostly empty ground or sky.
- **Label parts with short caps cards** next to them (AIR HOLE, SPRING, COMB, LEAK!), in addition to the number cards.
- **Myth-bust props** (a flag, a book, a newspaper) appear next to the main action, inside the shot, never off on an empty lawn.

## 3c. His traffic light vs ours (2026-10-25; ANIMATION_STUDY.md section 7)

Our traffic light is the planner's pre-gate draft (no voice and no preview check yet), so some of its faults would have been repaired. The ranking is by what a viewer notices first.

| # | Difference | His | Ours | Fix | Cost | Helps |
|---|---|---|---|---|---|---|
| 1 | **Is the thing recognisable?** | The whole signal head on its mast arm, the open cabinet, the car on the loop: always the whole object, in its place | A green pole against a shop wall; the lamp head cut off by the frame edge in 7 of 13 frames | A shot never crops the compact thing its sentence is about: the camera steps back and recentres until it is whole (long low things like a creek or a road may still run out of frame) | Free | All topics. **Built** (director.js fitWhole) |
| 2 | **Where you look from** | Along and across the road at street level: lanes, the stop line, the crosswalk and cars all read as a crossing | Across the sidewalk at a shop facade a few metres behind the pole; the road is behind the camera | Street settings aim along the street, with the road in the frame; the facades become a backdrop down the street | Free | Every street topic (traffic light, hydrant, ATM, vending machine, car wash) |
| 3 | **Loudness** | -15.9 LUFS, dense | -24.7 LUFS, about 9 dB quieter | Master the finished mix to -16 LUFS with a -1 dBTP limiter | Free | All topics. **Built** (audio.mjs MASTER) |
| 4 | **The system works on its words** | The lights switch on "yellow" and "all red", cars stop and go, the fire truck's road turns green, the countdown ticks | The light pops in; little else happens | Kit verbs for running states (signal phases, a car stopping and pulling away, a counter ticking) the planner can put on words | Free (code), but a new planner use needs a paid check | Machine topics |
| 5 | **A ground cut where nothing is underground** | No cut; the hidden loop drawn as a glowing outline on the road | A soil block under the street; the ending pulls back to a diorama on dirt | Above-ground topics: a shallow cut or none, with hidden parts drawn as outlines | Free | Street and building topics. Changes the house look, so it's the owner's call |
| 6 | **Name and state labels** | INDUCTIVE LOOP on the naming line; BAD WIRE, ONLY WATCHES, 3 TO 6 SECONDS | Number cards only | The naming line's name as a small teal caps card (built). State labels need the planner to write them (later; paid to test) | Free | All topics. **Name label built** (compile.mjs nameCards) |
| 7 | **A sound bed** | Continuous engine and road rumble under the voice, hits on changes | Silence between a few library effects | A quiet ambience per setting (street traffic, room tone, yard birds) under the whole video | About $0.02-0.05 once per setting to generate the ambiences (ElevenLabs sound effects), then free | All topics |
| 8 | **Time of day on the words** | A night version for "at three in the morning" | Always day | A night look the planner can put on a time-of-day line | Free (code) | Topics with a time-of-day line |
| 9 | **Vehicles and props at real scale** | Detailed pickups and a fire truck that drive through | A toy car, parked in the dig pit for the loop line | Real-scale CC0 vehicles; cars on the road, never in a dig | Free (CC0 models) | Street topics |
| 10 | **Ending** | The working crossing from down the road, a car driving off | A pull-back to the whole diorama on its soil block | Above-ground topics end on the system working, then the end card | Free | Street topics |
| 11 | **Hard cuts** | 16 cuts, on "But" and "So" | One continuous shot | **Keep ours.** His hits never cut; cuts appear only in his newer, lower-view videos | — | — |
| 12 | **Length** | 66 s, 260 words, 8 problems | 30 s, about 100 words, 3 problems | Our 60 s option is his length. No change | — | — |

Same in both: one-word captions mid-frame, the "If you… / But… / So you… / This is… / Add… / Congratulations" machine, and a sentence pause of about 0.3-0.6 s.

## 4. Twenty new topics, ranked

None of these are topics the account has done. Each fits the formula: a naive start, visible failures, real parts, and a strong surprise. The ranking follows section 1: outdoor or structural scale with a soil cut first, then a dramatic failure, then how strong the surprise is. **Fact-check every surprise in the planner before use.** They're well known, but numbers vary by source.

| # | Topic | Hook ("If you…, you have a…") | The surprise fact |
|---|---|---|---|
| 1 | Dam | pile dirt across a river → a dam | Hoover Dam's concrete was estimated to need about 125 years to cool on its own, so cold-water pipes were run through it |
| 2 | Skyscraper | stack floors on top of each other → a tower | Taipei 101 hangs a ball of about 660 tonnes near the top to stop the building swaying |
| 3 | Sewage treatment plant (sequel to toilet and septic) | run every town's pipes to one pond → a sewage plant | Bacteria do the cleaning, and the treated water goes back into the river that towns downstream drink from |
| 4 | Tunnel under a river | dig under the river → a tunnel | Early underwater tunnel workers breathed compressed air to hold the water back, and many got the bends coming up |
| 5 | Electricity to your outlet | run a wire from a spinning magnet to your house → electricity | The grid stores almost nothing: the power you are using now was made less than a second ago |
| 6 | Landfill | dig a pit and throw your trash in → a landfill | Sealed landfills barely rot: diggers have found decades-old newspapers still readable |
| 7 | Ice rink | flood a floor in winter → an ice rink | Rink ice is only about an inch thick, and the white is paint under the ice |
| 8 | Fire sprinklers | hang a hose from the ceiling → a sprinkler | Each head opens on its own when its little glass bulb bursts from heat; they don't all go off like in the movies |
| 9 | Elevator | pull a box up with a rope → an elevator | A counterweight does most of the lifting, and if the cable breaks, brakes grab the rails |
| 10 | Suspension bridge | lay a log over a river → a bridge | The Golden Gate's two main cables hold about 80,000 miles of wire |
| 11 | House foundation | set the house on the dirt → a foundation | Concrete doesn't dry, it cures: it needs water to harden, which is why builders keep it wet |
| 12 | Lightning rod | stick a metal pole on the roof → a lightning rod | It doesn't attract lightning, it gives the strike a safe path to the ground |
| 13 | Car engine | light fuel in a can → an engine | Most of the fuel's energy leaves as heat, not motion: only about a quarter to a third moves the car |
| 14 | Nuclear power plant | boil water with hot rocks → a power plant | The giant towers are only releasing water vapour, not smoke |
| 15 | Airplane toilet (toilet sequel) | put your toilet in a plane → an airplane toilet | It barely uses water: the flush is a vacuum sucking the bowl empty |
| 16 | Car brakes | press a stick against the wheel → brakes | Brakes turn speed into heat: a hard stop from highway speed makes the discs hot enough to glow on race cars |
| 17 | Revolving door | cut a hole in a skyscraper wall → a door | In tall buildings warm air rushes up and out (the stack effect), so a normal door can be hard to open |
| 18 | Lighthouse | light a fire on a cliff → a lighthouse | One lamp is seen miles out at sea because a ring of glass prisms bends all its light into one beam |
| 19 | Smoke detector | put a person on night watch → a smoke alarm | Many alarms hold a tiny speck of radioactive americium that makes the air conduct |
| 20 | Microwave oven | put food next to a radio tower → a microwave | The holes in the door's metal mesh are smaller than the waves, so they can't get out |

Topics 13–20 are more mechanical and less "yard plus dirt", which the account's numbers say is weaker. Use them later, or give them an outdoor or structural frame (a car on a cut-away road, a plane on a runway).

---

## 5. Pipeline changes, ranked by impact (not built yet)

This combines the playbook with the three changes from test 2. The impact is my estimate.

1. **Topic and surprise engine in the planner.**
   - Planner rules:
     - favour structural or outdoor topics with a soil cut and a whole-system view
     - 3–4 concrete surprises: the first by about 15 s, one at 25–40 s, and a myth-bust ("X is not Y, it is Z") near the end
     - every surprise checked as a fact, ideally with a number
     - a used-ideas log so no mechanism is explained twice
   - The topic box suggests these first.
   - This is what most separates 9.4M from 107k.
2. **Script critic plus a vision check before anything is paid for** (test 2, change 1).
   - **Script checks:**
     - sentences of 15–19 words, none over 30
     - 4–6 "But" loops
     - 2–4 "This is a…" lines
     - beats at least 2.5 s
     - no two beats with the same framing
     - every part that appears is named
     - the end state calm and the problem gone
     - the hook is one physical action, not "doing the machine's job by hand"
   - **Image check:** after the wide images, one vision call checks each against the plan (for example "the gutter runs along the level eave", "nothing is still pouring"). A failure triggers an automatic regenerate before the approval screen.
3. **"Appears on its word"** (test 2, change 2). A beat that names a new part must start from an image without it and end on one with it. Falling water and other actions continue for the whole clip they belong to. The engine refuses plans that break this.
4. **The 30 s option becomes the main length, and 60 s is added.** Every video on the account is 61–75 s with 4–6 loops. Fifteen seconds only fits one loop and no myth-bust; at 30 s we fit 2 loops and 1–2 surprises. A 60 s run costs about $2.40 of API.
5. **No big jumps inside one clip** (test 2, change 3). When two keyframes show different parts of the scene, route the move through a wider frame (two clips) or give it at least 1.2 s. The planner marks the distance; the engine splits the clip.
6. **The sound recipe:**
   - a quiet ambient bed about 25 dB under the voice
   - event sounds from a small library, placed by each beat's action
   - **a chime on every "This is a…", number card and "Congratulations"**
   - no music, no whooshes

   It's cheap to build in the stitch; the sound files are a one-off.
7. **Number cards.** Big bold text (yellow for "= …" comparisons, white for units and times) built into the scene for the surprise number ("= 6 CARS", "33 ft"), timed to the word in the stitch, the way the account does. This is the only on-screen text besides captions.
8. **Life and stakes.** Allow the planner one moving "life" element per video where it fits (a truck, a car, a swimmer), plus weather or time changes ("YEAR 2" style cards) as their own beats.
