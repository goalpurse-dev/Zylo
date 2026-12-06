# Nightmare Wheel: opening it to all customers (prepared 2026-12-06, NOT done)

Status today: owner-only. Code on laptop-transfer (round 6 = 2cc5c55a4 and later). Fly app `zyvo-nightmare-wheel`
(1 machine, performance-4x, starts per job, stops after 90 idle seconds). Table `nw_jobs` + bucket `nightmare-wheel`
exist (owner ran the SQL 2026-12-05).

## The switch (one setting, reversible)

`NIGHTMARE_WHEEL_ACCESS` (Supabase function secret). It gates all three places at once: nightmare-wheel-api (everyone
else gets 404), Maestro's brief (maestro-api), and the Create page card (the site asks maestro-api's `access` answer).

- Open:  `npx supabase secrets set NIGHTMARE_WHEEL_ACCESS=all --project-ref ilpiwoxubnevmxxikyvx --yes`
- Close: `npx supabase secrets set NIGHTMARE_WHEEL_ACCESS=owner --project-ref ilpiwoxubnevmxxikyvx --yes`
- Off for everyone (owner too): `NIGHTMARE_WHEEL_ACCESS=off`

Note: maestro-api only reports Nightmare Wheel to accounts that also pass `STUDIO_V2_ACCESS` (the new Maestro).
If Studio v2 is still owner-only on launch day, open that too or the card stays hidden.

## Must happen BEFORE the switch

1. **Charging (not built yet).** nightmare-wheel-api charges nothing today. Build: take the price at Start (step 1)
   with the same credit helpers Scary Stories uses, refund automatically when a job ends `failed`, show the price on
   the Maestro card. Needs the owner's price pick (table below).
2. **Deploy the worker** with round 6 (hook / end-card / progress fixes): `node scripts/nightmare-wheel/worker/stage.mjs`,
   then `flyctl deploy --ha=false --remote-only` from the stage folder. (2026-12-06: Windows app control blocks
   flyctl.exe on this laptop; the owner must allow it first.)
3. **Deploy the two functions from a clean git export** (never from the working folder: other chats' files):
   `nightmare-wheel-api` (Kokoro-only, Fly money guard) and `maestro-api` (brief without the narrator question).
4. **Merge to main** (owner's go): the Nightmare Wheel files only, i.e.
   `scripts/nightmare-wheel/**`, `assets/nightmare-wheel/**` (13 MB of sounds + rigs), `src/components/maestro/NightmareWheelCard.jsx`,
   `src/lib/nightmareWheel.js`, the Nightmare Wheel lines in `src/pages/maestro/MaestroPage.jsx`, `src/lib/studioV2.js`,
   `src/components/create/useCatalog.js`, `src/data/styles*`, `supabase/functions/nightmare-wheel-api/`,
   the Nightmare Wheel parts of `supabase/functions/_shared/director/styles.js`, `_shared/maestro/brain.js`,
   `maestro-api/index.ts`, `supabase/migrations/20261205160000_nightmare_wheel_jobs.sql`, `vite.config.js` (optional).
   The site (Vercel) must be on main before the switch, or customers see no card.
5. **Migrations:** none left to run (nw_jobs is done). The charging step may add one (a price row), owner runs it.
6. **Poster:** `public/styles/posters/nightmare-wheel.webp` (committed on laptop-transfer) comes with the merge.

## Fly settings (so a rush can't break the $40/month)

- Keep **1 machine** (performance-4x). The worker does one job at a time; Fly's proxy only starts machines that
  exist, so the most that can ever bill is that one machine. A rush just queues (about 7 min per 60 s video,
  ~8 videos an hour); the card shows "waking / writing / still k of n / rendering".
- **Money guard (built, in nightmare-wheel-api, not deployed):** new jobs are refused with BUSY_TRY_LATER once this
  month's logged machine cost reaches `NW_FLY_MONTHLY_USD` (default **$10**; owner jobs always run). One machine running
  nonstop for a month would be ~$128, so this guard is what keeps it inside the budget.
- Idle cost: ~$0.40/month (stopped machine's disk). No volume, no always-on machine.
- If queues get long later: add a 2nd machine (`flyctl machine clone`); the money guard still caps the month.

## Price proposal (owner's Scary Stories rule: 3x cost when cheap, 2x when not). NOT applied.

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
