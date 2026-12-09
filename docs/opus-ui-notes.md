# OpusClip UI notes (studied 2026-12-07, for the Clipping Studio redo)

Read in the owner's logged-in Chrome at 1366x768 (CSS viewport 1536x735 at 0.89 zoom). Read only: nothing uploaded,
no create/start buttons, no credits spent, no settings changed. Values below are the real computed styles from their
pages unless marked "est." (estimated from a screenshot). We copy the FEEL (layout, spacing, hierarchy), not their
logo, images, demo content or wording. Their warm accents become Zyvo green (#BEF25E).

## Global tokens (clip.opus.pro)

| Token | Value |
|---|---|
| Font | "Geist Sans" (marketing: Geist variable), body 16/24, UI text mostly 14px/500 |
| Page background (body) | #0E1015 |
| App content panel | #1A1A1A (the area right of the icon rail, starts 8px from the top) |
| Raised panel (generate page) | #252525, radius 28px |
| Dialog | #262626, border 0.8px #27272A, radius 24px, padding 32/24/24, width 640px |
| Overlay | rgba(0,0,0,.8) |
| Popover / search box | #18181B, border #27272A, radius 8px, height 36 |
| Glass tiles | rgba(255,255,255,.05), hover .10, radius 20-24px; inset shadow `0 2px 20px rgba(68,68,68,.3) inset` |
| Input bar | rgba(255,255,255,.08), radius 20px, height 64 |
| Text | headings #FAFAFA / #FFF; secondary rgba(255,255,255,.5-.7); body grey #9B9EA3 |
| Score / "New" accent | lime #A8E21F (scores, grades), #BEF737 ("New" tag 11px/700) |
| Shadcn vars | --background 240 10% 3.9%, --popover 240 6% 10%, --border 240 3.7% 15.9%, --radius .5rem |

Buttons
- Primary: white #FFF bg, black text, 16px/500. Dashboard "Start creating" is 152x56 with radius 18. Generate "Create" is full width (308) x48 with radius 16. Both have a small shadow.
- Marketing: white pill, radius 1000px, padding 12/20, height 52. Secondary pill is transparent with a 0.8px border at rgba(255,255,255,.18).
- Small chip button ("Recipe ▾"): rgba(255,255,255,.08), radius 10, height 32, 14px/500, label grey with the value in white.
- Text button ("Try a sample project"): rgba(255,255,255,.7), 14px/500, no background.
- Top-right "Add credits": rgba(255,255,255,.1), radius 6, 36 high, 14px/500. The credit count sits next to it with a ⚡.
- Toggle: shadcn switch 36x20, white when on.

## 1. Marketing site (www.opus.pro)

- Black page. Hero: a 60px/600 headline with a rotating pill word (a video plays inside the pill). Under it, a link bar (pill, input + white "Get free clips") with "or Auto-edit" beside it.
- Feature carousel (1000px card, radius ~24, dark grey with a soft gradient): a link bar in the middle. The long video "splits" into a row of 9:16 clips, each with a lime score badge (97, 99...) and platform icons above. Tabs below: AI clipping, AI captioning, AI reframe, AI B-roll, AI audio enhance, AI voice-over.
- **Editor showcase** ("AI that edits with you..."), the closest look at their editor (video, sampled every 3 s):
  - one big rounded card (radius ~28) with a dark grey gradient and a **warm orange/brown glow rising from the bottom** (est. radial, about 30% opacity)
  - top centre: three small text controls with icons, `9:16 | Layout: Fill | Track: ON`
  - left third: transcript, 14px, about 1.6 line height, keywords in lime/green. "+ Add a section" chip at the top left. Selecting words shows a floating toolbar: Add, Edit, Timing, Highlight, delete, more. Speaker labels appear as small grey pills.
  - centre: the 9:16 preview, rounded about 8, roughly 45% of the card height wide
  - right: a narrow **icon rail** (icon above a 10px label): AI enhance, Caption, Text, Upload, Transitions, AI hook, B-Roll, Music. The active item is a lighter rounded square. A panel pops out as a **floating card left of the rail** (Upload: Logo.png and Intro video tiles), not a full side panel.
  - Layout opens a **crop modal** over the editor: aspect chips (Custom, Original, 9:16, 1:1, 16:9, 4:3, 9:8), a crop box with handles, Close / Apply.
  - bottom: timeline strip. Left: Hide timeline, split, delete, volume. Centre: prev / play / next with time. Right: a zoom slider with - and +. Below: a seconds ruler (0-60), with B-roll chips on their own track.
  - everything fits in one card: no scrolling

## 2. Dashboard (clip.opus.pro/dashboard)

- **Icon sidebar**: 60px wide, #1A1A1A, padding 12, gap 24. From top: expand-drawer button, workspace/profile, invite. Then Home, My projects, Brand kit, Asset library. Then Calendar, Analytics, social accounts. Bottom: help/docs. Red dots mark new items.
- Top bar (no background): notification bell with a red count, ⚡ credits, "Add credits".
- **Hero section**: max 1298px, radius **56px**, padding 44/0/27, soft shadow `0 -2px 12px rgba(110,110,110,.08), 0 0 12px rgba(62,62,62,.12)`. Background: noise SVG + `radial-gradient(60% 85% at 50% 15%, #1C1C1C, rgba(28,28,28,.7) 45%, .25 80%, transparent)`. It **stays pinned and shrinks** while scrolling, so the input is always visible.
  - Input bar (727x64, radius 20, white/8%): "+" button (choose source) | input with a rotating placeholder ("Drop a YouTube link" / "Drop a Zoom link"...) | white "Start creating".
  - Under it, left aligned: a "Recipe **Clip long video** ▾" chip and the "Try a sample project" text button.
  - "Start with a Recipe" (14px/500, white/50%), then a horizontal row of recipe cards. Each is 260x100, radius 24, white/5%, inset shadow, padding 4/16/4/4: a 92x92 thumbnail on the left (inner radius ~20), title 14/500 white, a one-line description in grey, a lime "New" tag at the top right, "Try it" on hover. Next arrow at the right edge.
- "Start from a demo project" (16/500 white): cards 340x180, radius 24, 1px border white/10% (hover: white). Full-bleed thumbnail, gradient at the bottom with the title (2 lines) + "18 clips", and a white pill "Try it" at the bottom right.
- "Master OpusClip" tutorials: tabs ("What's new", ...) with prev/next arrows. Cards about 340x180 with an image, a corner badge (New feature / Webinar / Beta), a title and a one-line description.

## 3. Generate page (/recipes?...)

- Back arrow at the top left, no sidebar. Two columns: **left panel 760px** and **right Summary 340px (sticky)**, with about 48px between them.
- Upload popup on arrival (dialog 640, radius 24, #262626): title 18/600, description 14/22 white/50%. A preview strip shows 5 clips with durations (radius 16, tinted background). Then a link input (h 56, radius 16, black/15%, border white/10%, focus: white border), then text buttons "Upload" and "Google Drive" with icons. Closes with X or Esc.
- Without a source: a dashed drop zone (h 200, radius 24, 1.5px dashed white/18%, hover white/5%) with "Drop your video here or choose a way to upload", the link input and Upload / Google Drive.
- With a source ("Try a sample project"): the thumbnail with a delete button, "Speech language: English ▾  Genre: Auto ▾". Next to it: "Adjust range" with a filmstrip, start/end time boxes and an orange "Credit saver" note. "Layout: 9:16, 7 layouts ▾", "Upload SRT".
- Two tiles side by side (each 346x88, radius 20, white/5%): **Recipe** (blue icon square, value + ▾) and **Brand kit** (green icon square, "No brand kit ▾"). Under them, the line "Your Recipe sets which edits run. Your brand kit sets the look, like your logo, intro, outro and caption style."
- "Recipe settings ˄" collapsible. "Clipping" row with an icon and a toggle. "Clip model: Auto ▾", "Clip length: Auto (0m-3m) ▾". Options: <30s, 30s~59s, 60s~89s, 90s~3m, 3m~5m, 5m~10m, 10m~15m.
- "Moments to include (optional)" textarea (radius 10, white/5%, border white/10%) with an example placeholder. "How to prompt ⓘ" at the right (14px white/50%) opens a **tutorial video popup** with a chapter list.
- Below: Essentials. Caption style tiles (Word Cut, Marker Sweep, Karaoke, ...; the selected one is outlined with a "Selected" tag; "View 38 more"). Auto hook (Beta) with style chips. Motion graphics, AI Emojis, Auto B-roll.
- **Summary** (right, no background, 14px rows, label white/50% left and value white right): Video processing ⓘ ⚡, Clipping, Captions, then "Premium features: Applied to top 10 clips ▾", Headline, a divider, **Total ⚡ N credits**. Then a white **Create** (full width, h48, radius 16) and a fine-print line under it (12px grey).
  - Example with a 15-min sample: Video processing 15 credits, Clipping Free, Captions Free, Headline Free, Total 15.
- The "Now serving: Recipes" first-visit popup did not appear (already dismissed on this account). Their tip popups (seen on the project page, "Post to your channels!") are **white cards** (#FAFAFA, radius 6, padding 6/12, max 384 wide) with dark text: title 14/600, body 12/500, a small dark button (#27272A, 12px, h32, radius 6) and an × at the top right, anchored next to the feature they point at.

## 4. Project + editor

- Demo project page: top bar with a breadcrumb (My projects / title), a centre search (478x36, "Find keywords or moments... ⌘K"), credits. A grid/list toggle, the prompt used as the subtitle, "(18)".
  - **Grid**: 6 columns of 9:16 thumbs (radius ~8, time badge "00:00 01:08", plays inline on click). Under each: a **big lime score** (24/700 #A8E21F), schedule + download icons, and the title 16/500 on 2 lines.
  - Clip popup / list row: the score "92/100" with letter grades (A-, A) for **Hook / Flow / Value / Trend** in lime. A "Scene analysis" text, the transcript with a timestamp range, "Transcript only" checkbox. Actions on the right as small dark chips: Publish on Social, Export XML, Download HD, Duplicate. Up/down/close arrows at the top right.
- **The editor could not be opened**: demo clips have no Edit button, "Try a sample project" leads to a 15-credit Create (not pressed), and the account has no own projects. The editor layout above comes from their showcase.

## What we take (with our own components and words)

1. Black/charcoal base (#0E1015 page, #1A1A1A content, #252525 panels) and big radii (56 hero, 24-28 panels, 20 tiles, 16 inputs and buttons).
2. White primary buttons. Lime-green scores become Zyvo green, and the warm glow behind the editor becomes a **green glow**.
3. Dashboard: a pinned hero with one input bar + Start, template chip + "Try a sample project", a template ("recipe") row, demo project cards, a tutorials row.
4. Generate: an upload popup first. A left settings panel (source, range, template + brand kit tiles, clip length, optional prompt + "How to prompt"). A right sticky Summary with line-by-line cost, Total, white Create and fine print.
5. Editor: one screen, no scroll. Top: back + title on the left; 9:16 / Layout / Track controls in the centre; Export on the right. Transcript left, preview centre, **icon rail at the far right with pop-out tool cards**, timeline across the bottom (tools | play controls | zoom).
6. Tutorials: small white tip cards anchored to the thing they explain, with "Got it", once per user, replayable.
