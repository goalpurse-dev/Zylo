# Nightmare Wheel: opening it to all customers (updated 2026-12-06 round 8; NOT open yet)

Status today: owner-only. Charging live for the owner (35/45/55, fix round 10). Code on laptop-transfer (round 8 =
5be785b96 ... e97f26a70), not on main. Fly app `zyvo-nightmare-wheel` (1 machine, performance-4x, starts per job,
stops after 90 idle seconds). Table `nw_jobs` + bucket `nightmare-wheel` exist (owner ran both migrations).

## The switch (one setting, reversible)

`NIGHTMARE_WHEEL_ACCESS` (Supabase function secret; not set = owner). It gates EVERYTHING at once:
nightmare-wheel-api (everyone else gets 404), Maestro's brief + /nightmare-wheel tag (maestro-api), and on the site
(src/lib/nightmareWheelAccess.js, the server's answer): the Short Form template card, the template page
/create/nightmare-wheel (others are sent to Short Form), the Home section, the What's new item and the bell popup card,
Home's trending templates.

- Open:  `npx supabase secrets set NIGHTMARE_WHEEL_ACCESS=all --project-ref ilpiwoxubnevmxxikyvx --yes`
- Close: `npx supabase secrets set NIGHTMARE_WHEEL_ACCESS=owner --project-ref ilpiwoxubnevmxxikyvx --yes`
- Off for everyone (owner too): `NIGHTMARE_WHEEL_ACCESS=off`

The browser keeps the answer up to 10 minutes, so an open tab follows a flip within 10 minutes (a reload after that,
or a new sign-in, at once). Studio v2 is open to everyone, so nothing else has to be opened.
Optional test list: `NIGHTMARE_WHEEL_TESTERS` (emails that get it in owner mode; normally NOT set; was set for the
round-8 low-balance test and removed right after).

## Done (round 8, 2026-12-06)

- Fix-round glitches fixed in the engine for EVERY render (first render and fix round use the same compile + checks):
  turned-over bodies land on their floor line (puppet.js), a later pose no longer stands a fallen body back up
  (checks.mjs "down"), a close-up turns its subject to the camera, an appearance / a raised place (roof) is shot on the
  character, not on the place. New after-render counters: backCloseFrames, lyingInAirFrames, scenery-only frames count
  as empty / face-hidden; the worker writes them on the job row (cost.checks).
- Fix round = 10 credits (tool_prices nightmare-wheel:fix, set 2026-12-06; Maestro brief says 10).
- Short Form template card + template page + Home section + What's new, all behind the switch (tested: owner sees all,
  a normal account sees none, direct link sends it to Short Form).
- Low-balance test (test account with 20 credits, access given by NIGHTMARE_WHEEL_TESTERS then removed): price shown,
  "not enough credits" + Buy credits, Start refused with 402, balance and jobs unchanged.
- 3 showcase videos (60 s, Kokoro, Fly) in public/styles/nightmare-wheel/examples (540x960, ~3 MB each).

## Still to do BEFORE the switch

1. **Main merge** (owner's go). NOT a branch merge: laptop-transfer is 370+ commits ahead of main with unrelated work
   (affiliate, rewards, billing/continue, Home and toprow changes). Bring only the Nightmare Wheel parts onto main's
   own versions of the shared files:
   - whole files (Nightmare Wheel only): src/pages/create/NightmareWheelPage.jsx, src/components/maestro/NightmareWheelCard.jsx,
     src/components/nightmare-wheel/NightmareWheelHomeSection.jsx, src/lib/nightmareWheel.js, nightmareWheelAccess.js,
     nightmareWheelPairs.js, nightmareWheelApi.js, src/data/nightmareWheelCast.json (git add -f), public/styles/nightmare-wheel/**
     (6 MB), public/styles/posters/nightmare-wheel.webp, supabase/functions/nightmare-wheel-api/, both migrations
     (20261205160000, 20261206120000: already run on live), docs.
   - only the Nightmare Wheel lines of: src/App.jsx (1 lazy import + 1 route), src/lib/studioV2.js (nightmareWheel in the
     remembered answer + nightmareWheelAllowed), src/components/create/useCatalog.js, StylePreviewModal.jsx, StyleCard.jsx,
     src/pages/create/StudioPage.jsx, src/pages/maestro/MaestroPage.jsx (card + tag), src/components/workspace/toprow.jsx,
     src/pages/workspace/HomeV2.jsx, supabase/functions/_shared/director/styles.js, _shared/maestro/brain.js,
     maestro-api/index.ts.
   - not needed on main for the site: scripts/nightmare-wheel/**, assets/nightmare-wheel/** (the Fly worker is deployed
     from the laptop), artifacts/, .github/workflows/nightmare-wheel-worker.yml (would be harmless: push to
     nw-worker-deploy or by hand only), vite.config.js.
   - Functions on live are already the laptop-transfer versions (deployed from clean exports), so main only catches up.
2. Then flip the switch.
3. Known small things: the werewolf fix-round video has a 1 s moment where the wolf stands in front of the kid's face at
   the start of the fall shot (no check for one character covering another's face yet).

## Fly settings (so a rush can't break the $40/month)

- Keep **1 machine** (performance-4x). The worker does one job at a time; Fly's proxy only starts machines that
  exist, so the most that can ever bill is that one machine. A rush just queues (about 5-6 min per 60 s video,
  ~10 videos an hour); the card shows "waking / writing / still k of n / rendering".
- **Money guard (live in nightmare-wheel-api since round 7):** new jobs are refused with BUSY_TRY_LATER once this
  month's logged machine cost reaches `NW_FLY_MONTHLY_USD` (default **$10**; owner jobs always run). One machine running
  nonstop for a month would be ~$128, so this guard is what keeps it inside the budget.
- Idle cost: ~$0.40/month (stopped machine's disk). No volume, no always-on machine.
- If queues get long later: add a 2nd machine (`flyctl machine clone`); the money guard still caps the month.

## Prices (owner set 35/45/55 on 2026-12-06; the table is how they were worked out)

Real cost per video: story writer (Claude) + Fly machine (perf-4x, $0.0000496/s: writing + stills ~150 s, final render,
2 x 90 s idle). Voice is Kokoro (free); whispered names are cached files (free). Writer for 90/120 s is estimated from
the 60 s measurement ($0.107) by script length. "With fixes" = the customer writes fixes, one more writer call.
1 credit ≈ $0.0206 of revenue (lowest pack, project margin study 2026-11-12).

| Length | Writer | Fly machine | Cost | Cost with fixes | 3x (with fixes) | Credits (rounded up to 5) | In This Town |
|---|---|---|---|---|---|---|---|
| 60 s  | $0.107 | ~$0.029 | ~$0.14 | ~$0.24 | ~$0.71 | **35** | 219 |
| 90 s  | ~$0.13 | ~$0.034 | ~$0.16 | ~$0.29 | ~$0.87 | **45** | 313 |
| 120 s | ~$0.16 | ~$0.040 | ~$0.20 | ~$0.35 | ~$1.06 | **55** | 407 |

All costs are under $0.50, so the "cheap" 3x branch applies. Priced on the with-fixes cost so a fix never loses money.
For scale: Scary Stories is 15 credits per 75 s episode.
