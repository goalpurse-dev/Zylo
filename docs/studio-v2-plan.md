# Studio v2: Create Studios + the Director + "Make it with your Claude"

Branch: `laptop-transfer` only. Nothing deployed and no migration run. Main is untouched.

## Step 0: Audit (2026-11-25)

### Create / template pages and their routes

| Template | Workspace route | Page | Public landing |
|---|---|---|---|
| In This Town (Blocky Worlds) | `/workspace/in-this-town` (old `/workspace/blocky-worlds` redirects) | pages/workspace/BlockyWorlds.jsx (inside BlockyWorldsGate) | `/in-this-town-story-video-maker` |
| Cutaway Explainer | `/workspace/cutaway-explainer` | pages/workspace/CutawayExplainer.jsx | — |
| Blocky Stories | `/workspace/blocky-stories` (flag `blocky_v1`) | pages/workspace/BlockyStories.jsx | `/blocky-story-video-maker` |
| AI Fruit Story | `/workspace/ai-fruit-story` | pages/workspace/AIFruitStory.jsx (v2 behind `fruit_v2`) | `/ai-fruit-story-maker` |
| 2AM Worlds | `/workspace/two-am` | pages/workspace/TwoAm.jsx | `/2am-worlds-ai-generator` (+2) |
| 30 Days | `/workspace/thirty-days` | pages/workspace/ThirtyDays.jsx | `/30-days-video-maker`, `/30-days-series-video-maker` |
| Face ASMR | `/workspace/face-asmr` | pages/workspace/FaceAsmr.jsx | `/face-asmr-maker` |
| Clay Rescue | `/workspace/clay-rescue` | pages/workspace/ClayRescue.jsx | `/clay-rescue-maker` |
| Micro Camera | `/workspace/micro-camera-animal` | pages/workspace/MicroCameraAnimal.jsx | `/micro-camera-animal-maker` |
| AI Cooking Matic | `/workspace/ai-cooking-matic` | pages/workspace/AICookingMatic.jsx | — |
| Kit Swap | `/workspace/kit-swap` | pages/workspace/FootballerNationalitySwap.jsx | `/kit-swap-ai` |
| Cartoon Drive By | `/workspace/cartoon-drive-by` | pages/workspace/CartoonDriveBy.jsx | `/cartoon-drive-by-video-maker` |
| Behind the Scenes | `/workspace/behind-the-scenes` | pages/workspace/BehindTheScenes.jsx | `/behind-the-scenes-video-maker` |
| Skeleton Shorts | `/workspace/skeleton-shorts` | pages/workspace/SkeletonShorts.jsx: **not wired** (the Next button does nothing) | — |
| Long Form | `/long-form`, `/long-form/create` | pages/workspace/long-form/ | stickman landings |
| Image / Video generator, Viral script/score | `/workspace/image-generator`, `/workspace/video-generator`, `/workspace/viral-script`, `/workspace/viral-score` | tools, not story templates | |
| MCP section | `/workspace/mcp/{connect,templates,studio}` | pages/studio/Mcp*.jsx, ConnectClaude.jsx | |

**"Whisperer" does not exist** in this codebase or its git history. No engine takes a ready-made scene list from a planner (see below).

### Navigation

- **Desktop sidebar** (the "tools shell"): `src/components/workspace/toolshell.jsx`. It holds Home, Short Form (opens `DesktopCreatePanel`), Long Form, Workspace (panel), MCP (when open), Earn, Earnings, Rewards, Affiliate, Creations and pinned tools.
- **Template list**: `src/components/workspace/CreateMenu.jsx`. `CREATE_TOOLS` plus `FLAGGED_CREATE_TOOLS` (blocky-stories flag, Cutaway tester, Blocky Worlds server access). `useShortFormTools()` decides visibility.
- **Mobile bottom nav**: `src/components/workspace/MobileBottomNav.jsx`. It holds Home, Short (opens `MobileCreateMenu`), Long, Tools and More (Creations, Rewards, Affiliate, MCP).
- `src/components/layout/ToolShell.jsx` is an older shell (Figma/library pages), not the workspace one.
- Layout: `src/pages/workspace/layout.jsx` (WorkspaceLayout wraps `/` and every `/workspace/*` route).

### How each engine takes its input

| Template | Start call | Input kind | Pre-fill today |
|---|---|---|---|
| In This Town | `blocky-worlds-api` writeScript / saveScript{text} → start{draftId, scenePlan?} | topic or script text | sessionStorage `zyvo_prefill_town_topic` (topic, 160 chars) |
| Cutaway | `cutaway-api` start{topic, lengthSec} | topic | `?topic=` (80 chars) |
| Blocky Stories | `blocky-story-api` startDraft / createStory{script lines} | topic or script → per-line scenes | none |
| Fruit Story v2 | `fruit-story-api` createStory{source: idea/prompt/script} | topic or script → per-line scenes | sessionStorage `zyvo_prefill_fruit_story` |
| 2AM Worlds | `two-am-planner` {prompt, settings} | topic (its planner makes scenes) | none (landing only: `zyvo_prefill_prompt`) |
| 30 Days | `thirty-days-planner` {universe, premise} | topic | none |
| Face ASMR | runware jobs per scene {description} | **per scene** | none |
| Clay Rescue | per scene {problem, fix} | **per scene** | none |
| Kit Swap | per scene {footballer, nationality, ...} | **per scene** | none |
| Micro Camera | {animalInput, sceneCount} | topic | none |
| Cooking Matic | {dishName, vibeId} | topic | none |
| Cartoon Drive By | {world, vehicle, mood} | topic (one 10 s clip) | none |
| Behind the Scenes | {place, disaster, vantage} | topic (one 8 s clip) | none |
| Long Form | createLongFormProject{topic...} | topic | `?niche=`, `?teaser=&start=1` |

Helper: `src/lib/promptHandoff.js` (`stashPrompt`, `stashFruitStory`, `stashTownTopic`).

### Credits: estimate and charge

- 1 credit = $0.01 of our cost; the user pays $0.02 per credit (the 2x rule).
- Image/video tools: the browser asks for server quotes from `tool_prices` (`useToolPriceQuotes`). The server charges per job (`deduct_credits` / tool RPCs) and refunds on failure.
- In This Town: a flat Blender price (`_shared/blockyWorlds/blenderPricing.js`, `BLENDER_FLAT`), taken at "Write my script" (prepay, 25 kept if never made).
- Cutaway: `_shared/cutaway/pricing.js` (custom 30 s ≈ 136, 60 s ≈ 195).
- Fruit / Blocky Stories: pictures + credits per second (v2: 5/s).
- Long Form: credits per minute (v2 25/min), quoted by `quote-long-form-*`.
- Connector: `_shared/zyvoMcp/config.js`. write_script 25, voice 11/16/21 (60/90/120 s), finish 10 (first one free), whole video = BLENDER_FLAT.

### The connector's tools today (zyvo-mcp, `_shared/zyvoMcp/tools.js`)

| Tool | Free/Paid | What |
|---|---|---|
| suggest_ideas | free | In This Town ideas |
| write_script | paid 25 | our writer |
| report_studio_project | free | save a kit project (script + shot plan) |
| update_project | free | change it |
| make_voice | paid | narrator voice + word timings |
| get_studio_voice | free | the voice's links |
| finish_my_video | paid 10 (+voice) | upload a recording → 9:16 final with one-word captions, sound effects, music, -14 LUFS |
| make_video_in_zyvo | paid | the whole In This Town video |
| get_my_plan | free | plan, balance, end card |
| check_progress | free | a job's state |
| list_my_videos | free | videos, projects, jobs |

Analytics: Vercel `track()` via `trackSeoEvent`, plus `trackLaunch(event, {placement, target, ...meta})`, which also writes `marketing_events`. The new events use `trackLaunch`.

## Build plan

1. **Registry** `supabase/functions/_shared/director/styles.js`. A config file, not a table: the site, the Director function and the connector all read the same rows, and the visibility switches are already client-side. It holds STUDIOS, CATEGORIES and STYLES (one row per style, with studios and example videos). The site re-exports it from `src/data/styles.js`. Tests check every row.
2. **Studios hub** `/create` → studio pages `/create/:studioId` (grid, chips with counts, search, preview popup) → one shared **PromptBar**.
3. **Director**: `_shared/director/storyboard.js` (the shape, cleaning, LLM requests, "only what was asked changes" enforced in code). The edge function `director-api` handles plan, revise, save, list, get and delete (free, 20 plans / 60 changes a day). The page `/create/director/:draftId` has scene cards, the chat chips and the choice screen. The migration is `20261225100000_director_studio.sql`.
4. **Hand-off** to the existing engines (`src/lib/directorHandoff.js`):
   - Cutaway: `?topic=`
   - Fruit: stash (prompt = the script)
   - In This Town: topic stash
   - every other style: the generic prompt stash
   - plus a **plan card** on every template page (shown from the layout, so no template page is edited). It has the script and scene notes with copy buttons, plus "Change something", which goes back to the Director.
5. **Connector**: `list_styles`, `get_style`, `get_draft` (claims a "Claude video": free plan 2 a month, paid unlimited). `report_studio_project` takes an optional `draft_id` so the finish is linked back to the draft.
6. **Connect panel + Copy prompt** on the choice screen.
7. **Tracking** with `trackLaunch`.

### Engines that need per-scene input later

Today none of them takes the Director's scenes directly. They get the joined narration plus scene notes, or the topic.

- **Blocky Stories and Fruit v2** already turn a script into per-line scenes. They should take `scenes[{narration, visual}]` so the Director's visuals become their picture prompts. Smallest change: a `script` source with a `visual` per line.
- **In This Town**: `saveScript{text}` plus `start{scenePlan}` exist. Hand the narration as the script (not just the topic) and map scenes to the scenePlan (owner-only today).
- **Face ASMR, Clay Rescue, Kit Swap**: already per scene, but each takes its own scene fields. The page would need to read a scenes stash.
- **2AM Worlds and 30 Days**: their own planner makes the scenes. Pass the Director's scenes in place of that planner's output.
- **Cutaway**: topic only (80 chars). Its beat planner would need to take the Director's steps.
- **Long Form**: topic only; it has its own long pipeline.
