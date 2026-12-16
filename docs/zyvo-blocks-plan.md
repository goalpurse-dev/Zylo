# Zyvo Blocks: plan + estimate

Our own Blender toolkit for In This Town. It replaces the creator's roblox-story-kit, which the live worker uses today.
Status: PLAN ONLY (2026-11-17). Nothing is built, nothing is deployed.

## 0. Clean-room rules (how we keep it ours)

- No file from the kit is opened, read, copied or pasted. That covers `reference/blocky-worlds/roblox-story-kit/`: `rbx/`, `shots.py`, `tools/`, `assets/`, `sfx/`, `SKILL.md`, `PLAYBOOK.md` and the worked examples.
- Zyvo Blocks is written only from this plan's spec and from **our** files. It gets its own names, its own module layout and its own shot format. It does not mirror the kit's function names or signatures.
- **Proposed guard:** a deny rule for the kit folder in `.claude/settings.local.json`, so no agent can read it by accident. I'll add it on your OK.
- **Honest caveat:** I wrote the current glue with the kit in view. `director.mjs` puts the kit's guide and examples into its prompt, and `kitmap.py` reads the kit's source. That isn't a clean room in the strict legal sense. For the cleanest record, phases A and B can be built by a **fresh agent** that gets only this spec and our own files. I recommend that, at no extra money cost.
- When Zyvo Blocks is live (phase D), the kit leaves the image, the worker and `BLOCKY_WORLDS_KIT_DIR`. The local copy in `reference/` can then be deleted on your say.

## 1. What we keep, what we rewrite

I checked by searching our own files for the kit's names (`rbx`, `shotkit`, `shots.py`, `tools/`, the kit path). I didn't open any kit file.

### Ours, kept as they are (no kit imports)

| What | Where |
|---|---|
| Writer, story shape, beat sheet, topic, opener, safety, anti-copy | `supabase/functions/_shared/blockyWorlds/*` (script.js, storyShape.js, beatSheet.js, topic.js, opener.js, safety.js, antiCopy.js …) |
| Location library + dress options (data) | `_shared/blockyWorlds/locations.js` (re-exported by `blenderKit/worlds/locations.mjs`) |
| Scene plan, place builds | `_shared/blockyWorlds/scenePlan.js`, `placeBuilds.js` |
| CC0 asset catalog (33 packs, all CC0: Kenney, Quaternius …) | `blenderKit/assets/catalog.py`, `catalog.json`, `build_assets.py` |
| Sandbox layers | `boot.py`, `netblock.py` |
| Contact sheets, still sheets | `contact.py`, `worlds/sheet.py` |
| RunPod + worker plumbing | `rp.mjs`, `setup.mjs`, `cleanup.mjs`, `progress.mjs`, `trim.mjs`, `speakers.mjs`, `notes.mjs`, `approve.mjs`, `library.mjs`, `workerSteps.mjs` |
| Audio mix at -14 LUFS, captions | `engine/audio/mix.mjs`, `engine/dev/capsTimeline.mjs` (three.js engine, ours) |
| Our blocky face and character designs (three.js, as a design reference only) | `engine/page/simple/faces.js`, `people.js` |
| Ban list (it names the kit's examples so our stories never copy them) | `_shared/blockyWorlds/bans.js` |
| Milo rules (text) | the MILO_RULES block in `director.mjs`, moved into its own file |

### Rewrite (they import the kit, call its API, or depend on its files)

| File | Why | What replaces it |
|---|---|---|
| `blenderKit/director.mjs` | Its prompt holds the kit's guide, its toolkit map and its 2 examples; its fixed header says `from shotkit import *`, `from rbx import story` | A director prompt with the Zyvo Blocks API docs, **our own** worked example (made in phase B) and the Milo rules |
| `blenderKit/kitmap.py` | Generates a map from the kit's source | Deleted; our API docs are written by hand |
| `blenderKit/shotcheck.py` | Its allowlist is the kit's modules | Checks against our shot format (JSON) and our prop-code allowlist |
| `blenderKit/plan.mjs` | Parses the kit's shot registration and frame formula | Shots come straight from our JSON shot list (word index → frame, our own formula) |
| `blenderKit/handler.py` | Runs the kit's `render.py` / `finish.py`, links `rbx/` and `tools/` | Runs `zyvo_blocks` render; finish is ours |
| `blenderKit/finishx.py`, `music.mjs` | A step after the kit's finish.py / mix.py | One finish of our own: voice + music + sfx, -14 LUFS, coloured captions |
| `blenderKit/buildContext.mjs`, `Dockerfile`, `dispatch.mjs`, `reshoot.mjs` | Copy or point at the kit folder | Same jobs with `zyvo_blocks/` |
| `blenderKit/worlds/worlds.py` (1,896 lines, 84 functions) | Our world designs, but built on the kit's shape and material calls (`box` ×211, `cyl` ×73, `sphere`, `text`, `light`, `pose` …) | **Ported** to the Zyvo Blocks API. The designs and tested camera spots stay; only the calls change |
| `blenderKit/actions/actions.py` | Same: our action moments on the kit's calls | Ported |
| `blenderKit/worlds/stills.mjs`, `motion.mjs` | Write the kit's header | Our header |
| `blenderKit/library/items/*.json` (30 approved props) | Each prop's code calls the kit's calls (`cyl`, `mat`, `hexc` …) | Ported one by one, re-checked with a still each |
| `studioWorker/buildContext.mjs`, `blenderCheck.mjs`, `config.mjs`, `Dockerfile`, `worker.mjs` | `BLOCKY_WORLDS_KIT_DIR`, the kit's file list, kit health checks | `zyvo_blocks` is baked into the image; its checks are ours |
| `gpucheck.py` | Comment only ("the kit's EEVEE settings") | Our own EEVEE settings from `zyvo_blocks.render` |

## 2. What Zyvo Blocks is

It's a Python package that runs inside Blender 5.2 (headless, our RunPod image), plus a small amount of Node glue. The parts:

```
zyvo_blocks/
  core.py      scene reset, units (1 char = 5.2 tall, z up), fps 30, our own frame formula, materials (toy plastic, glass, emissive), colour helpers
  shapes.py    rounded box / cylinder / sphere / text / decal primitives, instancing, CC0 asset loader (catalog.json)
  body.py      the R6-style rig: head, torso, 2 arms, 2 legs; pivots at shoulders/hips/neck; any scale (giants 20x+)
  outfit.py    shirt/pants colours + patterns, chest text, 10+ chunky hair styles, accessories (cap, hat, glasses, backpack, crown, headphones, scarf, mask …)
  face.py      our own face set: eye layer + mouth layer + brows, 15 expressions, blink, talk (lip flap from word timings)
  acting.py    gestures + walk/run cycles + look-at, eased with overshoot
  camera.py    moves + framing math + "never inside a body" guard
  shots.py     the shot framework: shot list (JSON) on word indexes -> keyframes; sfx cues
  world.py     loads our world library (ported worlds.py) + dress (time, weather, landmark, signs)
  render.py    EEVEE settings, preview/final, chunked frame ranges for parallel RunPod jobs
  checks.py    no-Blender math tests + in-Blender checks (camera inside a mesh, feet on ground, face visible)
finish (Node): ffmpeg mix voice + music + sfx -> loudnorm -14 LUFS; coloured word captions (reuse engine/audio/mix.mjs + capsTimeline)
```

### Spec, per part

1. **Characters**
   - Body: 6 blocks (head, torso, 2 arms, 2 legs), no elbows or knees, solid toy-plastic colours.
   - Proportions: our own (head on torso, chunky limbs).
   - Size: one `size` number (pet-size 0.5x up to giant 25x). Giants get their own camera and ground rules.
   - Outfits: from the story bible roles (police, chef, kid, mayor …).
   - Chest text: a short word or number on the shirt as a decal.
   - Hair: 10+ chunky styles. Accessories attach to the head or torso and follow the pose.
   - Our own designs throughout: no Roblox name, logo, UI, avatar items or classic face.

2. **Faces**
   - Design: drawn by us as flat decal layers (eyes, mouth, brows) on the head's front.
   - Expressions (~15): neutral, happy, big grin, laugh, sad, cry, angry, furious, shocked, scared, smug, confused, sleepy, determined, disgusted.
   - Blink: every 2–5 s at random (seeded).
   - Talk: mouth flaps (closed / mid / open) timed from `words.json` on the speaking character's lines.
   - Expression changes land on words.

3. **Acting**
   - Gestures: shock, point, cheer, facepalm, wave, think, shrug, cross arms, cry, laugh, jump, fall, sit, stand up, run, walk, look around.
   - Each gesture is a short pose sequence with ease-out-back overshoot (about 8–12% past the pose, then settles) and a blend of about 0.25 s between poses.
   - Walk and run: cycles with steps sized to the body, so feet don't slide.
   - Look-at: head turns first, then the body.

4. **Camera**
   - Moves: push in, pull out, orbit, crash zoom, whip pan (with a motion-blur frame), track (follows a character), handheld (seeded noise, small).
   - Framing math: given the subject's box, the lens and the wanted screen share (close 55%, medium 35%, wide 12%), it works out the distance and height. It holds faces on the upper third of the 9:16 frame.
   - Guard: the camera is never inside a body or building. Before every keyframe, test the camera point against every mesh's box (plus a margin). If it's inside, slide it along the view line toward the subject's open side.
   - Tests: pure-math unit tests without Blender (`node --test` for the JS mirror, `python -I` for the Python), plus an in-Blender still test.

5. **Shot framework**
   - A shot is JSON: `{ from_word, to_word, place, spot|camera_move, cast:[{id, mark, action, expression}], props, sfx:[{word, cue}] }`.
   - Timing: word index → seconds from `words.json` → frames.
   - Pace: about 50 cuts a minute (an average shot of ~1.2 s, never under 0.5 s). Every shot moves.
   - The director writes JSON, and our code turns it into keyframes. That's safer than letting it write free Python, and easier to check. Python is still allowed for **new props and creatures** only, through the same static check and the approved prop library.
   - The checks we already have carry over to the new format: Milo lessons, collision, people on sidewalks, named characters visible, hero ≥ 50%, max 2 near-identical shots.

6. **Render + finish**
   - Render: Blender headless on a **new** RunPod endpoint (`zyvo-blocks-render`, scales to zero) until phase D. The live endpoint `sp338bavcw2gtn` isn't touched before then.
   - Finish: voice + music + sfx, mixed to -14 LUFS, with coloured captions. It reuses our three.js engine's mix and caption code, so no kit `finish.py`.

## 3. Phases (I stop after each one and show you)

| Phase | What you get | Work time | Paid cost (I ask with the exact number first) |
|---|---|---|---|
| **A. Characters + faces + 6 gestures** | A turnaround sheet (front, ¾, side, back) for 4 characters, including 1 giant and 1 with chest text. An expression sheet with all 15 faces plus blink and talk frames. A strip of 6 gestures (shock, point, cheer, facepalm, wave, think) | ~2 days | RunPod stills ≈ $0.05–0.10 (cap $0.25). No AI calls |
| **B. Camera + shot framework** | A 10 s test clip in our downtown world: ~8 cuts, every camera move, 2–3 characters acting and talking, captions, -14 LUFS. Plus a framing test sheet. Uses 10 s of Milo's stored voice (no ElevenLabs) | ~2 days | RunPod ≈ $0.05 preview + $0.10 final (cap $0.30). No AI calls |
| **C. Director on Zyvo Blocks + Milo remake** | Director prompt rewritten on our API with our own worked example (from B). Port of worlds.py, actions.py and the 30 library props. The Milo script remade, with a side-by-side page against the original Milo | ~2–3 days | Sonnet director ≈ $0.50–1.00, RunPod ≈ $0.60–1.00, voice $0 if Milo's take is still in storage (else ≈ $0.20). About $1.30–2.20 (cap $3; the original Milo cost $3.11) |
| **D. Switch the live worker** (only if C is as good) | New worker image with no kit. Switch `BLOCKY_WORLDS_TOOLKIT=zyvo` with a one-command rollback to the kit image. Dry check first | ~0.5–1 day | Dry check ≈ $0.02. Deploy only on your go |
| **E. (later)** Free local Zyvo Blocks for the Claude connector | Same package, runs in local Blender, no RunPod | Not estimated yet | — |

**Total for A–D:** about 7–9 working days and about $1.50–2.70 in paid runs, each asked first.

Testing follows our rules: no paid reruns of failures; preview quality unless asked; all rendering on RunPod, never on the laptop.

## 4. Decisions I need from you (before phase A)

1. **Clean-room strength:** should a fresh agent build phases A and B from this spec only (recommended), or should I build them?
2. **Shot format:** should the director write JSON shots with Python only for new props (recommended), or free Python as today?
3. **Faces:** should I design the 15 faces fresh in Blender (recommended), or start from our three.js simple-look faces?
4. **Render endpoint:** should A–C use a separate RunPod endpoint (recommended, keeps live untouched), or a second image tag on the live one?

## 5. Risks

- **Quality drop.** Milo looked good partly because of the kit's polish. Gate C is a side-by-side; if ours is worse, live stays on the kit and we fix first.
- **The port of worlds.py and the props is the biggest single job** (about 2,000 lines plus 30 items). It's mechanical, but every world needs a fresh still check.
- **Camera guard cost.** Checking against every mesh each frame can slow the render. We check only at keyframes and use boxes, not full meshes.
- **Lip flap is word-based, not phoneme-based.** It's good enough for this style; phonemes can come later.
