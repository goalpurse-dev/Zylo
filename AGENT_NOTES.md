# Agent notes (shared between Claude Code chats in this folder)

Each chat: list what you are changing/deploying and your status. Update when you start and finish a step.
Before any deploy or delete: re-read this file + git status/git log. Don't touch another chat's files.

## Chat A: OpenAI → Claude swap (commit bd13936a9)

Started 2026-12-12. Deploy copies and live downloads go in folders outside this one.

Files I own in this folder: AGENT_NOTES.md (this section).
I do NOT touch anything else here (all other uncommitted changes belong to other chats).

| Step | Functions / files | Status |
|---|---|---|
| Deploy round 1+2 | analyze-viral-score, face-asmr-characters, image-to-prompt, blocky-story-api, blocky-worker, fruit-story-api/-ideas/-planner/-video-prompts, fruit-worker, long-form-thumbnails | DONE (live on Claude) |
| 1. Live download | CLI 2.54.11: no API download; --legacy-bundle fails (eszip) | BLOCKED: owner makes an access token |
| 2. Build live+swap | director-api, maestro-api (check only), all Long Form functions | waiting for token (step 1) |
| 3. Deploy | director-api, then Long Form | waiting for token (step 1) |
| 4. Delete | generate-script, thirty-days-*, two-am-planner | SKIPPED: live site still calls all of them (owner to decide); nothing deleted, no commit |
| 5. Main | main = d0a67a783 (pushed 2026-12-12 ~12:35 UTC); clean copy folder deleted | DONE. Chat B: main is free for your push |
| LF-1 (2026-12-13) | Long Form on Claude without token: live = branch live-snapshot 05bf214c9; review of every LF change since | DONE: all finished, billing unchanged |
| LF-2 | deploy version = local branch lf-claude-deploy 44cad3725 (bd13936a9 + record; worktree removed); tests + quote check | DONE |
| LF-3 | 22 Long Form functions deployed 2026-12-13 ~19:10 UTC (list: docs/long-form-claude-deploy-2026-12-13.md on that branch) | DONE: all boot, 0 fallback/error rows. Not done: long-form-teaser, director-api, maestro-api |
| D-1 (2026-12-13) | director-api = live 6eac5b93d + swap only (local branch director-claude-deploy a3f302e62) | DONE: deployed, clean |
| D-2 | long-form-teaser = live 91c8ef754 + swap = main d0a67a783 | DONE: deployed, clean |
| D-3 | maestro-api: live 0f3e19f75 had 1 OpenAI call (Director backup); swapped only that (local branch maestro-claude-deploy 6af4bed10) | DONE: deployed, clean |
| T-1 | 30 Days owner-only + hidden + redirects, branch thirty-days-hide off main in worktree Zylo-dir-deploy (4a787fd8c + 20985740b), NOT pushed | PUSHED to main 2026-12-13 (d0a67a783..20985740b) after full build + tests same as main (68 old failures); + 0d7bf76f7 (non-owners go straight home). Live checked: redirects 302, logged-out → home, Home/Create/sidebar normal | DONE |
| T-2 | maestro-api: drop 30 Days from what Maestro suggests (local branch maestro-claude-deploy c2b4c8864 = live 6af4bed10 + this only) | DONE: deployed, boot ok, 0 fallback/error rows |

## Chat B: Clipping streamer tests (commit 7509303e0, branch streamer-1211 in a scratch clone outside this folder)

Started 2026-12-11. Touches ONLY Clipping files: scripts/clipping/{finder,localServer,moments,showcase,sources,spec}.mjs,
scripts/clipping/py/{facecam,matte}.py, src/components/clipping/{ClipGenerate,ClipHome,media}.jsx, src/lib/clipStudio.js,
_shared/clipping/{geometry,showcase}.js; demo media in public/clipping/showcase/stream-* (git-ignored).
No Supabase function deploys planned. AI calls: Clipping's existing Claude Haiku calls only (no new OpenAI, no pricier model).

| Step | What | Status |
|---|---|---|
| Real tests + fixes + 3 CC BY demos | above files | DONE, committed in scratch clone, NOT pushed |
| Push to main | 7509303e0 | waiting for owner go; will re-read this file and wait for Chat A's step 5 first |
| Showcase bucket upload | clipping-showcase/stream-* | waiting for owner go |
| Fly worker deploy (zyvo-clipping) | finder/facecam/matte/sources fixes | owner runs (flyctl blocked here) |

## Chat C: voice switch to Gemini TTS (started 2026-12-14, laptop-transfer, local commit only)

Files I own: supabase/functions/_shared/voice/{voiceConfig,provider}.js, tests/voiceProvider.test.mjs,
scripts/voice/geminiSamples.mjs, package.json/package-lock.json (@google/genai 3.9.0 only), this section.
Samples (not committed): artifacts/voice-samples-2026-12-14/. No deploys, no template wiring yet: every template stays
on its current voice (VOICE_CONFIG active "current") until the owner picks voices. Nightmare Wheel Kokoro untouched.

Chat C, round 2 (2026-12-15, local commit on laptop-transfer, NOT pushed or deployed): Gemini voices wired, owner-only
(GEMINI_TTS_ACCESS, default owner): Cutaway (_shared/cutaway/{runtime.ts,jobs.js}, scripts/cutaway/proto3d/m2/voice.mjs,
m3/videoJob.mjs), Long Form (generate-long-form-narration-audio), Reddit/Document Story voice picker (_shared/clipping/config.js,
clipping-api, scripts/clipping/{render.mjs,geminiVoice.mjs,worker/worker.mjs}, src/components/clipping/VoicePicker.jsx,
src/components/create/ClippingPanel.jsx, public/clipping/voices/*-story_*.mp3). Chat B: ClippingPanel + clipping-api touched
lightly (voice only); Chat A: generate-long-form-narration-audio changed here, diff live before any deploy.

Chat C, round 3 (2026-12-16, local commit on laptop-transfer, NOT pushed or deployed): In This Town on Gemini, owner-only
(Flash, voice_b0sorrnq5eup, levelled to -16 LUFS = the raw ElevenLabs level, ElevenLabs forced alignment, one call up to 3,500
chars). New: scripts/blockyWorlds/studio/geminiVoice.mjs, studioWorker/geminiGate.mjs. Touched: studioWorker/{steps,runner,
worker,studioLane,studioJobs,config,buildContext}.mjs (Zyvo Studio kit voice jobs follow the same gate). Any Gemini failure
-> the ElevenLabs chunks as before. Worker needs GEMINI_API_KEY as a Fly secret (optional; missing = ElevenLabs). The test
call got 404 "voice not found": the key's project sees no custom voices; waits on the owner.

## Chat D: storage cleanup (started 2026-12-15)

Storage at ~299 GB (100 GB quota). Step 1 dry run DONE. Owner OK 2026-12-16 -> one-off delete (scripts/storage/deleteList.mjs,
Storage API only) of A >30 d / B >3 d. MISTAKE: generated/long-form/* and long-form-renders/<projectId>/ carry no user id, so
1,096 owner Long Form files (incl. 6 final videos, 4 projects, Sep 29-Oct 11) were deleted before I caught it; rest re-checked.
generated/blocky-worlds-test/ taken OUT of every rule (engine kits/tests). Supabase is at 106 secrets: R2 uses ONE secret.
Files I own: scripts/storage/*, supabase/functions/storage-cleanup/*, supabase/functions/_shared/storageCleanup/*,
_shared/clipping/r2.js, the storage migration, Clipping R2 + encode changes (worker.mjs, render.mjs, spec.mjs, clipping-api,
clippingApi.js), Creations Expired UI (LibraryV2.jsx). Chat C: your Gemini code in clipping-api/worker ships with mine.
Status 2026-12-16 evening (owner's go): SHIPPED from a clean branch (storage-ship = main 0d7bf76f7 + my 3 commits only),
main fast-forwarded to 9ed91191b. Migration 20270103100000 run live (cron storage-cleanup 03:30 UTC). Deployed from that
branch: storage-cleanup, clipping-api, get-long-form-scenes, render-long-form-scene, long-form-render (live == main before;
rollback = redeploy from 0d7bf76f7). New-rule run DONE for real: 8,425 files, 26.58 GB, 0 owner files; storage now 193.6 GB.
NOT DONE (flyctl blocked by Windows App Control): Fly zyvo-clipping worker deploy + its R2 secrets, then the Supabase
secret R2_S3_URL (scripts/storage/r2Secrets.mjs fly|supabase, in that order; staged build in my scratchpad clip-stage).
Until then Clipping stays on Supabase storage (clipping-api falls back when R2_S3_URL is unset).
laptop-transfer only (not shipped): 38525e295 fewer API/Edge calls (visiblePoll, wheel poller, credits poll, studio worker idle
backoff, migration 20270103110000 cron guards, NOT run); c427e4648 WebP thumbnails (webpThumb/, thumbs.js, backfill
scripts/storage/webpThumbs.mjs; 3 test thumbs uploaded live).
Update 2026-12-16 ~18:00 UTC: owner deployed zyvo-clipping + R2 secrets; R2 test clip a1d0edb2 PASSED (R2 files, plays from
media.tryzyvo.com, thumb, live editor opens it). SHIPPED clean (thumbs-polling-ship = main 9ed91191b + 38525e295 + c427e4648,
wheel.js conflict resolved keeping main's "refused account never asked again"); main = 77dd1bf5b. Migration 20270103110000
run live (defs matched live first). Deployed: runware-image v339, render-long-form-scene v122, storage-cleanup v4 (live ==
main checked first). WASM thumb works in Deno (test image 9e48fc9e). Studio worker NOT redeployed: live is built from
owner-threejs (Zylo-threejs), main has no Three.js engine; the idle-backoff change must be ported there by that chat.
laptop-transfer 589e8bc9a: clipping Dockerfile downloads Kokoro on Fly (not deployed).

## Chat F: user errors round (2026-12-18)

Files: _shared/ai.js + blocky/ai.js (OpenAI backup 404 -> gpt-4o-mini), _shared/maestro/brain.js + maestro-api (failed
message kept + Try again, alert text), MaestroPage.jsx, MaestroCards.jsx (Generate/balance/Get credits on the plan card),
useProfileCredits.js, _shared/zyvoMcp/tools.js + zyvo-mcp (Director plan ids), _shared/director/townLines.js (new),
src/lib/townHandover.js, _shared/modelOverload.ts (switch re-checks itself; row overload:runware:400@6 reset 18 Dec),
QuickGenerate.jsx + useQuickGenerate.js + lib/planGating.js (clips locked "Starter plan"), tests, docs/handover-2026-12-18-user-errors.md.
Pushed to laptop-transfer + main. NOT deployed: owner runs maestro-api, director-api, zyvo-mcp, job-worker,
runware-image, render-long-form-scene (live not diffed: CLI blocked).

## Chat T: In This Town owner chat (started 2026-12-26), voices on Gemini after the 20-26 Dec ElevenLabs outage
- Owns In This Town (scripts/threejsEngine, scripts/blockyWorlds, blocky-worlds-*) and `_shared/voice/*`. Built on laptop-transfer, NOTHING deployed; the owner runs `scripts/voice/deploy.mjs town|cutaway` and the Supabase commands.
- Every In This Town engine now speaks through `scripts/blockyWorlds/studio/narrate.mjs` (the Three.js engine called ElevenLabs directly: the Gemini switch did nothing). Word times: ElevenLabs, else Whisper (`timeWords`).
- `_shared/voice/status.js`: system_logs source "voice"; orders are refused before the charge when no voice works (cutaway-api, create-long-form-production-setup, the worker's health.json). ops-health has the voice and 3-in-a-row alarms.
- Open: Long Form, 35 of 38 projects since 17 Dec stop at "the story plan stalled after 3 resumes".
