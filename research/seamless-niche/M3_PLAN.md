# Built (staging), 2026-10-23: RunPod serverless GPU, Fly CPU fallback

Nothing is in production:
- no migration, no function deploy, no Supabase secrets;
- the Long Form app `zyvo-render` is untouched;
- nothing on main.

The M3 staging spend: **$0.235 of the $2.50** (in the BUILD_PLAN tally, labels "M3 staging …"). Fly's remote builder minutes for four image builds are not metered there.

## What exists

| Piece | Name / id |
|---|---|
| Fly app (registry + CPU fallback machines), no services, no always-on machine | `zyvo-cutaway-render-staging` (personal org, fra) |
| Worker image | `registry.fly.io/zyvo-cutaway-render-staging@sha256:e97788973ad799388becf59ae752c40aab91331754604c0b6e7b21496bc965ea` (tag `gpu-20261023d`, 864 MB) |
| Deploy token scoped to the staging app | `FLY_CUTAWAY_STAGING_TOKEN` in `.env.local`: RunPod pulls the image with it (user `x`); the dispatcher starts fallback machines with it |
| RunPod registry auth | `cmvlelgjk00593mjx9gycdtjw` (`zyvo-cutaway-render-staging`) |
| RunPod serverless template (env `NVIDIA_DRIVER_CAPABILITIES=all`) | `dlzqj5fgsv` for the image above |
| RunPod staging endpoint | `bt5hvrhzrynfv6`: workers 0-2, idle 5 s, FlashBoot, 15 min execution limit, GPUs RTX A4000 / RTX 4000 Ada / RTX A4500 / RTX 2000 Ada |
| Code (`scripts/cutaway/proto3d/m3/`) | `Dockerfile.gpu`, `handler.py` (RunPod), `worker.mjs` (GPU check, M2 render and mix, uploads), `buildContext.mjs`, `fly.staging.toml`, `runpodSetup.mjs`, `dispatch.mjs` (RunPod, retry, Fly fallback, spend log, cleanup), `staging.json` (the ids) |

## How to run

1. **Build:**
   - `node m3/buildContext.mjs <dir> --proto <render folder>`;
   - then, in `<dir>`, `fly deploy --build-only --push --remote-only --image-label <tag> -a zyvo-cutaway-render-staging`.
2. **Point RunPod at the new image:** `node m3/runpodSetup.mjs --image registry.fly.io/zyvo-cutaway-render-staging@sha256:<digest>`.
   - A changed template does not reach warm workers at once. Delete the endpoint first and let the script create a fresh one.
3. **Render a finished M2 run:** `node m3/dispatch.mjs --run <dir with layout.json and voice/> --out <dir>`, with these options:
   - `--secs N`: a short clip;
   - `--gpu-wait S`: how long a job may wait for a GPU;
   - `--endpoint ID`;
   - `--bad-input`;
   - `--allow-full-cpu`: a full-length CPU fallback (refused by default in staging).

## Measured on staging

| Test | Result |
|---|---|
| **(a) A full 30 s video** (traffic light, 36.8 s with the end card) | **Done on an RTX A4500:** cold start in the queue 84 s (fresh endpoint), render 153 s, finish and upload 47 s, job 212 s, **≤ $0.048**. Picture identical to the local render, frame for frame. An earlier run on an L4 (24 GB tier) rendered in 84 s, job 112 s, ≤ $0.031. |
| **(b) A broken job** | `RENDER_FAILED` ("layout.parts.map is not a function"), retried once, failed again, recorded as "would be refunded": $0.003. A real case came up too: an upload over the test bucket's 50 MB limit failed both attempts and was recorded the same way. |
| **(c) RunPod down** (a non-existent endpoint) | Submit refused (404), retried once, then the **Fly CPU fallback** rendered a 0.5 s clip on performance-8x (SwiftShader): 3.2 s a frame, 87 s of machine time, $0.008. |

## What the tests found and fixed

- **RunPod gives out compute-only GPU slices.** RunPod schedules by price tier. The 24 GB tier (L4, A5000, 3090) also hands out MIG slices: one job got a slice of an RTX PRO 6000 Blackwell. A slice has no graphics, so WebGL fell back to Mesa's software renderer.
  - The endpoint now uses the 16 GB workstation tier ($0.58/h): A4000, RTX 4000 Ada, A4500, RTX 2000 Ada.
  - The worker checks the GPU on every job: EGL, then EGL limited to NVIDIA, then Vulkan. Software rendering fails the job with `NO_GPU`, listing the devices and GPUs it found.
  - The dispatcher retries a `NO_GPU` job once on RunPod, then falls back to Fly.
  - The cost of the tier: the A4500 renders at 0.14 s a frame against the L4's 0.07, so a 30 s video takes about 2.5 minutes to render instead of 1.5.
- **The driver capabilities go in the template's environment, not only in the image.**
- **Chrome needs `--no-sandbox` on the Fly CPU fallback:** it runs as root in a container.
- **A whole video on one CPU machine takes 2+ hours.** Staging refuses a full-length CPU fallback unless asked, and production must split it over 10 machines (section 9; not built in staging).

## Left for production (each waits for your go)

1. **The queue table:** a `cutaway_render_jobs` migration (status, attempts, worker host, cost, heartbeat), a claim RPC, and the watchdog cron.
2. **cutaway-api integration:**
   - start: charge, the job row, the job JSON, `/run`;
   - a status poll;
   - a callback that settles or refunds once.
   The planner itself still runs on the laptop: its machine is section 7.
3. **Secrets in Supabase:**
   - `RUNPOD_API_KEY` (the production key);
   - the endpoint id;
   - the Fly token scoped to the production render app;
   - the image digest.
4. **Production infrastructure:**
   - a production Fly app and RunPod endpoint, separate from staging;
   - a storage bucket without the 50 MB limit for the finished videos (like `long-form-renders`, 1 GB, upload by TUS);
   - the Fly fallback split over 10 machines.
5. **Monitoring:** `NO_GPU` and fallback counts in the alerts (LAUNCH_CHECKLIST.md section 5).

# Update 2026-10-23: the GPU test passed, so M3 is built on RunPod, with Fly as the fallback

Measured on one RunPod NVIDIA L4 pod (Secure Cloud, $0.59/h), with `m3/gpuTest.mjs`. Three pods ran: $0.073 in total, and every pod was deleted.

| | |
|---|---|
| **GPU WebGL** | **Yes.** ANGLE on EGL reports "NVIDIA L4/PCIe/SSE2, OpenGL ES 3.2" and renders the scene exactly like the approved local render. ANGLE on Vulkan also reports the GPU, but loses the WebGL context on our scene (the frames come out black), so EGL is the flag set used. Chrome's default flags fall back to SwiftShader (software): that is what the check guards against. |
| **Seconds per frame** | **0.0725** (1080p, full quality, including frame capture), against 3.2-4.1 on CPU. |
| **Whole 30 s car wash (35.8 s, 1,074 frames)** | **82 s** of rendering, after a 3.8 s page load. |
| **Cold start** | The pod was running 16 s after the request. Installing Chrome and the packages took 32-60 s; in production that is baked into the image, so the start is about 15 s (the image pull is not billed on serverless). |
| **Cost per video (render and mix, serverless L4 at $0.69/h)** | **$0.024 for 30 s, $0.035 for 60 s**, start-up included. |
| **Availability** | One request was refused: "no instances currently available" for the L4 in Secure Cloud. Production accepts several 24 GB-class GPUs (L4, RTX A5000, RTX 4000 Ada, RTX A4000) and falls back to the Fly CPU render (section 9) when none are free. |

The decision rule (your rule): GPU WebGL works and a 30 s render takes about 1.5 minutes, well under 5. So M3 is built on a RunPod serverless endpoint, with the Fly split render as the fallback.

# Cutaway M3: rendering on our render server (plan, not built)

Written 2026-10-23. Nothing is deployed and nothing has been spent on the server.

## 1. What our render server is

| | |
|---|---|
| **Name** | The Zyvo render worker (`render-worker/`, npm `zyvo-render-worker`), Fly.io app **`zyvo-render`**, region `fra` (Frankfurt). |
| **Provider** | Fly.io Machines. There is no always-on server: the edge function starts **one machine per job** through the Machines API (`auto_destroy: true`, `restart: no`, `--once`). The machine claims its job from the database, renders, uploads, calls back, and is destroyed. |
| **Machine (Long Form)** | `performance-8x`: **8 dedicated CPUs, 16 GB RAM, no GPU**. Set in the API call (`supabase/functions/long-form-render/index.ts:65`), not in fly.toml. Fruit, Blocky and the old Cutaway "final" use `performance-4x`, 8 GB. |
| **Image** | `node:22-bookworm-slim` + ffmpeg + Deno (for the overlay drawing). **No Chrome** in the Long Form image. Chromium (Playwright) exists only in the Content Machine's `cm-slides` image. |
| **Deploy** | Manual (`docs/phase6f/fly-deploy.md`): `fly deploy --app zyvo-render --build-only --push`, then the image digest is pinned in the Supabase secret `FLY_RENDER_IMAGE`. No CI. |
| **How Long Form sends jobs** | Edge function `long-form-render` (`start`):<ol><li>inserts a row in `long_form_render_jobs`;</li><li>starts a machine with `RENDER_JOB_HINT=<jobId>`;</li><li>the worker claims the job with the RPC `claim_long_form_render_job` (`FOR UPDATE SKIP LOCKED`) and sends a heartbeat every 20 s;</li><li>it uploads to the `long-form-renders` bucket (TUS);</li><li>it calls `finish-long-form-render`, which writes the cost ledger and settles the credits.</li></ol>A pg_cron watchdog runs every 2 minutes and handles machines that never started (150 s), stale heartbeats (300 s) and retries. Videos over 3 minutes are split into up to 4 chunk machines. |
| **Its cost** | `MACHINE_USD_PER_SECOND = 0.0000957` for performance-8x, about $0.34 an hour. Fly's pricing page puts performance-1x (2 GB) at $33 per 30 days, so performance-8x is about $0.37 an hour and performance-16x about $0.73 an hour. |
| **GPU** | **Fly no longer offers GPU machines.** It deprecated them as of 31 July 2026, and its GPU docs now redirect to its "We were wrong about GPUs" post. |

## 2. Measured render speed (free, on this laptop)

`m2/renderBench.mjs`: 60 frames of the finished car wash video, in headless Chrome. "Software" is SwiftShader, the only WebGL a CPU-only machine has. The laptop is a Ryzen 7 7735HS, 8 cores and 16 threads.

| Setup | Seconds per frame |
|---|---|
| Laptop GPU (integrated Radeon), 1080p | **0.27** |
| Software, 1080p, full quality, one Chrome | 4.08 |
| Software, 1080p, full quality, 4 Chromes in parallel (throughput) | **3.22** |
| Software, 1080p, lighter shadows and ambient occlusion | 3.67 (only 10% faster) |
| Software, 720p | 2.09 |
| Software, 720p, lite, 4 Chromes in parallel (throughput) | **1.37** |

- **Software rendering is 12-15 times slower than even an integrated GPU.**
- Most of the cost is the pixel work. Lighter shadows and ambient occlusion save only 10%; 720p saves about 55%.
- A 30 s video is about 32 s with its end card, which is **960 frames**. A 60 s video is about **1,860 frames**.

Fly's dedicated vCPUs are slower than this laptop's cores. My estimate: performance-16x is about 0.75 of this laptop, and performance-8x about 0.4. A $0.50 run on the test app measures it exactly (section 6).

## 3. The options: cost per video and the user's wait

Render only: the plan, voice and checks come on top (section 7).

| Option | 30 s: render cost | 30 s: user waits for the render | 60 s: render cost | 60 s: wait |
|---|---|---|---|---|
| A. Today's Long Form machine (performance-8x), 1080p, one machine | ~$0.79 | **~2.1 h** | ~$1.53 | ~4.2 h |
| B. performance-16x, 1080p, one machine | ~$0.84 | ~70 min | ~$1.62 | ~2.2 h |
| **C. performance-16x, 1080p, split over 10 machines** (as Long Form splits long videos) | **~$0.96** | **~9 min** | **~$1.74** | **~15 min** (~9 min on 20 machines) |
| D. 720p lite + upscale, performance-16x × 8 | ~$0.45 | ~6 min | ~$0.80 | ~9 min |
| E. A GPU machine on Fly | not offered | | | |
| F. A GPU elsewhere (an L4 on Modal or RunPod, about $0.80/h), one machine | **~$0.04** (estimate) | ~3-4 min | ~$0.06 | ~5-6 min |

Notes:
- Splitting doesn't make the render cheaper. It costs the same machine time, plus about $0.012 per extra machine for booting and loading the page, and it cuts the wait.
- D is about half the cost of C, but the upscaled 720p is softer than the video you passed at Gate 2. It should only be considered after you've looked at a side-by-side.
- F is an estimate, not a measurement: an L4 should be well over 3 times faster than this laptop's integrated GPU, about 0.1 s a frame including capture. It is 20-25 times cheaper to render, but it means a second provider. It's here as the option to keep in mind, not the recommendation, because you asked for our existing server.

## 4. How the Cutaway renderer runs there

- **Its own Fly app, `zyvo-cutaway-render`.** It has its own image, its own machines and its own secrets, and the same Fly organisation and region (`fra`) as Long Form.
- **The image:**
  - `node:22-bookworm-slim` with ffmpeg, Chromium (Playwright's Chromium, as in `cm-slides`) and puppeteer-core;
  - the R1 assets (Poly Haven textures and HDRI, fetched at build time by `fetchAssets.mjs`, about 60 MB);
  - the kit and M2 code;
  - the **caption font** (Lilita One, OFL) in `assets/fonts`, and the sound library (`assets/sfx`: chime, rain, dirt and the rest).
- **Rendering** is `render.mjs` with `SOFTWARE_GL=1` (`--use-angle=swiftshader`), 2-4 Chromes per machine.
- **Each chunk machine renders a frame range** to an MP4 segment (libx264 CRF 18, the same as today) and uploads it.
- **A final "mix" machine** (performance-2x is enough):
  - joins the segments with a stream copy;
  - burns the captions (the ASS file, as today);
  - mixes the voice, the sound cues, the rain and the chime, as `make.mjs` does now;
  - writes the web copy and the end-card and no-end-card versions;
  - runs the measured checks (saturation, the scene-cut score);
  - uploads to a private `cutaway-renders` bucket, then calls back.

## 5. Long Form must never be slowed or blocked

- **Separate app and separate machines**, so no Long Form machine is ever shared. Each job gets fresh machines, so jobs can't queue behind each other on one machine.
- **A Cutaway concurrency cap.** `cutaway_settings.max_render_machines` starts at 12, about 192 CPUs. Above it, Cutaway jobs wait in their own queue with the status "in line"; Long Form has no such cap.
- **Fly organisation limits are shared.** The first step is to check our organisation's CPU limit with Fly support, and set the Cutaway cap well below it, so Long Form always has room. If Fly refuses a Cutaway machine, the job waits and retries; it never takes Long Form's place.
- **A separate queue table** (`cutaway_render_jobs`), separate RPCs, and a separate watchdog. Nothing touches `long_form_render_jobs`.

## 6. The test setup, away from the live machines

- **Its own Fly app, `zyvo-cutaway-render-staging`.** Images are tagged `staging`, and the app has its own Fly token scoped to it.
- **Test keys:** the test Anthropic and ElevenLabs keys (LAUNCH_CHECKLIST.md section 6).
- **Data:** jobs carry `env = 'test'`, and outputs go to the `cutaway-renders/test/` prefix.
  - One Supabase project serves production and previews, so test rows are separated by that column and never billed.
  - Test runs are owner-only, started from localhost or a preview.
- **The first test spend, on your go:**
  - one 30 s video split over 4 machines, about $0.50, which measures Fly's real speed per frame;
  - then one forced failure and one machine killed mid-render, to check the retry and the refund.

## 7. Where each step runs

| Step | Where | Why |
|---|---|---|
| Auth, the quote (premade or custom), the kit check, charging the credits, creating the job, status, refunds | Supabase edge function `cutaway-api` | Short calls; the existing patterns. |
| Script, fact-check, scene plan, solver, repair, voice, timeline checks, preview stills and the vision check | **A "plan" machine on the Cutaway app** (performance-4x, a few minutes) | The Claude calls take 1-4 minutes each, which is too long for an edge function. The preview stills need Chrome. The planner is the M2 Node code as it runs today. |
| Render chunks | Chunk machines (performance-16x) | Option C. |
| Final mix and checks, upload | A mix machine (performance-2x) | ffmpeg only. |
| Settling, refunds, the ledger, alerts | Edge function `finish-cutaway-render` (the callback) | As Long Form does. |

- The plan machine costs about $0.03 (4 minutes of performance-4x with the preview stills).
- The API keys reach the machines as per-machine env from the Supabase secrets, as Long Form's env does today.

## 8. Queue, retries and failure

- **The table:** `cutaway_render_jobs`.
  - Columns: run id, user, env, status (`queued`, `planning`, `rendering`, `mixing`, `done`, `failed`), stage, attempt, `max_attempts = 2`, machine ids, heartbeat, chunk rows, cost.
  - Jobs are claimed with `FOR UPDATE SKIP LOCKED`, as in Long Form.
- **Heartbeat** every 20 s.
- **Watchdog** (pg_cron every 2 minutes):
  - a machine that hasn't started in 150 s is restarted;
  - a heartbeat older than 300 s means the stage is retried.
- **Retry once.** A chunk that fails is re-rendered once, on its own (the other chunks are kept). A plan that fails is retried once. A second failure fails the job.
- **Then refund.** On a terminal failure, the callback (or the watchdog) refunds the credits once, keyed by the run id:
  - the user sees a plain message;
  - the admin is alerted if the failure rate passes the threshold (LAUNCH_CHECKLIST.md section 5).
- **A hard timeout:** 45 minutes from start to the end of the mix, then fail and refund.

## 9. The recommendation: option C on Fly

**A separate `zyvo-cutaway-render` app on Fly, 1080p at full quality, each video split over 10 performance-16x machines (20 for 60 s videos), a plan machine before and a mix machine after.**

- It keeps the quality you passed at Gate 2.
- It stays on our existing provider and deploy path.
- It leaves Long Form untouched.
- The user waits about 9-15 minutes for the render, on top of the plan: about 4 minutes for a new layout, about 1.5 minutes for a saved one.

### Monthly cost

The mix assumed: 60% saved layouts and 40% new, 70% 30 s videos and 30% 60 s.

| | Per video (average) | 100 videos a month | 1,000 videos a month |
|---|---|---|---|
| Claude and ElevenLabs (planner, voice, checks) | $0.63 | $63 | $630 |
| Fly: plan machine, render chunks, mix (option C) | $1.22 | $122 | $1,220 |
| **Total (option C)** | **$1.85** | **$185** | **$1,850** |
| For comparison: option D (720p lite and upscale) | $1.22 | $122 | $1,220 |
| For comparison: option F (an L4 GPU elsewhere) | ~$0.72 | ~$72 | ~$720 |

- No fixed monthly cost: machines exist only while they work, the staging app idles at $0, and images take a few cents of registry storage.
- **The credit prices need a second look.** They were set at 2.8 times the planned cost before the render cost was known. On a CPU render, the render is about two thirds of the cost of each video. That is a decision for M4, with the measured Fly speed from the $0.50 test.

## 10. What I need from you

- A go for the M3 build on the staging app, as above.
- A go for the first test spend (about $0.50, then about $2 for the retry and failure tests).
- Whether to also measure option F once, with a $1 test on an L4 GPU elsewhere, as the fallback if the Fly render cost is too high.
