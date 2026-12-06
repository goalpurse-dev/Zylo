# Nightmare Wheel: opening it to all customers (updated 2026-12-06 round 7; NOT open yet)

Status today: owner-only, charging live for the owner. Code on laptop-transfer (round 7 = cb420e43f and later). Fly app `zyvo-nightmare-wheel`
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

## Done (round 7, 2026-12-06)

- **Charging LIVE (owner-only):** migration 20261206120000 run by the owner; prices in tool_prices
  (nightmare-wheel:60 = 35, :90 = 45, :120 = 55, :fix = 20). Charged at Start (nw_start), the fix round at Make final
  only when fixes are written (nw_final), everything refunded once when a job ends failed (trigger nw_jobs_refund_on_fail,
  logged in credits_refunded / refunded_at). Short balance -> 402 "... costs N credits and you have M." + Buy credits (/billing).
  Tested on the owner account: -35 at Start, -20 for the fix round, forced failure -35 then +35 back automatically.
- **Worker with round 6 fixes deployed** (flyctl from ~/.fly/bin; the old pinned copy is blocked by Smart App Control).
  Backup route without the laptop: .github/workflows/nightmare-wheel-worker.yml (runs on a push to nw-worker-deploy only;
  needs repo secret FLY_API_TOKEN = a Fly deploy token for zyvo-nightmare-wheel). Not used, nothing pushed.
- **Functions deployed** from a clean git export: nightmare-wheel-api (charging, Kokoro-only, Fly money guard $10/month)
  and maestro-api (brief states the price before Start, no narrator question).
- Fly times (perf-4x): step 1 (story + 15 stills) 91 s; final render of a 60 s video 204-245 s.

## Still to do BEFORE the switch

1. **Merge to main** (owner's go): the Nightmare Wheel files only, i.e.
   `scripts/nightmare-wheel/**`, `assets/nightmare-wheel/**` (sounds + rigs), `src/components/maestro/NightmareWheelCard.jsx`,
   `src/lib/nightmareWheel.js`, the Nightmare Wheel lines in `src/pages/maestro/MaestroPage.jsx`, `src/lib/studioV2.js`,
   `src/components/create/useCatalog.js`, `supabase/functions/nightmare-wheel-api/`, the Nightmare Wheel parts of
   `supabase/functions/_shared/director/styles.js`, `_shared/maestro/brain.js`, `maestro-api/index.ts`, both migrations
   (20261205160000, 20261206120000; already run on live), `public/styles/posters/nightmare-wheel.webp`,
   `.github/workflows/nightmare-wheel-worker.yml` and `vite.config.js` (optional). The site (Vercel) must be on main
   before the switch, or customers see no card and no price.
2. **Studio v2 for everyone:** maestro-api only offers Nightmare Wheel to accounts that pass `STUDIO_V2_ACCESS` too.
3. **Owner decides** the fix-round price. Live now: 20. Measured fix call on a 60 s video: $0.04 -> 3x = $0.12 = 6 credits; a 120 s fix is maybe ~$0.08 -> 12 credits. Recommendation: 10 (one SQL line: update tool_prices set flat_credits = 10 where tool_key = 'nightmare-wheel:fix'; keep the brief text in styles.js equal).
4. **Not tested on a real customer account:** the "not enough credits" message (checked in code only; the owner
   account has a big balance). One check with a test account with < 35 credits before the switch is worth it.
5. Migrations: none left to run.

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
