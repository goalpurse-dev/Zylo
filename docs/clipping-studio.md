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

## Going live (owner)

1. Run `supabase/migrations/20261207180000_clipping_studio.sql` (tables, functions, buckets, prices).
2. Fly: `cd scripts/clipping/worker && fly apps create zyvo-clipping`, set secrets `SUPABASE_URL`,
   `SUPABASE_SERVICE_ROLE_KEY`, `ANTHROPIC_API_KEY`, `WORKER_TOKEN`; `node stage.mjs` then `fly deploy`.
3. Supabase secrets: `CLIP_WORKER_TOKEN` (same as WORKER_TOKEN), optional `CLIP_WORKER_URL`, `CLIP_FLY_MONTHLY_USD` (default 10),
   `CLIPPING_ACCESS` (owner = default | all | off).
4. Deploy `clipping-api` and `maestro-api`.
5. Upload gameplay (`--upload`, above).

Open to everyone later: `CLIPPING_ACCESS=all`. Close: `off`.

## Cutout edges

MediaPipe selfie segmentation with temporal smoothing, a feathered edge and a light shadow. If the edges look bad on real
streams, the upgrade is Robust Video Matting on a GPU (needs the owner's OK and a cost estimate first).
