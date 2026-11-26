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

## Part D: tracking (built)

Every event goes through `trackCreate` in `src/components/create/useCatalog.js`. It uses `trackLaunch`, which sends a Vercel custom event and writes a row to `marketing_events`.

| Event | When | Extra fields |
|---|---|---|
| `style_selected` | "Use this template" or the template picker puts a style in the prompt bar | style, studio |
| `plan_created` | "Plan my video" worked | style, studio, length, format |
| `plan_edited` | the first hand edit on the Director page (once per visit) | style |
| `plan_chat_used` | a chat change worked | style, chip (`hook` / `ending` / `funny` / `shorter` / `free_text` / `from_result`) |
| `video_started` | "Make it on Zyvo" or "Copy prompt for Claude" | style, where (`zyvo` / `claude`) |
| `claude_connected` | the Connect panel first sees a Claude connection on this browser | |
| `claude_video_finished` | **server side** (zyvo-mcp): the first time a Claude-built plan's finish is done | draft_id, style (target) |

Extra events: `studio_opened`, `style_previewed`, `plan_change_from_result`.

## Status (2026-11-26)

- Commits are on local `laptop-transfer`: step 0, A, B, C, D. **Not pushed, not deployed, the migration not run.**
- Tests (free): `tests/director.test.mjs` (14) and `tests/zyvoMcp.test.mjs` (20, including the 4 new connector tests) pass. The client build passes.
- Checked in the browser with the local mock (`?mock=1`, localhost only: no model call, no account): the hub, a studio page, the preview popup, Use this template, the prompt bar, plan, a chat chip, the choice screen, Copy prompt, and Make it on Zyvo with the plan card on In This Town.

### To go live (the owner)

1. Run the migration `20261225100000_director_studio.sql`.
2. Deploy `director-api` (new; verify_jwt on) and `zyvo-mcp` (new tools; **diff the live copy first**).
3. Push `laptop-transfer` for the preview.

### Open decisions / not done

- **Claude's add-connector link** (`claude.ai/customize/connectors?modal=add_custom_connector&connectorName=Zyvo&connectorUrl=…`) is NOT verified. Our browser tool may not open Claude's settings. The 3 steps always show, so the panel works either way. Open the button once and see if Zyvo is filled in. If not, remove the button.
- **Price estimates** are rough points per style, at the cheapest quality, in `styles.js` `price`. Each template page still shows the exact price. Check the numbers.
- **3D Studio**: In This Town and Cutaway, plus Blocky Stories, which is not a Blender template but has a 3D blocky look. Remove it from `studios` if you want Blender only.
- **Long Form Studio** has one template (Long Form Explainer). Fruit Story and Blocky Stories can render 16:9 but only up to 60 s.
- **Missing media**: there are no looping previews for Blocky Stories, 2AM, 30 Days, Cooking Matic or Kit Swap (they show the poster). There are no 4-frame reference images for any style (the poster stands in). The only real Claude-made sample is In This Town's (`/media/studio-kit/bedtime-free.mp4`); Cutaway and Blocky Stories show the honest line without a sample.
- **Claude path, 16:9**: Zyvo's finish makes 9:16 only, so get_draft tells Claude to build 9:16 and to say so in one line.
- **Captions on the Claude path**: Claude shows 1–3 word captions in the preview but records without them, because finish_my_video adds our own word-timed captions. Otherwise the video would have two sets.
- **Hand-off depth**: the engines get the topic, plus the plan card with the script and scene notes to paste. See "Engines that need per-scene input later" above.
- **"Whisperer"** doesn't exist in this codebase.
- **The reference image** is uploaded and saved on the draft. The planner only knows one was added; no engine uses it yet.

## Navigation (2026-11-26)

- **Side menu:**
  - a lime **New video** button (goes to /create)
  - Home
  - **Make**: Create (plus the 4 studios), AI Studio, Use with Claude (when open)
  - **Library**: Creations, plus the **Recent** rows
  - **Earn**: Rewards, Affiliate, Earnings
  - Pinned tools (only when there are some)
  - footer: Pricing · Help · Settings

  The Long Form and Workspace items are gone: Long Form is a studio under Create, and Workspace became AI Studio. The old Short Form and Workspace panels still open from buttons that send `zyvo:open-create-menu`.
- **Phone bar:** Home · Create · AI Studio · Library · More. More holds Rewards, Affiliate, Earnings and Use with Claude.
- **AI Studio** (`/ai-studio`): an Image / Video switch and one prompt. Generate opens `/workspace/image-generator` or `/workspace/video-generator` with `location.state.prompt` (and `refImage` for video). Models, prices and results stay on those pages.
- **Results flow:** "Make it on Zyvo" opens the template's page, which shows its own progress and results, with the plan card on it. AI Studio opens the image or video maker. Everything started shows up in **Recent** (`useRecent`: Director drafts plus `jobs` rows with making / ready / didn't work), in the side menu and on the hub and AI Studio pages.
- **Top bar (signed in):**
  - the page title
  - **Free credits** pill (goes to /rewards; on phones it reads "Free")
  - one credits pill with a **+** (pricing)
  - Upgrade (free plan only)
  - What's new
  - avatar menu (adds My creations, Free credits, Affiliate, Help)

  **Not checked in a browser while signed in**: there's no account on localhost.
- Checked on localhost at phone width (390 px) and on desktop with `?mock=1`.

## Chat results + Library (2026-11-26, evening)

- **AI Studio is a chat.** Your prompt goes on the right, and Zyvo's message on the left shows the result as it arrives.
  - Defaults: image `image:nano.2` at 2k; video `video:seedance15pro` at 720p, 5 / 8 / 10 s, no sound.
  - The Generate button shows the server's quote for exactly that job.
  - Not enough credits: Zyvo replies with a message and nothing is charged.
  - Jobs are followed with `watchJob`, and again after a reload.
  - The thread is kept in localStorage (last 40 messages, per user).
  - "More settings" opens the classic maker.
- **The Director is a chat.** Your idea, then Zyvo's plan card (edit scenes in place, Make video), then each change and Zyvo's reply.
- **Template results are not in the chat yet.** In This Town, Cutaway and the other templates still show their progress and result on their own page, with the plan card on it. Next step: follow the engine's run from the Director chat and post the finished video as a Zyvo message. Each engine has its own status action (blocky-worlds-api `status`, cutaway-api `status`, ...).
- **Library** (`/workspace/creations`):
  - Shelves with counts: All, Finished videos, Clips, Images, Long Form, Plans. Anything still being made is shown too.
  - A big viewer with Download and "Turn into a video".
  - The old `components/creations/library.jsx` is kept but no longer used. It can be deleted once the new page has been checked on the preview.
  - **Template videos** saved in their own tables (In This Town runs, Cutaway, Fruit/Blocky stories) are only in the Library when their maker wrote a `jobs` row (the old page had the same limit).

## Maestro + Quick Generate (2026-11-26, late)

- **Maestro** (`/maestro`, `/maestro/:chatId`) is first in the side menu, under Home, with its recent chats listed below it. On phones it has its own tab.
  - A Claude-like chat. It answers questions. For a template it asks that template's questions (length, version, shape), then:
    1. `make_plan`: the plan card appears in the chat.
    2. `change_plan`: for requests like "make the hook better".
    3. `offer_generate`: a card with the price.
  - The user presses **Generate now**, and the page starts the template:
    - **In This Town**: `adaptStory`, then `start`, both with `flat: true` (313 credits flat).
    - **Cutaway**: the exact quote, then `start`.
    - Every other template opens its own page with the plan.
  - A started video is followed in the chat until the finished video appears there.
  - Quick image / clip cards reuse `useQuickGenerate`.
  - Typing "roblox", "explain", "/" and similar words suggests templates above the box. Picking one adds a blue `/template` tag, sent as `templateId`.
- **Brain by plan:** Free uses Claude Haiku 5.5; paid plans and the owner use Claude Sonnet 5.5, with the server-side refusal fallback (`fallbacks: "default"`).
  - Daily messages: 10 / 100 / 300 / 600 for Free / Starter / Pro / Generative. Only answers that worked count.
  - Each turn's exact API messages are stored in `maestro_messages.raw` and replayed unchanged.
  - Chats are capped at 80 turns.
- **Plans** (from Maestro and the Create pages) are written by Claude Sonnet 5.5 with structured outputs, with gpt-5-mini as the backup (`_shared/director/deno.ts`).
- **Cost per Maestro message** (our cost): Haiku about $0.001; Sonnet about $0.01–0.03; a plan about $0.02.
- **Quick Generate** (`/generate`; `/ai-studio` forwards there) makes one image, or a 5 / 8 / 10 s clip with no voice. Results show in a grid. It is not a chat.
- **Prices:** In This Town's styles-list price is now its real flat price (`BLENDER_FLAT`, 313). The old 124–219 points were wrong.
- **To go live:**
  - Run `20261226100000_maestro.sql` (and the earlier `20261225100000_director_studio.sql`).
  - Deploy `maestro-api` (new) and `director-api`.
  - Both need `ANTHROPIC_API_KEY`, already set for other functions.
