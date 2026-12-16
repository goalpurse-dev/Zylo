# Cutaway house style v2: clean toy-like diorama (proposal, not run)

Status: proposal only. Nothing has been generated and `style.js` is unchanged. Testing it costs $0.10, and that needs a yes first (see the end of this file).

## What the measurements say (free, from existing files)

| | Pool (creator) | Road (creator) | Test 3 (ours, AI video) | Test 3 stills (ours, code camera) |
|---|---|---|---|---|
| Camera framings per 10 s, by eye (one frame every 3 s) | ~1.4 (about 9 in 66 s; always facing the house, mostly zoom changes) | ~0.6 (about 4 in 66 s; one ground-level front view for ~85% of the video) | ~2.5 (about 8 in 32 s, with real angle changes) | ~1 by design (one main angle, 5 slow zooms) |
| Camera framings per 10 s, automatic | 2.1 | 2.4 | 2.8 | 0.8 |
| Share of frame with fine texture | 41% | 44% | 29% | 30% |
| Share of frame that is smooth and plain | 29% | 35% | 51% | 44% |
| Colour saturation | 0.39 | 0.32 | 0.30 | 0.30 |

The automatic camera count overstates the creator's videos: trucks driving at the camera and rain read as zooms. The eye count is the reliable one.

In plain words:
- **The camera finding holds.** The creator keeps one angle for long stretches. The road video barely moves. The pool video zooms in and out but never turns away from the house. Test 3 changes framing about twice as often, and some of its changes turn the viewpoint, which is where the morphs come from.
- **"Their frames are simpler" does not hold, at least not as raw detail.** Their frames carry as much or more fine texture than ours: grass blades, gravel, brick, rain. The difference is that their detail *stays put*. The house, the pipes and the stones are the same from frame to frame, like a real 3D render. Our video model has to redraw thousands of unique trash pieces in every frame, and that is what smears.
- Their colours are brighter: the pool is 30% more saturated than ours.

So a cleaner style should help mostly by making **the things that change** few and big (a few chunky bags instead of a heap of tiny pieces) and by using brighter colours. On its own it won't fix the morphs. The camera rule, a single home angle with every state a locked edit of the same picture, matters as much.

## Proposed `STYLE_BLOCK`

> Vertical 9:16. Clean stylised 3D diorama cutaway, like a polished toy or mobile-game render: smooth simple shapes with softly rounded edges, bright clean colours (fresh grass green, sky blue, warm orange, clean greys), soft even daylight, crisp edges, no grime, no grain, no haze. A few large objects, each big and readable at phone size; plain uniform materials (smooth soil in a few clean bands, matte plastic, painted metal). The world runs to the frame edges: no floating base, no empty void, no big empty sky.

## Proposed `SIMPLE_RULES` (new, added to every image prompt)

> - At most 12 separate loose objects in the whole picture. Piles are a few chunky shapes: trash is 6 to 10 big tied rubbish bags and a few boxes, never thousands of small pieces; gravel is one smooth band, not separate stones.
> - Simple background: a few rounded hills, at most 3 simple houses and a few round trees. No village of tiny houses, no busy roads.
> - Soil is 3 or 4 smooth flat bands of clearly different colours.
> - Every new part is one big object in a strong colour that stands out from what is around it (a bright blue pipe, a yellow tank, a black liner with a clean edge).
> - Home angle: a three-quarter view from slightly above, the cut face toward the camera. Every state keeps exactly this angle, framing and layout; an edit changes only what the step adds.

## Planner changes that would go with it

- `world` and `life` become short: one vehicle at most, no "village" or "town".
- Close keyframes become crops of the wide image (as in the stills test), not new framings. Turning the viewpoint is no longer allowed.

## Cost to test on 3 images

- **What:** test 3's W0, W1 and W2 in the new style, with the same model as now (Nano Banana 2 Lite on Runware). W0 is made from text; W1 is an edit of W0, and W2 an edit of W1.
- **Price:** test 3 made 23 of these images for $0.7825, which is $0.034 each.
  - **3 images: $0.10.**
  - If each image needs its one allowed retry: $0.20 at most.
  - I would judge the results by eye here, at no cost. Adding the Claude vision check would cost about $0.012 per image, so about $0.04 more.
- Nothing runs until you say yes.
