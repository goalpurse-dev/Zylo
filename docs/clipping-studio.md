# Clipping Studio (owner-only, 2026-12-07)

Four templates in a new studio at `/create/clipping` (sidebar: Create → Clipping):

| Template | What it makes | Input |
|---|---|---|
| Streamer Cutout | the streamer cut out (MediaPipe) over full-screen gameplay, name tag, captions | upload mp4/mov/webm (≤1 GB, ≤30 min) |
| Streamer Split | facecam on top, gameplay below (50/50 or 60/40), captions | upload |
| Reddit Story | Reddit-style card on top, gameplay below, Kokoro voice, captions | text, or a PDF/Word/text file |
| Document Story | the document scrolls on top (line being read is highlighted), gameplay below | text, or a PDF/Word/text file |

Output: 1080x1920, 30 fps. Never-paid accounts get the small top-left Zyvo badge (same rule as the free Scary Stories episode).
"With your Claude" is hidden for these templates. Maestro gets a `/clipping` template tag and answers with a card
that holds the same panel (`CLIPPING_JOB {...}` line).

## Gameplay library

1. Put your clips (mp4/mov/webm, ideally 1080x1920 or 16:9, 1+ minute, with rights to use) in `assets/clipping/gameplay/`.
2. `node scripts/clipping/gameplay.mjs` makes thumbnails (`public/clipping/gameplay/`) and the list
   (`supabase/functions/_shared/clipping/gameplay.js`).
3. For live: `node scripts/clipping/gameplay.mjs --upload` puts the clips in the private bucket `clipping-gameplay`.
4. Remove the three `placeholder-*` clips when real ones are in (delete the files, run step 2 again).

Each video starts at a random point in the picked (or random) clip and loops it if it is too short.

## Test on localhost

- `npm run dev:local` starts the site in local test mode plus the laptop renderer (`scripts/clipping/localServer.mjs`, port 8803). Go to `/create/clipping`.
- Or, with your normal `npm run dev` on 5173: run `node scripts/clipping/localServer.mjs` and open
  `http://localhost:5173/create/clipping?mock=1` (dev builds only).
- Local renders are free (no credits); files land in `artifacts/clipping/local/`.
- Command line (no site needed): `node scripts/clipping/cli.mjs analyze <video>` then
  `node scripts/clipping/cli.mjs render clipping-cutout --source <video> --box x,y,w,h --length 15 --out out.mp4`, or
  `node scripts/clipping/cli.mjs render clipping-reddit --text story.txt --length 15 --out out.mp4` (work files in `artifacts/clipping/cli/`).
- "Find best moments" makes one Claude Haiku call (about $0.001), needs `ANTHROPIC_API_KEY`.

## Prices (proposal, not live)

Real cost = Fly perf-4x CPU time ($0.0000496/s), assumed 1.5x the laptop's measured speed, plus 2 min of boot and idle per job.
Measured on the laptop: a 12 s Reddit story took 13 s; cutout matting runs at about 3 s per video second.
The worst case (Streamer Cutout) sets the price, and 3x applies because every one is cheap (1 credit ≈ $0.0206).

| Length | Est. cost | Cost in credits | Price (3x, rounded up) |
|---|---|---|---|
| 15 s | $0.010 | 0.5 | **2 credits** |
| 30 s | $0.015 | 0.7 | **3 credits** |
| 60 s | $0.023 | 1.1 | **4 credits** |
| 90 s | $0.032 | 1.5 | **5 credits** |
| Find best moments (30-min stream) | $0.029 | 1.4 | **5 credits** |

These numbers are in `CLIP_PRICES_PROPOSAL` (config.js) and the migration's `tool_prices` rows. Change both if you
pick others. The worker writes each job's real cost to `clip_jobs.cost`, so the guesses can be checked after the first real jobs.

## v2: AI clip finder, editor, Maestro (2026-12-07, owner-only, not deployed)

**Clip finder** (top of `/create/clipping`): upload (mp4/mov/webm, ≤3 h) or a Twitch VOD / Kick VOD / Google Drive /
Dropbox link (never YouTube). Links: audio is downloaded first, the moments are found, then only the chosen video parts
are downloaded (yt-dlp `--download-sections`). Optional "what should I look for?" box with 3 chips, search range,
clip length (auto, 15–30, 30–60, 60–90 s), caption language (spoken or English).
Pipeline (`scripts/clipping/finder.mjs`): faster-whisper (small up to 10 min searched, base above; language detected)
→ loudness spikes (`py/energy.py`) + transcript → up to 24 candidates → ONE Claude Haiku call ranks them (title, why it
works, virality 0–100 = hook / shareability / story / emotion) → each clip: segment, facecam, captions, auto layout,
render, thumbnail; clips appear as they finish; a zip at the end; email from `clips@notify.tryzyvo.com` when done.
Results: `/create/clipping?find=<id>` (a folder of ranked clips, Export one / Export all).

**Free try**: the first search of a never-paid account, up to 30 min searched, keeps the small watermark. A global
daily cap on free searches: `CLIP_FREE_FINDS_PER_DAY` (default 100).

**Editor** (`?find=<id>&edit=<clipId>`): transcript left (cut words = cut video, keywords), 9:16 preview, timeline with
waveform / trim / sections, tools: layout per section (Fill, Fit, Split, Cutout, Gameplay, Screenshare) + facecam box +
tracking, captions, text, logo / intro / outro, music (4 own synth beds in `public/clipping/music`), AI hook + Kokoro
voice, b-roll (upload or Quick Generate at its normal price), audio enhance. One spec
(`supabase/functions/_shared/clipping/spec.js` + `geometry.js`) drives the preview AND the worker render
(`scripts/clipping/spec.mjs`). Export 1080x1920, -14 LUFS, priced by length (2/3/4/5), no watermark for paid accounts.

**Maestro**: "find the 5 funniest moments in my stream" → a finder card with Maestro's choices filled in (`CLIP_FIND {...}`
line); "show my clips" → the folders. Check: `node scripts/maestro/askClipFind.mjs` (one Sonnet turn, about $0.03).

**Measured cost** (laptop, Fly assumed 1.5x slower, perf-4x $0.0000496/s, +2 min boot per job; 1 credit ≈ $0.0206):

| What | Laptop time | Est. Fly cost | Price |
|---|---|---|---|
| One finder clip (segment, facecam, captions, render) | 61 s | $0.0045 | (in the search price) |
| Transcribe | small: 0.5 s per audio s (measured); base: ~0.2 (estimate) | 30 min ≈ $0.027 | |
| Haiku ranking | – | ≈ $0.0004–0.002 | |
| **30 min searched, 10 clips** | | **≈ $0.08 (3.9 credits)** | **5 credits ($0.10)** |
| Editor export, 42 s clip, no cutout | 20 s | $0.0074 | 4 credits ($0.08) |

The finder margin is thin (about 1.3x). Cheaper options: hosted Whisper for long VODs (Groq whisper-large-v3-turbo
about $0.04 per hour of audio, OpenAI gpt-4o-mini-transcribe about $0.18/h; prices from memory, check before use), or
fewer clips per 30 min. The worker writes the real cost to `clip_jobs.cost`.

Local test of the whole flow: `node scripts/clipping/localServer.mjs` + `http://localhost:5173/create/clipping?mock=1`
(finder, folder, editor, export: all free, files in `artifacts/clipping/local/`). Free render check: `node scripts/clipping/smoke.mjs`.

## Reddit Story v2 (2026-12-08, owner-only, not deployed)

The reference style, our own design (no Reddit logo):
- **Layout**: gameplay full screen 9:16 from the first frame. The post card (`cards.py reddit`: white, rounded, soft
  shadow, round avatar, name + blue tick, a row of our own award icons, the title in big bold black, 2-3 lines,
  heart 99+ and comment 99+) pops in centred at 85% width while the voice reads the title, then pops out
  (`cards.py popframes`). After that only captions.
- **Captions** `pop` (the Reddit default; also in the editor): 1-2 words in the middle, Lilita One (OFL) in normal case,
  white, thick black outline, light shadow, every third group one word pink / green / yellow, a small pop per group.
  The looks live in `supabase/functions/_shared/clipping/captionStyle.js` (shared by the renderer and the editor preview;
  Vite does not watch `scripts/`).
- **Modes** (Options): Story (title on the first line, the story below) or Ask Reddit (the question on the first line,
  then one answer per line; a 0.7 s pause and a big yellow "1." / "2." / "3." before each answer).
- **Posted by**: username (default AskTheInternet) and an avatar picture (default: our generic avatar).
- **Lengths**: 30 s, 60 s, 2, 3, 5 min. Prices: 3 / 4 / 5 / 6 / 7 credits (migration `20261208120000`).
- **Backgrounds**: a grid of all loops (hover or tap plays a 6 s preview, `public/clipping/gameplay/<id>.mp4`), Random,
  and Upload your own (looped and cropped to 9:16; the worker downloads it from the user's own uploads). The default is
  the new **first-person parkour** loop (`scripts/clipping/loops/scenes.js` fpv: the camera is the player's eyes,
  light motion blur from 4 sub-frames per frame; `node scripts/clipping/loops/render.mjs fpv`).
- **Demo**: Ask Reddit, 53 s, on the first-person parkour (`node scripts/clipping/demos.mjs reddit`); the demo clip is
  the template's own output (captions burned in); the editor copy has the pop captions + the numbers as texts.

**Measured cost** (laptop, Kokoro voice + encode; Fly = 1.5x the laptop time x $0.0000496/s + 2 min boot):

| Length | Laptop | Est. Fly cost | Credits of cost | Rule (3x, up) | Price |
|---|---|---|---|---|---|
| 30 s | 39 s | $0.009 | 0.4 | 2 | 3 (shared, approved) |
| 60 s | ~73 s | $0.011 | 0.6 | 2 | 4 (shared, approved) |
| 2 min | 141 s | $0.016 | 0.8 | 3 | **5** |
| 3 min | ~249 s (between 2 and 5 min) | $0.024 | 1.2 | 4 | **6** |
| 5 min | 465 s | $0.041 | 2.0 | 6 | **7** |

The long ones are raised above the rule so a longer video never costs less than a shorter one. About half the time is
the free Kokoro voice (CPU), half the encode.

## Backgrounds round 5 (2026-12-09, owner-only, not deployed)

Four own loops, 60 s, 1080x1920, 30 fps, seamless (frame 0 = frame 60 s), rendered free on the laptop
(`node scripts/clipping/loops/render.mjs <name>`, stills: `--stills 1,6,12`; then `node scripts/clipping/gameplay.mjs`):

| Picker id | Scene | What it is |
|---|---|---|
| `first-person-parkour` | `fpv` | the voxel engine (`loops/vox.js`, theme DAY in `voxThemes.js`): our own 16x16 pixel textures on every block, sun + soft shadows, corner shading, haze, bloom, motion blur; colourful corridors, mine tunnels with lamps, dense trees, plank bridges, floating islands; turns, sprint jumps, drops, ladders, beams; head bob + FOV kick |
| `lava-cave-parkour` | `lava` | the same engine, theme CAVE: dark stone, lava rivers and falls, magma floors, crystals, glowstone, embers |
| `city-runner` | `city` (`loops/city.js`) | third-person runner on a 3-lane rail street: our runner Zip, parked + oncoming trains, low barriers (jump), high barriers (slide), coin rows, bridges, station roofs, a tunnel |
| `ball-drop` | `balls` (`loops/balldrop.js`) | ~730 balls per minute from 3 pipes through pegs, funnels and spinners into 6 colour tubes that fill and empty every 20 s; pegs flash and pop |

The round-1 loops (sand cutting, marble run, blocky parkour) looked plain next to these and were taken out of the
picker (files moved to `artifacts/clipping/retired-loops/`; the scene code stays in `scenes.js`).
Reddit pop captions are 12% smaller (148 px). The Reddit demo runs on the new first-person parkour, the Document demo
on the ball drop.

## Reddit Story round 6: start card + ways to give the story (2026-12-09, owner-only, not deployed)

**Start card** (`scripts/clipping/py/cards.py reddit`, preview `src/components/clipping/RedditCard.jsx`), 88% wide,
height fits the title (up to 4 lines, the biggest size that fits), radius 30 / 22, a wide soft shadow + a contact
shadow, pop-in with a bounce (55% -> 108% -> 97% -> 100% in 0.38 s). Two looks (`options.cardStyle`):
- `modern`: our avatar, bold name + blue tick + grey "· 4h", 10 glossy award icons, ExtraBold title, thin heart / comment "99+" and share.
- `classic`: our community icon, "r/AskTheInternet", "Posted by u/name · 4h", Join pill, the title, an upvote "12.4k" / downvote / "1.2k" comments / Share row.
Art is ours (`node scripts/clipping/cardArt.mjs` -> `public/clipping/card/`: 20 avatars a01-a20, 10 awards, the community
icon; no Reddit logo). `options.avatar` = an id or `random` (picked per video from the job id); an uploaded picture wins.

**Prompt bar** (`src/components/clipping/RedditInputs.jsx`): Story / Ask Reddit toggle, Title (required, 120 max with a
counter; the card, read out first), the story box or an answer list (add / remove / move, up to 10). The page sends
`composeStory()` (title on line 1) so the renderer did not change shape.
- Import from link: `reddit_import { url }`, ONE request to that post's JSON page (`_shared/clipping/redditImport.js`), 18+ posts refused,
  any failure -> "Couldn't load that link, paste the text instead". **Reddit blocks unsigned script reads (403 / block page, seen 2026-12-09
  from the laptop), so today it nearly always shows that message.** To make it load: a Reddit API app (owner registers it and accepts
  Reddit's API terms), then the same one request with an app token.
- Write it for me: `reddit_write { idea, mode, length }`, one Claude Haiku call (`_shared/clipping/redditWrite.js`; measured $0.0003),
  free, 25 per account per day (owners unlimited), logged in `clip_writes`.
- Use my own voice: mp3 / wav / m4a (60 MB, 5 min), upload kind `audio`, `options.voiceUpload` -> `params.voicePath` -> `job.voiceFile`.
  The page sets the length to the smallest paid length that holds it; the renderer transcribes it (faster-whisper), uses it as the
  voice track, finds where the title ends (`titleWordsHeard`; else the card stays ~2.5 s), never longer than what was paid.
- Cleaning (`_shared/clipping/storyClean.js`): EDIT / ETA / TL;DR paragraphs out, UPDATE label out, links / markdown / r/ u/ out,
  "(25F)" -> "25 female", ~90 abbreviations spelled out (AITA -> "Am I the jerk", BF, GF, MIL, SIL, TBH, ...; the card keeps
  "AITA"), "Clean language" (on by default) swaps swears for TikTok-safe words.

Going live adds: run `supabase/migrations/20261209120000_clipping_reddit_inputs.sql`, rebuild the worker image (copies
`public/clipping/card`), deploy `clipping-api`.

Demos: `reddit` (Ask Reddit, modern card) and `reddit-classic` (Story, classic card), both on first-person parkour.

## Round 7: showcase library, Document Story v2, launch switch (2026-12-09, owner-only, not deployed)

- **Showcase library**: `supabase/functions/_shared/clipping/showcase.js` is the one list of example videos (template,
  title, tags, how it is made). `node scripts/clipping/showcase.mjs [id]` renders them for free into
  `public/clipping/showcase/<id>/` (full.mp4 1080x1920 stays on the laptop; web.mp4 540x960, preview.mp4 12 s no sound,
  poster.webp, source.mp4 for the editor) plus `demos.json` (the free demo projects). New demo = one entry + that command,
  then `node scripts/clipping/showcase.mjs <id> --upload`. The media are NOT in git (.gitignore): the live site loads them
  from the public Supabase bucket `clipping-showcase` (`--upload` makes it if missing); a dev build reads the laptop copies.
  Used by the template cards (play on hover / when on screen), the preview popup (with sound), demo projects, the Create
  lobby card, Home's Clipping section and Maestro's Clipping card. The old `public/clipping/demos` and `demos.mjs` are gone.
- **Document Story** = Reddit Story's inputs (title, paste / PDF / Word, Write it for me, own voice, cleaning, background
  picker, Pop words, 30 s to 5 min at the same prices) + a paper start card + two layouts: Document (the page scrolls on
  top, the line being read marked) and Full screen.
- **Story videos open in the editor** (Edit on the finished video).
- **Export prices (fix 2026-12-09)**: downloading a finished video is free (it was paid for when made; the editor shows
  "Download · Free" until something is changed). After editing, the FIRST export of each clip is free ("Export · Free"),
  every later one costs the price by length ("Export · 3 credits"). Failed exports don't count. Same for found clips.
- **Launch switch**: `CLIPPING_STREAMER_ACCESS` (owner = default | all | off) hides Find best moments, Streamer Cutout and
  Streamer Split for everyone it doesn't let in: site, Maestro and clipping-api (404). So at launch people see only Reddit
  Story and Document Story.
- **Local money test**: `/create/clipping?mock=1&mockuser=new` (never paid: 10 credits, badge on videos) or `mockuser=paid`
  (200 credits). The laptop server charges like clipping-api; `mockuser=off` goes back to the free owner test.

## GO-LIVE CHECKLIST (owner, in this order)

**Status 2026-12-09: steps 1-5 DONE on production, access owner-only.** Migrations run (add-only, checked first),
secrets set (`CLIP_WORKER_TOKEN` also in `.env.local`, never printed), clipping-api + maestro-api deployed from a clean
HEAD export (verified by download + diff), Fly app `zyvo-clipping` (personal org, fra, performance-4x, scale to zero:
stops ~90 s after its last job), gameplay + showcase uploaded. Live smoke: `node scripts/clipping/smokeLive.mjs <email>`
(one real 30 s Reddit Story, 3 credits): done in 54 s, cost row $0.0025 (job time; boot + idle add ~$0.005).
First try failed at encode (Debian ffmpeg 5.1 channel layout, fixed 144b51f73, refunded). Steps 6-7 wait for the owner.

1. **Database**: in the Supabase SQL editor run, one after the other:
   `20261207180000_clipping_studio.sql`, `20261207210000_clipping_v2.sql`, `20261208120000_clipping_reddit_lengths.sql`,
   `20261209120000_clipping_reddit_inputs.sql` (all in `supabase/migrations/`).
2. **Supabase secrets**: `CLIP_WORKER_TOKEN` (make one long random string), `CLIPPING_ACCESS=owner` (for now),
   `CLIPPING_STREAMER_ACCESS=owner`; optional `CLIP_FLY_MONTHLY_USD` (default 10), `CLIP_FREE_FINDS_PER_DAY`, `CLIP_MEDIA_HOSTS`.
3. **Functions**: `supabase functions deploy clipping-api` and `supabase functions deploy maestro-api`.
4. **Worker (Fly)**: `cd scripts/clipping/worker`; first time `fly apps create zyvo-clipping` and
   `fly secrets set SUPABASE_URL=… SUPABASE_SERVICE_ROLE_KEY=… ANTHROPIC_API_KEY=… WORKER_TOKEN=<the same string as step 2>`;
   then `node stage.mjs` and `fly deploy`.
5. **Gameplay + examples**: `node scripts/clipping/gameplay.mjs --upload` (the 4 loops, private bucket) and
   `node scripts/clipping/showcase.mjs --upload` (the 7 example videos, public bucket `clipping-showcase`, ~100 MB).
   Do this BEFORE step 6: the live site loads the examples only from that bucket.
6. **Site**: push `laptop-transfer` to `main` (Vercel). Check `/create/clipping` as yourself: make one 30 s Reddit
   Story and one Document Story, open each in the editor, export.
7. **Open it**: `CLIPPING_ACCESS=all` (everyone signed in sees Reddit Story + Document Story; the streamer tools stay
   yours while `CLIPPING_STREAMER_ACCESS=owner`). Later: `CLIPPING_STREAMER_ACCESS=all`. Close: `CLIPPING_ACCESS=off`.

## Cutout edges

MediaPipe selfie segmentation with temporal smoothing, a feathered edge and a light shadow. If the edges look bad on real
streams, the upgrade is Robust Video Matting on a GPU (needs the owner's OK and a cost estimate first).
