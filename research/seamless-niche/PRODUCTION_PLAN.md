# How to make Cutaway videos: options and recommendation (plan only, nothing built)

Goal: one continuous video with no visible cuts, in a clean, simple, blocky 3D style (almost Minecraft-like), with parts animated on their words like the creator's (ANIMATION_STUDY.md).

## The options

| | A. Procedural 3D (recommended) | B. Hybrid: stills + some AI video | C1. Layered 2.5D cut-outs | C2. A with AI-made 3D props |
|---|---|---|---|---|
| **How it works** | The planner writes a scene file: which parts, where, and when each appears on which word. Code builds a blocky diorama in three.js, animates the parts and flies a spline camera; headless Chrome renders the frames and ffmpeg adds the voice, captions and sound (the existing stitch). | The test3_stills camera on AI images in the new clean style; AI video only for 3-4 moments with real motion (truck, pouring). | AI images of the background and of each part (cut out with background removal); code slides, drops and grows the cut-outs with a parallax camera. | As A, but a prop the kit doesn't have is made once by a text-to-3D model (or as voxels by the LLM), cached and reused. |
| **How close to the creator's look** | High: the same method (a real 3D scene with keyframed parts), in a blocky style instead of a realistic one | Medium-low: images drift between states, AI clips can still smear | Low-medium: reads as flat motion graphics, not a 3D world | High, with wider topic coverage |
| **Smooth and continuous** | Perfect: one world, one camera path, no clips, any fps (60 is free) | Camera smooth; parts can only crossfade; AI clips can morph | Smooth, but only flat parallax | Perfect |
| **Cost per 30 s / 60 s** | **about $0.45 / $0.75** (see below) | about $1.00 / $1.55 | about $0.80 / $1.20 | $0.45 / $0.75, plus about $0.10-0.40 per new prop the first time (then $0) |
| **Build effort** | Largest: scene format, part kit (~30 parts), animation and camera code, planner prompt, render service. Roughly 3-4 weeks of sessions | ~1 week (the stills camera exists) | ~2 weeks | A plus ~1 week |
| **Main risks** | Topic coverage (each topic needs its parts); the LLM's layout can be clumsy; render time on CPU | AI image states don't line up (W0→W1 in test 3); still AI smear; little real animation | Cut-out edges; no true 3D moves; looks cheaper | Text-to-3D quality varies; needs a review step |
| **What production needs** | Chrome added to the render worker (Fly.io, Node 22 + ffmpeg today), a CPU-heavy machine (or a GPU worker); Supabase functions only orchestrate | Nothing new | Nothing new, plus a background-removal call | As A |

## Costs for option A (per video, 30 s / 60 s)

| Item | 30 s | 60 s | Note |
|---|---|---|---|
| Planner + critic, writing the script and the scene file | $0.30 | $0.40 | Test 3's plan + critic cost $0.26; the scene file is longer output |
| Voice (ElevenLabs) | $0.03 | $0.06 | Test 3: $0.026 |
| Sound effects | $0.02 | $0.04 | Mostly the cached library |
| Vision check of 4-6 rendered frames (optional) | $0.03 | $0.05 | Claude, about $0.012 each |
| Images, keyframes, AI video | $0 | $0 | None |
| Render (CPU) | ~$0.05-0.15 | ~$0.10-0.30 | Measured locally with software GL: 0.76 s per 1080p frame on 16 threads, so ~11 min for 30 s at 30 fps (~5 min at 720p, upscaled). Fly's per-second price to be confirmed before building |
| **Total** | **≈ $0.45** | **≈ $0.75** | Credits at 2×: **≈ 34 / 56** (today's V2 is 112 / 192) |

Option A is about 3× cheaper than V2 (P-Video-2) and about 4× cheaper than V3 (Veo), because it makes no images or video clips.

## Recommendation: option A, in stages

1. **Kit for "yard + soil cut" topics** (landfill, pool, septic, well, road, gutter):
   - ground block with cut face and layers;
   - dig and fill (blocks fly out, levels rise);
   - pipes that grow along a path;
   - tanks, sheets and liners that unroll;
   - vehicles that drive, reverse and tip;
   - chunky bags and boxes;
   - particles (rain, dust, flow dots, steam);
   - code-drawn arrows, chevrons and squiggles;
   - light dips and colour fades;
   - simple blocky people;
   - pop-in with overshoot.
2. **Scene file format** that the planner fills: the world (ground layers and the background props), the parts, and for each beat which part does what on which word. A camera director follows ANIMATION_STUDY.md rules:
   - one home angle;
   - slow drift;
   - one crash push-in or pull-out at a sentence start, 0.6-1.0 s, ease in-out with a quick stop;
   - close-ups only on parts that are named.
3. **Planner rules:** only parts from the kit, or simple props built from boxes (the blocky style makes that possible); at most ~12 loose objects.
4. **Render service:** headless Chrome + three.js in the render worker. The existing stitch adds the voice, captions, cards and sound.
5. **Test on the landfill (30 s), then the pool**, and compare with the creator side by side.
6. Later, option C2 for props the kit doesn't have.

The 10 s prototype `proto_blocky.mp4` shows step 1 in miniature: pit dug, truck dumps trash, the leak, the liner unrolls, with one camera path. It took about 17 s to render on this laptop's GPU and cost $0.
