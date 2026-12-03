# Nightmare Wheel: plan (phase 1, owner-only, laptop-transfer)

REUSE from Scary Stories (scripts/horror-template), imported, not copied:
1. free-voice.mjs: the free local Kokoro voice (same as the In This Town / Scary tests), cached, $0.
2. timeline.mjs idea: beats (one spoken line + 1-3 shots), timed by the real voice length; captions in chunks.
3. engine.mjs pattern: a canvas page in headless Chrome, captureFrame(t) -> JPEG -> ffmpeg 1080x1920 BT.709 + mixed PCM.
4. sfx.mjs: sounds made in code (seeded, our own, no licence issue) + the room beds; new sounds added the same way.
5. writer/write.mjs pattern: Claude Sonnet 5.5, one call + ONE repair round, cost measured from usage.
ADD (scripts/nightmare-wheel/ code, assets/nightmare-wheel/ data):
6. rig.js: SVG-path cut-out rigs (parts, pivots, limits, views, swaps), procedural layer, 2-bone IK, springs.
7. actions.js + validate.js: keyframed actions in each rig's JSON, behaviours in code, raw poses; clamp + fallback log.
8. characters/*.mjs -> build.mjs -> rig.json + svg/<view>/<part>.svg; rooms/*.mjs -> room.json (layers, anchors, props).
9. page.js: one renderer for hook (reels + VS), story shots, inserts, lights/darkness, particles, captions.
10. writer.mjs: lore + rooms -> ONE JSON script; twist check (weakness tag x power tag), 1 repair, then template twist.
11. sheets.mjs: turnaround/expression/pose PNGs per character + room PNGs with anchors.
Spend: every paid call appended to %TEMP%/nw-spend.log; the run stops before the $3 cap.
