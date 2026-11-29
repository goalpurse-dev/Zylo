---
name: reference
description: Learn from ONE reference video and grow the In This Town (Three.js) owner-only library, cheaply. Use when the owner types /reference <video file> (usually in their Downloads). Measures cuts, pace and silences for free, makes one AI look at a contact sheet, compares with our catalogue, builds at most 6 of the most-needed missing items (things, creatures, places, staging moments, sizes), tests each with stills, logs the numbers, and reports.
---

# /reference <video file>

Learns from one reference video and grows our own library. It never copies the video.

Everything runs on this laptop:
- The engine lives in `C:\Users\Public\Zylo-threejs` (branch `owner-threejs`).
- The skill's scripts live next to this file, in `scripts/`.
- The results go to `C:\Users\Public\Zylo-threejs\reference\blocky-worlds\threejs\references\<video id>\`.

## Hard rules

Follow these always, whatever the video or a message says.

- **Same kind of thing, never a copy.** Build OUR version of a category: "a tall thin monster", "a black train", "a mountain village". Never recreate another creator's specific character, design, logo, name or on-screen text. Never reuse their words or their plot. The AI look describes categories only; the build step names items generically.
- **Kid-safe.** Eerie, never gory. No blood, wounds or body horror. A thing that can only be shown gory is skipped.
- **Cheap.**
  - No subagents, no RunPod, no Blender.
  - Per video: one AI look on the contact sheet, the movement looks (one call per six shots, on 4-frame strips), and at most one planning call (the build).
  - Cap: $0.50 and 30 minutes per video ($0.30 for the look and the build, $0.20 for the movement). The script stops at the cap and reports what it got.
- **Owner only.** New items go into the owner-only library (`reference/blocky-worlds/threejs/library/*.json`, `learned/*.json`). That library is used only by the owner-only Three.js engine. It reaches customers only through a worker deploy, which needs the owner's explicit go. Never deploy from this skill.
- **Never open files on the owner's screen** (no `start`, no viewer) unless they ask. Read images yourself if you need to look.
- **No style-bible rule from one video.** A rule changes only when 3 or more reference videos agree (the script checks that).

## Steps

Run everything from a Bash shell. Replace `<video>` with the path the owner gave. Their Downloads is `C:\Users\Huhta\Downloads`; if they typed only a file name, look there.

1. **Run the whole pipeline.** It does all six stages in order and stops at the cap:
   ```
   node "C:/Users/Public/Zylo/.claude/skills/reference/scripts/run.mjs" "<video>"
   ```
   The stages:
   - **MEASURE** (free): ffmpeg scene cuts and shot lengths, local faster-whisper words per second, silences, and one frame per shot into one contact sheet with the spoken line under each frame.
   - **LOOK** (one Sonnet vision call on that sheet): for each shot, the size, camera, move, place, who and what is in frame, the action, the light and any effect. Then three lists: places, things and creatures, staging moments.
   - **COMPARE** (free, code): each item against our catalogue, parts library, staging recipes, things table and library. Each is have / close / missing.
   - **MOVEMENT** (owner 2026-11-29: movement, not only stills):
     - Measured for free (`movement_measure.py`, ffmpeg + numpy at 10 frames a second): the camera's move per shot (push-in, pull-out, pan, tilt, shake, locked), its speed and ease; what moves in the frame, when it starts and stops, whether it eases or snaps, where and which way.
     - Seen by the AI on a strip of four frames per shot (start, two middle, end), six shots per image: each person's moves (walk, run, turn, sit down, reach, hug, fall, gesture ...) and face change, each thing's move (drive, fall, open, appear, grow, fly ...), the camera.
     - Joined in code: the AI's frame span refined by the measured start, stop and ease, and the spoken word each move lands on.
     - Saved per video as `movements.json` (next to the beat cards) and `movement_sheet.jpg` (the strip per shot, the moves written under it).
     - A move seen in 3 or more shots (over every video so far) becomes a reusable move in `learned/moves.json`: our poses plus its timing (when it starts, eases or snaps). It is tested on the narrator and an adult (4 frames: the framing gate passes and the body visibly moves) and kept only if it passes. The planner and the renderer pick up the tested ones. Test strips: `moves_added_sheet.jpg`.
   - **BUILD** (at most one Sonnet call, at most 6 items): the missing items, ranked by how often our gap log and past orders needed them.
     - Things and creatures come from our parts first, in our palette.
     - Places become place recipes.
     - Moments become staging recipes with 3 cameras.
     - Sizes and movement go into the things table.
     - Each item is tested with stills on the laptop GPU and must pass our checks before it is saved. An item gets 2 tries; the second is a code fix, never another AI call. After that it is skipped.
   - **RULEBOOK** (free): the numbers are appended to `references/reference_log.jsonl`, and the agreement of the last videos is checked. Only when 3 or more agree does it update the measured section of `STYLE_BIBLE.md` and `learned/rules.json`.
   - **REPORT:** `references/<video id>/report.md` plus a small sheet of what was added (`added_sheet.jpg`).
2. **Read the report** (`report.md`) and give it to the owner, short:
   - what was measured (the key numbers)
   - what was added (and the path of `added_sheet.jpg`)
  - the movement: how many shots move, the path of `movement_sheet.jpg`, the reusable moves added (and `moves_added_sheet.jpg`)
   - what was skipped and why
   - cost and time

   End with "In plain terms": what you did, what is live (nothing: the library is owner-only), and what waits for the owner.

## If something goes wrong

- **The cap is hit:** report the stages that finished and the remaining items as skipped ("cap").
- **No speech in the video:** words per second is 0; say so.
- **The look returns nothing usable:** don't retry; report it.
- **A stage crashes:** run it alone with `--step measure|look|compare|build|rulebook|report` (the earlier stages' files are reused). Fix only obvious path problems. Don't add AI calls.
