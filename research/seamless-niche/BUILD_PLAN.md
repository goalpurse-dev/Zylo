# Cutaway Explainer, option A (procedural blocky 3D): build plan

Rules for every milestone:
- no paid call without asking first with the exact cost;
- no deploy;
- the live Cutaway pipeline is not touched until M4;
- every milestone ends with something you review before the next one starts.

Work happens in the laptop-transfer worktree (`C:\Users\Public\Zylo-cutaway`). Research files go in `research/seamless-niche/`.

## M1: the look and one full video (about 1 week)

**What I build**
1. **Three look frames** of the same landfill moment, at the home angle, one per lighting and material style. You pick one (or a mix) before anything is animated. *Review 1.*
2. **The full landfill video, hand-built in the chosen look:**
   - **Script and audio:** the existing 94-word script and voice_A at its native pace (36.3 s), with one-word captions and the two number cards ("37 YEARS", "480 LANDFILLS").
   - **Sound:** the chime and event sounds from the committed library, re-mixed locally at −20 dB under the measured voice, with each sound placed on its animation.
   - **Camera:** one home angle with the creator's rhythm:
     - a slow drift all the time;
     - fast push-ins or pull-outs (0.6–1.0 s, ease in, quick stop) only between beats, about one per 10 s;
     - close-ups only on parts the voice names.
   - **Animations:**
     - the pit dug (dirt flying to a pile);
     - the truck reversing in and tipping;
     - bags falling with a squash;
     - juice seeping into the soil;
     - the clay base wiping in;
     - the liner unrolling;
     - the drain pipe growing along its path to a tank that pops in, with juice draining through it;
     - trash layers and soil covers stacking;
     - a light dip for "decades later";
     - the gas pipe growing and the flare lighting;
     - generator boxes popping in with a hum;
     - the grass cap wiping over the top;
     - life popping in at the end (workers, a bird, a sign).
   - **Premium finish:**
     - soft shadows, ambient occlusion and image-based light;
     - bevelled blocks and bright clean colours;
     - tone mapping and anti-aliasing;
     - optional bloom on the flame.
   - **Output:** 1080×1920, 30 fps; 60 fps if you want it, which is free locally, about 1 min more render.
3. **A halfway check:** a 10 s preview of the first beats in the final look, so the timing and camera are approved before the rest is animated. *Review 2.*

The full video is *Review 3*.

**Cost:** $0. The voice, captions, cards and sound library are reused, and the rendering runs on this laptop.
- If a sound we need isn't in the library (a truck engine, a reverse beep), each new ElevenLabs effect costs about $0.01–0.03. I'll ask with the exact figure first.

**Risks**
- "Premium" may take a few look rounds: AO and shadow tuning, bevel sizes, colour balance.
- The trimmed script runs 36.3 s, not 30.
- Hand-placed timing is exact for this video but doesn't prove automation yet; M2 does.

## M2: parts kit + scene planner (about 2–3 weeks)

**What I build**
1. **A parts kit for "yard + soil cut" topics, about 30–40 parametric parts:**
   - ground block with layers and a cut face; pits, trenches and holes;
   - water and waste bodies with a level;
   - pipes along any path; tanks, boxes and cylinders; sheets and liners; slabs and walls;
   - a parametric house, trees, rocks and gravel;
   - vehicles: dump truck, car, pump truck, roller, excavator;
   - blocky people with idle moves;
   - chunky bags and boxes;
   - particles: drips, rain, dust, steam, gas, flow dots, bubbles.
2. **Animation verbs:** pop, grow-along, wipe, fill, drain, drop, rise, drive, tip, flow, colour-shift and light-dip. Each has the easing measured in ANIMATION_STUDY.md.
3. **A scene file format:**
   - the world;
   - the parts and their settings;
   - per beat, which part does what on which word.
   - A code layout solver places parts on a grid so nothing overlaps.
4. **An automatic camera director**, built from the beats:
   - home angle;
   - focus boxes taken from the named parts;
   - fast moves at sentence starts, at most about one per 10 s;
   - drift in between.
5. **The planner:**
   - the existing script planner and critic;
   - one more Claude call that writes the scene file using only kit parts (or simple box-built props), checked against the format with one repair round;
   - topic suggestions limited to what the kit can build.
6. **Proof:** two new topics (for example septic tank and swimming pool) from script to video with no hand edits. *Review.*

**Costs (asked before each run)**
- Per proof topic: planner + critic + scene file ≈ $0.30–0.40, voice ≈ $0.03, new sound effects ≈ $0–0.05. About **$0.40 per topic**.
- Prompt tuning while building: likely 5–10 planner runs, **about $1.50–3**.
- Optional vision check of rendered frames: about $0.012 per frame.

**Risks**
- The LLM's spatial sense: mitigated by the layout solver and the grid.
- Topic coverage: each topic family needs its parts.
- Animation timing that reads well without hand-tuning.

## M3: rendering in production (about 1 week: test both, then recommend)

**What I build and measure**
1. **In-browser rendering:**
   - three.js on the user's GPU, stepped frame by frame (not real time);
   - encoded in the tab with WebCodecs (H.264) into MP4 and uploaded in chunks so it can resume.
   - Measured on this laptop; you test it on your phones (no test projects on your account).
2. **Server rendering:**
   - headless Chrome + three.js in the render worker (Fly.io) with software GL;
   - and one GPU option (a serverless GPU, price to be confirmed).
3. **A comparison table:** cost, speed, reliability, weak phones, a closed tab, background tabs, iOS Safari, output consistency.

**What I expect (to be confirmed by the test)**
- **Browser:** $0 compute and fast on desktops (10 s took 17 s here), but:
  - background tabs are throttled;
  - closing the tab stops the render (chunked upload lets it resume when the user comes back);
  - weak phones can be slow or run out of memory;
  - iOS Safari support for WebCodecs needs checking.
- **Server:** reliable and works for everyone, but costs about $0.05–0.30 per video (CPU, 5–25 min) and needs Chrome in the worker image.
- **Likely recommendation:**
  - the browser renders when a quick 2-second benchmark passes and the tab stays open;
  - otherwise the server finishes the job from the last uploaded chunk.

**The owner's note (M1):** every look we have picked needs a GPU (R1: about 40 ms per frame on this laptop, 3–6 s per frame on CPU). M3 plans for a GPU, either the user's browser or a GPU server, not for lighter settings. The comparison table includes the GPU render cost per 30 s and per 60 s video.

**Costs:** a few test renders on a Fly machine, about $0.05–0.20 in total, and an optional GPU trial of about $0.10–0.50. I'll ask with exact figures first.

**Risks:** browser differences, memory on phones, and the time a 60 s render takes on CPU.

## M4: template + beta (about 1 week)

**What I build**
1. **The Cutaway Explainer template in the toolshell:**
   - the same left/right layout and green accent;
   - the topic picker limited to what the kit can build;
   - the approval stop kept (look at the first frames before the full render).
2. **Credit price at 2.5–3× real cost.** At ≈ $0.45 / $0.75 real cost, that's ≈ **42–50 credits for 30 s** and **70–84 credits for 60 s** (EUR 18 = 750 credits). Final numbers come from the M2 and M3 measurements.
3. **Live for your account only:** a feature flag on your user. Production rendering as chosen in M3.
4. **Monitoring:** cost per job logged, a spend cap, failed renders refunded.

**Costs:** deploys and live tests only on your say.

**Risks:** queueing and long renders, the first real users' topics falling outside the kit, refund paths.

## Timeline

| Milestone | Estimate | Ends with your review of |
|---|---|---|
| M1 | ~1 week | 3 look frames → 10 s preview → full landfill video |
| M2 | ~2–3 weeks | 2 new topics made with no hand edits |
| M3 | ~1 week | the render comparison and a recommendation |
| M4 | ~1 week | the template live for your account only |

The total is about 5–6 weeks of sessions.

## M2 spend tally (owner pre-approved $10 on 2026-10-21, $8 more for the Gate 2 tuning round on 2026-10-22, $3 for the M2 finish, $5 for the cost round on 2026-10-23 and $10 for the production round on 2026-10-24)

Every paid call for M2: date, what, model or service, cost (from `work/m2spend.jsonl`, rebuilt by `m2/tally.mjs`). Running total at the bottom.

| Date | What | Service | Cost |
|---|---|---|---|
| 2026-10-21 | script | Claude Sonnet 5.5 | $0.0533 |
| 2026-10-21 | fact-check (4 web searches) | Claude Sonnet 5.5 | $0.0806 |
| 2026-10-21 | scene plan: refused (400), not billed | Claude Sonnet 5.5 | $0.00 |
| 2026-10-21 | script | Claude Sonnet 5.5 | $0.0470 |
| 2026-10-21 | fact-check | Claude Sonnet 5.5 | $0.0107 |
| 2026-10-21 | scene plan: refused (400), not billed | Claude Sonnet 5.5 | $0.00 |
| 2026-10-21 | scene plan | Claude Sonnet 5.5 | $0.2184 |
| 2026-10-21 | scene repair | Claude Sonnet 5.5 | $0.0792 |
| 2026-10-21 | fact research: connection dropped (ECONNRESET); may be billed | Claude Sonnet 5.5 | ≤ $0.15 (est.) |
| 2026-10-21 | fact research (8 web searches) | Claude Sonnet 5.5 | $0.1489 |
| 2026-10-21 | fact-check | Claude Sonnet 5.5 | $0.0277 |
| 2026-10-21 | scene plan: connection dropped (ECONNRESET); may be billed | Claude Sonnet 5.5 | ≤ $0.25 (est.) |
| 2026-10-21 | scene plan: connection dropped (ECONNRESET); may be billed | Claude Sonnet 5.5 | ≤ $0.25 (est.) |
| 2026-10-21 | scene plan: no connection (ENOTFOUND), never sent | Claude Sonnet 5.5 | $0.00 |
| 2026-10-21 | stream test | Claude Sonnet 5.5 | $0.0005 |
| 2026-10-22 | stream test | Claude Sonnet 5.5 | $0.0005 |
| 2026-10-22 | scene plan: connection dropped (ECONNRESET mid-stream (not logged by the old code)); may be billed | Claude Sonnet 5.5 | ≤ $0.25 (est.) |
| 2026-10-22 | scene plan | Claude Sonnet 5.5 | $0.1939 |
| 2026-10-22 | voice (ElevenLabs) | ElevenLabs | $0.0492 |
| 2026-10-22 | vision check | Claude Sonnet 5.5 | $0.0293 |
| 2026-10-22 | preview repair | Claude Sonnet 5.5 | $0.1946 |
| 2026-10-22 | vision check | Claude Sonnet 5.5 | $0.0189 |
| 2026-10-22 | scene plan | Claude Sonnet 5.5 | $0.2034 |
| 2026-10-22 | scene repair | Claude Sonnet 5.5 | $0.0965 |
| 2026-10-22 | vision check | Claude Sonnet 5.5 | $0.0274 |
| 2026-10-22 | preview repair | Claude Sonnet 5.5 | $0.1214 |
| 2026-10-22 | vision check | Claude Sonnet 5.5 | $0.0073 |
| 2026-10-22 | scene plan | Claude Sonnet 5.5 | $0.2658 |
| 2026-10-22 | vision check | Claude Sonnet 5.5 | $0.0305 |
| 2026-10-22 | preview repair | Claude Sonnet 5.5 | $0.1918 |
| 2026-10-22 | vision check | Claude Sonnet 5.5 | $0.0146 |
| 2026-10-22 | vision check | Claude Sonnet 5.5 | $0.0268 |
| 2026-10-22 | vision check | Claude Sonnet 5.5 | $0.0289 |
| 2026-10-22 | preview repair | Claude Sonnet 5.5 | $0.1497 |
| 2026-10-22 | vision check | Claude Sonnet 5.5 | $0.0265 |
| 2026-10-22 | vision check | Claude Sonnet 5.5 | $0.0262 |
| 2026-10-22 | preview repair | Claude Sonnet 5.5 | $0.1163 |
| 2026-10-22 | vision check | Claude Sonnet 5.5 | $0.0056 |
| 2026-10-22 | vision check | Claude Sonnet 5.5 | $0.0308 |
| 2026-10-22 | preview repair | Claude Sonnet 5.5 | $0.1724 |
| 2026-10-22 | vision check | Claude Sonnet 5.5 | $0.0099 |
| 2026-10-22 | vision check | Claude Sonnet 5.5 | $0.0311 |
| 2026-10-22 | preview repair | Claude Sonnet 5.5 | $0.1695 |
| 2026-10-22 | vision check | Claude Sonnet 5.5 | $0.0122 |
| 2026-10-22 | scene plan | Claude Sonnet 5.5 | $0.3443 |
| 2026-10-22 | scene repair | Claude Sonnet 5.5 | $0.1042 |
| 2026-10-22 | vision check | Claude Sonnet 5.5 | $0.0270 |
| 2026-10-22 | preview repair | Claude Sonnet 5.5 | $0.1111 |
| 2026-10-22 | vision check | Claude Sonnet 5.5 | $0.0084 |
| 2026-10-22 | script | Claude Sonnet 5.5 | $0.0350 |
| 2026-10-22 | script repair | Claude Sonnet 5.5 | $0.0493 |
| 2026-10-22 | fact research (5 web searches) | Claude Sonnet 5.5 | $0.1377 |
| 2026-10-22 | fact-check | Claude Sonnet 5.5 | $0.0279 |
| 2026-10-22 | re-anchor saved beats | Claude Sonnet 5.5 | $0.1563 |
| 2026-10-22 | voice (ElevenLabs) | ElevenLabs | $0.0572 |
| 2026-10-22 | vision check | Claude Sonnet 5.5 | $0.0303 |
| 2026-10-22 | preview repair | Claude Sonnet 5.5 | $0.1370 |
| 2026-10-22 | vision check | Claude Sonnet 5.5 | $0.0122 |
| 2026-10-22 | script | Claude Sonnet 5.5 | $0.0852 |
| 2026-10-22 | fact research (7 web searches) | Claude Sonnet 5.5 | $0.1573 |
| 2026-10-22 | fact-check | Claude Sonnet 5.5 | $0.0317 |
| 2026-10-22 | scene plan | Claude Sonnet 5.5 | $0.5955 |
| 2026-10-22 | script | Claude Sonnet 5.5 | $0.0332 |
| 2026-10-22 | fact research (4 web searches) | Claude Sonnet 5.5 | $0.1218 |
| 2026-10-22 | fact-check | Claude Sonnet 5.5 | $0.0284 |
| 2026-10-22 | re-anchor saved beats | Claude Sonnet 5.5 | $0.1540 |
| 2026-10-22 | vision check | Claude Sonnet 5.5 | $0.0289 |
| 2026-10-22 | preview repair: connection dropped (stream error: {"details":null,"type":"invalid_request_error","message":"Your credit balance is too low to access the Anthropic API. Please go to Plans & Billing to upgrade or purchase credits."}); may be billed | Claude Sonnet 5.5 | ≤ $0.25 (est.) |
| 2026-10-22 | preview repair: refused (400), not billed | Claude Sonnet 5.5 | $0.00 |
| 2026-10-22 | voice (ElevenLabs) | ElevenLabs | $0.1032 |
| 2026-10-22 | voice (ElevenLabs) | ElevenLabs | $0.0578 |
| 2026-10-22 | stream test | Claude Sonnet 5.5 | $0.0005 |
| 2026-10-22 | voice (ElevenLabs) | ElevenLabs | $0.0842 |
| 2026-10-22 | vision check | Claude Sonnet 5.5 | $0.0326 |
| 2026-10-22 | preview repair | Claude Sonnet 5.5 | $0.1671 |
| 2026-10-22 | vision check | Claude Sonnet 5.5 | $0.0124 |
| 2026-10-22 | preview repair | Claude Sonnet 5.5 | $0.1574 |
| 2026-10-22 | vision check | Claude Sonnet 5.5 | $0.0089 |
| 2026-10-22 | vision check | Claude Sonnet 5.5 | $0.0297 |
| 2026-10-22 | preview repair | Claude Sonnet 5.5 | $0.1849 |
| 2026-10-22 | vision check | Claude Sonnet 5.5 | $0.0086 |
| 2026-10-22 | script | Claude Sonnet 5.5 | $0.0562 |
| 2026-10-22 | fact research (5 web searches) | Claude Sonnet 5.5 | $0.1099 |
| 2026-10-22 | fact-check | Claude Sonnet 5.5 | $0.0251 |
| 2026-10-22 | scene plan | Claude Sonnet 5.5 | $0.2960 |
| 2026-10-22 | scene repair | Claude Sonnet 5.5 | $0.1118 |
| 2026-10-22 | voice (ElevenLabs) | ElevenLabs | $0.0526 |
| 2026-10-22 | vision check | Claude Sonnet 5.5 | $0.0290 |
| 2026-10-22 | preview repair | Claude Sonnet 5.5 | $0.1429 |
| 2026-10-22 | vision check | Claude Sonnet 5.5 | $0.0107 |
| 2026-10-22 | post text | Claude Sonnet 5.5 | $0.0027 |
| 2026-10-22 | script | Claude Sonnet 5.5 | $0.0548 |
| 2026-10-22 | re-anchor words | Claude Sonnet 5.5 | $0.0020 |
| 2026-10-22 | voice (ElevenLabs) | ElevenLabs | $0.0500 |
| 2026-10-22 | vision check | Claude Sonnet 5.5 | $0.0319 |
| 2026-10-22 | preview repair | Claude Sonnet 5.5 | $0.1607 |
| 2026-10-22 | vision check | Claude Sonnet 5.5 | $0.0083 |
| 2026-10-22 | scene plan | Claude Sonnet 5.5 | $0.2437 |
| 2026-10-22 | vision check | Claude Sonnet 5.5 | $0.0302 |
| 2026-10-22 | preview repair | Claude Sonnet 5.5 | $0.1354 |
| 2026-10-22 | vision check | Claude Sonnet 5.5 | $0.0128 |
| 2026-10-22 | scene plan | Claude Sonnet 5.5 | $0.3376 |
| 2026-10-22 | scene repair | Claude Sonnet 5.5 | $0.1245 |
| 2026-10-22 | vision check | Claude Sonnet 5.5 | $0.0290 |
| 2026-10-22 | preview repair | Claude Sonnet 5.5 | $0.1680 |
| 2026-10-22 | vision check | Claude Sonnet 5.5 | $0.0117 |
| 2026-10-22 | script | Claude Sonnet 5.5 | $0.0515 |
| 2026-10-22 | fact research (8 web searches) | Claude Sonnet 5.5 | $0.1496 |
| 2026-10-22 | fact-check | Claude Sonnet 5.5 | $0.0308 |
| 2026-10-22 | scene plan | Claude Sonnet 5.5 | $0.2921 |
| 2026-10-22 | scene repair | Claude Sonnet 5.5 | $0.1355 |
| 2026-10-22 | script | Claude Sonnet 5.5 | $0.0626 |
| 2026-10-22 | fact research (4 web searches) | Claude Sonnet 5.5 | $0.1017 |
| 2026-10-22 | fact-check | Claude Sonnet 5.5 | $0.0245 |
| 2026-10-22 | scene plan | Claude Sonnet 5.5 | $0.1335 |
| 2026-10-22 | scene repair | Claude Sonnet 5.5 | $0.0705 |
| 2026-10-22 | voice (ElevenLabs) | ElevenLabs | $0.0534 |
| 2026-10-22 | script | Claude Sonnet 5.5 | $0.0499 |
| 2026-10-22 | fact research (6 web searches) | Claude Sonnet 5.5 | $0.1332 |
| 2026-10-22 | fact-check | Claude Sonnet 5.5 | $0.0278 |
| 2026-10-22 | scene plan | Claude Sonnet 5.5 | $0.3355 |
| 2026-10-22 | scene repair | Claude Sonnet 5.5 | $0.1395 |
| 2026-10-22 | voice (ElevenLabs) | ElevenLabs | $0.0502 |
| 2026-10-22 | vision check | Claude Sonnet 5.5 | $0.0274 |
| 2026-10-22 | preview repair | Claude Sonnet 5.5 | $0.2512 |
| 2026-10-22 | vision check | Claude Sonnet 5.5 | $0.0082 |
| 2026-10-22 | vision check | Claude Sonnet 5.5 | $0.0268 |
| 2026-10-22 | preview repair | Claude Sonnet 5.5 | $0.1010 |
| 2026-10-22 | vision check | Claude Sonnet 5.5 | $0.0101 |
| 2026-10-22 | voice (ElevenLabs) | ElevenLabs | $0.0490 |
| 2026-10-22 | vision check | Claude Sonnet 5.5 | $0.0263 |
| 2026-10-22 | preview repair | Claude Sonnet 5.5 | $0.1772 |
| 2026-10-22 | vision check | Claude Sonnet 5.5 | $0.0131 |
| 2026-10-22 | scene plan | Claude Sonnet 5.5 | $0.2667 |
| 2026-10-22 | scene repair | Claude Sonnet 5.5 | $0.1148 |
| 2026-10-22 | vision check | Claude Sonnet 5.5 | $0.0282 |
| 2026-10-22 | preview repair | Claude Sonnet 5.5 | $0.1469 |
| 2026-10-22 | vision check | Claude Sonnet 5.5 | $0.0053 |
| 2026-10-22 | script | Claude Sonnet 5.5 | $0.0666 |
| 2026-10-22 | fact research (6 web searches) | Claude Sonnet 5.5 | $0.1301 |
| 2026-10-22 | fact-check | Claude Sonnet 5.5 | $0.0279 |
| 2026-10-22 | scene plan | Claude Sonnet 5.5 | $0.3538 |
| 2026-10-22 | voice (ElevenLabs) | ElevenLabs | $0.0584 |
| 2026-10-22 | vision check | Claude Sonnet 5.5 | $0.0286 |
| 2026-10-22 | preview repair | Claude Sonnet 5.5 | $0.3660 |
| 2026-10-22 | vision check | Claude Sonnet 5.5 | $0.0160 |
| 2026-10-22 | script | Claude Sonnet 5.5 | $0.0432 |
| 2026-10-22 | fact research (5 web searches) | Claude Sonnet 5.5 | $0.1227 |
| 2026-10-22 | fact-check | Claude Sonnet 5.5 | $0.0261 |
| 2026-10-22 | scene plan | Claude Sonnet 5.5 | $0.2001 |
| 2026-10-22 | voice (ElevenLabs) | ElevenLabs | $0.0508 |
| 2026-10-22 | vision check | Claude Sonnet 5.5 | $0.0268 |
| 2026-10-22 | preview repair | Claude Sonnet 5.5 | $0.2128 |
| 2026-10-22 | vision check | Claude Sonnet 5.5 | $0.0151 |
| 2026-10-23 | voice (ElevenLabs eleven_flash_v2_5) | ElevenLabs | $0.0254 |
| 2026-10-23 | voice (ElevenLabs eleven_turbo_v2_5) | ElevenLabs | $0.0254 |
| 2026-10-23 | vision check | Claude Sonnet 5.5 | $0.0025 |
| 2026-10-23 | vision check | Claude Sonnet 5.5 | $0.0022 |
| 2026-10-23 | vision check | Claude Sonnet 5.5 | $0.0020 |
| 2026-10-23 | vision check | Claude Sonnet 5.5 | $0.0023 |
| 2026-10-23 | vision check | Claude Sonnet 5.5 | $0.0021 |
| 2026-10-23 | vision check | Claude Sonnet 5.5 | $0.0022 |
| 2026-10-23 | re-anchor words (test) | Claude Sonnet 5.5 | $0.0001 |
| 2026-10-23 | post text (test) | Claude Sonnet 5.5 | $0.0001 |
| 2026-10-23 | post text (test) | Claude Sonnet 5.5 | $0.0001 |
| 2026-10-23 | post text (test) | Claude Sonnet 5.5 | $0.0003 |
| 2026-10-23 | re-anchor words (test) | Claude Sonnet 5.5 | $0.0020 |
| 2026-10-23 | post text (test) | Claude Sonnet 5.5 | $0.0025 |
| 2026-10-23 | post text (test) | Claude Sonnet 5.5 | $0.0026 |
| 2026-10-23 | post text (test) | Claude Sonnet 5.5 | $0.0027 |
| 2026-10-23 | re-anchor words (test) | Claude Sonnet 5.5 | $0.0001 |
| 2026-10-23 | script | Claude Sonnet 5.5 | $0.0623 |
| 2026-10-23 | script | Claude Sonnet 5.5 | $0.0649 |
| 2026-10-23 | re-anchor words | Claude Sonnet 5.5 | $0.0011 |
| 2026-10-23 | voice (ElevenLabs) | ElevenLabs | $0.0508 |
| 2026-10-23 | fact research (9 web searches) | Claude Sonnet 5.5 | $0.1828 |
| 2026-10-23 | vision check | Claude Sonnet 5.5 | $0.0053 |
| 2026-10-23 | fact-check | Claude Sonnet 5.5 | $0.0353 |
| 2026-10-23 | script | Claude Sonnet 5.5 | $0.0521 |
| 2026-10-23 | fact research (5 web searches) | Claude Sonnet 5.5 | $0.1368 |
| 2026-10-23 | fact-check | Claude Sonnet 5.5 | $0.0227 |
| 2026-10-23 | script | Claude Sonnet 5.5 | $0.0455 |
| 2026-10-23 | fact research (5 web searches) | Claude Sonnet 5.5 | $0.1033 |
| 2026-10-23 | fact-check | Claude Sonnet 5.5 | $0.0205 |
| 2026-10-23 | scene plan (batch) | Claude Sonnet 5.5 | $0.1666 |
| 2026-10-23 | scene plan (batch) | Claude Sonnet 5.5 | $0.1572 |
| 2026-10-23 | scene plan (batch) | Claude Sonnet 5.5 | $0.0670 |
| 2026-10-23 | scene repair | Claude Sonnet 5.5 | $0.1666 |
| 2026-10-23 | voice (ElevenLabs) | ElevenLabs | $0.0554 |
| 2026-10-23 | vision check | Claude Sonnet 5.5 | $0.0304 |
| 2026-10-23 | preview repair | Claude Sonnet 5.5 | $0.2137 |
| 2026-10-23 | vision check | Claude Sonnet 5.5 | $0.0222 |
| 2026-10-23 | voice (ElevenLabs) | ElevenLabs | $0.0522 |
| 2026-10-23 | vision check | Claude Sonnet 5.5 | $0.0271 |
| 2026-10-23 | preview repair | Claude Sonnet 5.5 | $0.1595 |
| 2026-10-23 | vision check | Claude Sonnet 5.5 | $0.0128 |
| 2026-10-23 | scene repair | Claude Sonnet 5.5 | $0.1378 |
| 2026-10-23 | voice (ElevenLabs) | ElevenLabs | $0.0524 |
| 2026-10-23 | vision check | Claude Sonnet 5.5 | $0.0281 |
| 2026-10-23 | preview repair | Claude Sonnet 5.5 | $0.1155 |
| 2026-10-23 | vision check | Claude Sonnet 5.5 | $0.0091 |
| 2026-10-23 | GPU render test (RunPod L4 pod) | Claude Sonnet 5.5 | $0.0325 |
| 2026-10-23 | GPU render test (RunPod L4 pod) | Claude Sonnet 5.5 | $0.0139 |
| 2026-10-23 | GPU render test (RunPod L4 pod) | Claude Sonnet 5.5 | $0.0269 |
| 2026-10-23 | M3 staging RunPod GPU gpu1 (FAILED) | Claude Sonnet 5.5 | $0.0031 |
| 2026-10-23 | M3 staging Fly CPU fallback cpu1 | Claude Sonnet 5.5 | $0.0034 |
| 2026-10-23 | M3 staging Fly CPU fallback cpu2 | Claude Sonnet 5.5 | $0.0031 |
| 2026-10-23 | script | Claude Sonnet 5.5 | $0.0543 |
| 2026-10-23 | fact research (3 web searches) | Claude Sonnet 5.5 | $0.0793 |
| 2026-10-23 | M3 staging RunPod GPU gpu1 (FAILED) | Claude Sonnet 5.5 | $0.0007 |
| 2026-10-23 | fact-check | Claude Sonnet 5.5 | $0.0223 |
| 2026-10-23 | scene plan | Claude Sonnet 5.5 | $0.3266 |
| 2026-10-23 | scene repair | Claude Sonnet 5.5 | $0.1097 |
| 2026-10-23 | voice (ElevenLabs eleven_flash_v2_5) | ElevenLabs | $0.0266 |
| 2026-10-23 | vision check | Claude Sonnet 5.5 | $0.0320 |
| 2026-10-23 | preview repair | Claude Sonnet 5.5 | $0.1921 |
| 2026-10-23 | vision check | Claude Sonnet 5.5 | $0.0213 |
| 2026-10-23 | preview repair | Claude Sonnet 5.5 | $0.0492 |
| 2026-10-23 | vision check | Claude Sonnet 5.5 | $0.0037 |
| 2026-10-23 | script | Claude Sonnet 5.5 | $0.0434 |
| 2026-10-23 | fact research (6 web searches) | Claude Sonnet 5.5 | $0.1234 |
| 2026-10-23 | fact-check | Claude Sonnet 5.5 | $0.0241 |
| 2026-10-23 | M3 staging Fly CPU fallback (stopped by hand) | Claude Sonnet 5.5 | $0.0594 |
| 2026-10-23 | scene plan | Claude Sonnet 5.5 | $0.2258 |
| 2026-10-23 | M3 staging RunPod GPU gpu1 (FAILED) | Claude Sonnet 5.5 | $0.0024 |
| 2026-10-23 | scene repair | Claude Sonnet 5.5 | $0.1138 |
| 2026-10-23 | voice (ElevenLabs eleven_flash_v2_5) | ElevenLabs | $0.0258 |
| 2026-10-23 | vision check | Claude Sonnet 5.5 | $0.0285 |
| 2026-10-23 | preview repair | Claude Sonnet 5.5 | $0.1156 |
| 2026-10-23 | vision check | Claude Sonnet 5.5 | $0.0117 |
| 2026-10-23 | preview repair | Claude Sonnet 5.5 | $0.0399 |
| 2026-10-23 | vision check | Claude Sonnet 5.5 | $0.0041 |
| 2026-10-23 | script | Claude Sonnet 5.5 | $0.0501 |
| 2026-10-23 | fact research (3 web searches) | Claude Sonnet 5.5 | $0.0870 |
| 2026-10-23 | fact-check | Claude Sonnet 5.5 | $0.0249 |
| 2026-10-23 | M3 staging RunPod GPU gpu1 (COMPLETED) | Claude Sonnet 5.5 | $0.0310 |
| 2026-10-23 | M3 staging RunPod GPU gpu1 (FAILED) | Claude Sonnet 5.5 | $0.0027 |
| 2026-10-23 | scene plan | Claude Sonnet 5.5 | $0.2457 |
| 2026-10-23 | scene repair | Claude Sonnet 5.5 | $0.1072 |
| 2026-10-23 | voice (ElevenLabs eleven_flash_v2_5) | ElevenLabs | $0.0278 |
| 2026-10-23 | vision check | Claude Sonnet 5.5 | $0.0342 |
| 2026-10-23 | preview repair | Claude Sonnet 5.5 | $0.1284 |
| 2026-10-23 | vision check | Claude Sonnet 5.5 | $0.0237 |
| 2026-10-23 | M3 staging RunPod GPU gpu1 (FAILED) | Claude Sonnet 5.5 | $0.0379 |
| 2026-10-23 | preview repair | Claude Sonnet 5.5 | $0.0602 |
| 2026-10-23 | vision check | Claude Sonnet 5.5 | $0.0089 |
| 2026-10-23 | script | Claude Sonnet 5.5 | $0.0512 |
| 2026-10-23 | M3 staging RunPod GPU gpu2 (FAILED) | Claude Sonnet 5.5 | $0.0295 |
| 2026-10-23 | script repair | Claude Sonnet 5.5 | $0.0386 |
| 2026-10-23 | fact research (8 web searches) | Claude Sonnet 5.5 | $0.1513 |
| 2026-10-23 | fact-check | Claude Sonnet 5.5 | $0.0313 |
| 2026-10-23 | scene plan | Claude Sonnet 5.5 | $0.3074 |
| 2026-10-23 | scene repair | Claude Sonnet 5.5 | $0.1043 |
| 2026-10-23 | voice (ElevenLabs eleven_flash_v2_5) | ElevenLabs | $0.0256 |
| 2026-10-23 | vision check | Claude Sonnet 5.5 | $0.0285 |
| 2026-10-23 | M3 staging RunPod GPU gpu1 (COMPLETED) | Claude Sonnet 5.5 | $0.0476 |
| 2026-10-23 | preview repair | Claude Sonnet 5.5 | $0.1053 |
| 2026-10-23 | vision check | Claude Sonnet 5.5 | $0.0190 |
| 2026-10-23 | M3 staging RunPod GPU gpu1 (FAILED) | Claude Sonnet 5.5 | $0.0025 |
| 2026-10-23 | M3 staging RunPod GPU gpu2 (FAILED) | Claude Sonnet 5.5 | $0.0004 |
| 2026-10-23 | preview repair | Claude Sonnet 5.5 | $0.0438 |
| 2026-10-23 | vision check | Claude Sonnet 5.5 | $0.0062 |
| 2026-10-23 | M3 staging RunPod GPU gpu1 (COMPLETED) | Claude Sonnet 5.5 | $0.0031 |
| 2026-10-23 | script | Claude Sonnet 5.5 | $0.0570 |
| 2026-10-23 | fact research (6 web searches) | Claude Sonnet 5.5 | $0.1364 |
| 2026-10-23 | fact-check | Claude Sonnet 5.5 | $0.0267 |
| 2026-10-23 | M3 staging Fly CPU fallback cpu1 | Claude Sonnet 5.5 | $0.0083 |
| 2026-10-23 | scene plan | Claude Sonnet 5.5 | $0.2793 |
| 2026-10-23 | scene repair | Claude Sonnet 5.5 | $0.1267 |
| 2026-10-23 | voice (ElevenLabs eleven_flash_v2_5) | ElevenLabs | $0.0264 |
| 2026-10-23 | vision check | Claude Sonnet 5.5 | $0.0310 |
| 2026-10-23 | preview repair | Claude Sonnet 5.5 | $0.1775 |
| 2026-10-23 | vision check | Claude Sonnet 5.5 | $0.0246 |
| 2026-10-23 | preview repair | Claude Sonnet 5.5 | $0.0351 |
| 2026-10-23 | vision check | Claude Sonnet 5.5 | $0.0033 |
| 2026-10-23 | script | Claude Sonnet 5.5 | $0.0478 |
| 2026-10-23 | fact research (7 web searches) | Claude Sonnet 5.5 | $0.1344 |
| 2026-10-23 | fact-check | Claude Sonnet 5.5 | $0.0293 |
| 2026-10-23 | scene plan | Claude Sonnet 5.5 | $0.2486 |
| 2026-10-23 | scene repair | Claude Sonnet 5.5 | $0.1352 |
| 2026-10-23 | voice (ElevenLabs eleven_flash_v2_5) | ElevenLabs | $0.0272 |
| 2026-10-23 | vision check | Claude Sonnet 5.5 | $0.0291 |
| 2026-10-23 | preview repair | Claude Sonnet 5.5 | $0.1375 |
| 2026-10-23 | vision check | Claude Sonnet 5.5 | $0.0109 |
| 2026-10-23 | vision check | Claude Sonnet 5.5 | $0.0280 |
| 2026-10-23 | preview repair | Claude Sonnet 5.5 | $0.1147 |
| 2026-10-23 | vision check | Claude Sonnet 5.5 | $0.0189 |
| 2026-10-23 | preview repair | Claude Sonnet 5.5 | $0.0377 |
| 2026-10-23 | vision check | Claude Sonnet 5.5 | $0.0056 |
| 2026-10-23 | vision check | Claude Sonnet 5.5 | $0.0299 |
| 2026-10-23 | preview repair: connection dropped (The operation was aborted due to timeout); may be billed | Claude Sonnet 5.5 | ≤ $0.25 (est.) |
| 2026-10-23 | preview repair | Claude Sonnet 5.5 | $0.2419 |
| 2026-10-23 | vision check | Claude Sonnet 5.5 | $0.0211 |
| 2026-10-23 | preview repair | Claude Sonnet 5.5 | $0.0361 |
| 2026-10-23 | vision check | Claude Sonnet 5.5 | $0.0039 |
| 2026-10-23 | script | Claude Sonnet 5.5 | $0.0639 |
| 2026-10-23 | fact research (3 web searches) | Claude Sonnet 5.5 | $0.0947 |
| 2026-10-23 | fact-check | Claude Sonnet 5.5 | $0.0238 |
| 2026-10-23 | scene plan | Claude Sonnet 5.5 | $0.2615 |
| 2026-10-23 | scene repair | Claude Sonnet 5.5 | $0.1141 |
| 2026-10-23 | voice (ElevenLabs eleven_flash_v2_5) | ElevenLabs | $0.0246 |
| 2026-10-23 | vision check | Claude Sonnet 5.5 | $0.0299 |
| 2026-10-23 | preview repair | Claude Sonnet 5.5 | $0.0843 |
| 2026-10-23 | vision check | Claude Sonnet 5.5 | $0.0113 |
| 2026-10-23 | voice (ElevenLabs eleven_multilingual_v2) | ElevenLabs | $0.0494 |
| 2026-10-23 | voice (ElevenLabs eleven_multilingual_v2) | ElevenLabs | $0.0494 |
| 2026-10-24 | vision check | Claude Sonnet 5.5 | $0.0312 |
| 2026-10-24 | preview repair | Claude Sonnet 5.5 | $0.1914 |
| 2026-10-24 | vision check | Claude Sonnet 5.5 | $0.0246 |
| 2026-10-24 | preview repair | Claude Sonnet 5.5 | $0.0657 |
| 2026-10-24 | vision check | Claude Sonnet 5.5 | $0.0032 |
| 2026-10-24 | preview repair | Claude Sonnet 5.5 | $0.0382 |
| 2026-10-24 | vision check | Claude Sonnet 5.5 | $0.0028 |
| 2026-10-24 | script | Claude Sonnet 5.5 | $0.0518 |
| 2026-10-24 | fact research (7 web searches) | Claude Sonnet 5.5 | $0.1376 |
| 2026-10-24 | fact-check | Claude Sonnet 5.5 | $0.0298 |
| 2026-10-24 | script | Claude Sonnet 5.5 | $0.0448 |
| 2026-10-24 | fact research (3 web searches) | Claude Sonnet 5.5 | $0.0752 |
| 2026-10-24 | fact-check | Claude Sonnet 5.5 | $0.0227 |
| 2026-10-24 | script | Claude Sonnet 5.5 | $0.0407 |
| 2026-10-24 | fact research (6 web searches) | Claude Sonnet 5.5 | $0.1179 |
| 2026-10-24 | fact-check | Claude Sonnet 5.5 | $0.0255 |
| 2026-10-24 | script | Claude Sonnet 5.5 | $0.0396 |
| 2026-10-24 | fact research (4 web searches) | Claude Sonnet 5.5 | $0.0883 |
| 2026-10-24 | fact-check | Claude Sonnet 5.5 | $0.0214 |
| 2026-10-24 | script | Claude Sonnet 5.5 | $0.0311 |
| 2026-10-24 | fact research (6 web searches) | Claude Sonnet 5.5 | $0.1149 |
| 2026-10-24 | fact-check | Claude Sonnet 5.5 | $0.0280 |
| 2026-10-24 | script | Claude Sonnet 5.5 | $0.0633 |
| 2026-10-24 | fact research (5 web searches) | Claude Sonnet 5.5 | $0.1054 |
| 2026-10-24 | fact-check | Claude Sonnet 5.5 | $0.0257 |
| 2026-10-24 | script | Claude Sonnet 5.5 | $0.0395 |
| 2026-10-24 | fact research (7 web searches) | Claude Sonnet 5.5 | $0.1276 |
| 2026-10-24 | fact-check | Claude Sonnet 5.5 | $0.0249 |
| 2026-10-24 | script | Claude Sonnet 5.5 | $0.0543 |
| 2026-10-24 | fact research (6 web searches) | Claude Sonnet 5.5 | $0.1249 |
| 2026-10-24 | fact-check | Claude Sonnet 5.5 | $0.0261 |
| 2026-10-24 | scene plan (batch) | Claude Sonnet 5.5 | $0.1116 |
| 2026-10-24 | scene plan (batch) | Claude Sonnet 5.5 | $0.1182 |
| 2026-10-24 | scene plan (batch) | Claude Sonnet 5.5 | $0.1449 |
| 2026-10-24 | scene plan (batch) | Claude Sonnet 5.5 | $0.0636 |
| 2026-10-24 | scene plan (batch) | Claude Sonnet 5.5 | $0.1611 |
| 2026-10-24 | scene plan (batch) | Claude Sonnet 5.5 | $0.0714 |
| 2026-10-24 | scene plan (batch) | Claude Sonnet 5.5 | $0.0818 |
| 2026-10-24 | scene plan (batch) | Claude Sonnet 5.5 | $0.1065 |
| 2026-10-24 | scene repair | Claude Sonnet 5.5 | $0.1565 |
| 2026-10-24 | scene repair | Claude Sonnet 5.5 | $0.1226 |
| 2026-10-24 | scene repair: connection dropped (ECONNRESET); may be billed | Claude Sonnet 5.5 | ≤ $0.10 (est.) |
| 2026-10-24 | scene repair | Claude Sonnet 5.5 | $0.1472 |
| 2026-10-24 | scene repair | Claude Sonnet 5.5 | $0.0920 |
| 2026-10-24 | scene repair: connection dropped (stream error: {"details":null,"type":"invalid_request_error","message":"Your credit balance is too low to access the Anthropic API. Please go to Plans & Billing to upgrade or purchase credits."}); may be billed | Claude Sonnet 5.5 | ≤ $0.10 (est.) |
| 2026-10-24 | scene repair: refused (400), not billed | Claude Sonnet 5.5 | $0.00 |
| 2026-10-25 | sfx ambience yard (ElevenLabs) | ElevenLabs | $0.0160 |
| 2026-10-25 | sfx ambience street (ElevenLabs) | ElevenLabs | $0.0160 |
| 2026-10-25 | sfx ambience park (ElevenLabs) | ElevenLabs | $0.0160 |
| 2026-10-25 | sfx ambience garage (ElevenLabs) | ElevenLabs | $0.0160 |
| 2026-10-25 | sfx ambience room (ElevenLabs) | ElevenLabs | $0.0160 |
| 2026-10-25 | sfx ambience carwash (ElevenLabs) | ElevenLabs | $0.0160 |

**Total M2: $25.70 measured + up to $1.60 for dropped calls = at most $27.30 of $46.50**

Before M2 (for the record): French drain voice $0.059 (ElevenLabs), library rain effect $0.007 (ElevenLabs).
