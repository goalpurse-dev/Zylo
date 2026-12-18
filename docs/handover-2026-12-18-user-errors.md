# Handover: user errors round (2026-12-18)

Source: the 7-day review of user errors, alert emails and Maestro questions (12-18 Dec 2026).
Branch laptop-transfer, then main. Function deploys are run by the owner (the commands are at the end).

## Done in this round

1. **Plan card: Generate on the card.** Every Maestro plan card shows "Generate · N credits" and
   "N credits · you have M". If the balance is short, the card says "This video costs N credits. You have M." and shows
   Get credits (/pricing). The plan stays on screen. The prompt tells Maestro the button is already there.
   Screenshots: `artifacts/maestro-plan-card-2026-12-18/`.
2. **Claude connection.**
   - "We couldn't find that script" (15 times): "Make it with your Claude" hands Claude a Director plan id, but
     `make_video_in_zyvo` only looked in `blocky_worlds_drafts`. Now a plan id is accepted: its lines are saved word
     for word as an In This Town script (`saveScript`, the same checks), then it is charged once and started. Other
     templates and other people's plans are refused, with no charge. The shared splitter is `_shared/director/townLines.js`.
   - "Short outage" (11 times): the RunPod balance was under $1 from 13 Dec 13:08 to about 17 Dec 21:00. The worker health check
     (`runpod.ok = balance >= 1`) refuses every In This Town order while that holds. No code fault; the balance was
     topped up on 17 Dec.
3. **Outages.**
   - The OpenAI backup returned 404 on all 356 calls since 12 Dec (model gpt-5-mini; the server key cannot use it, and
     ops-health's probe on gpt-4o-mini works). `_shared/ai.js` (and its copy `_shared/blocky/ai.js`) now retries a 404
     on gpt-4o-mini and logs OpenAI's own reason. It could not be switched off instead because the project is at the 100-secret limit.
   - A failed Maestro message now stays in the chat with "We're having a short outage, try again soon." and a
     Try again button (`isFailedRow`, `retryOf`; any attached script and images are carried over to the retry).
   - The alert emails now say what the user saw.
4. **Small ones.**
   - The Runware switch `overload:runware:400@6` had stuck since 27 Nov. The real overload lasted 15:10-15:20 that day. After
     that every request went to the backup, so the main model never answered and "since" was never cleared (1,842
     switches, 174 alert emails). The row was reset on 18 Dec. `modelOverload.ts` now re-checks by itself: 10 quiet
     minutes after the last pause, the main model is tried again, one request at a time. An overload more than an hour after the
     last one starts a new run.
   - Quick Generate: "Short clip" (video:seedance15pro, min_plan starter) shows a lock and "Starter plan" for free
     accounts and guests. Pressing it opens the upgrade dialog, and Generate never sends a locked clip (there were 34 refusals in a month).

## Not now (owner, 2026-12-18)

- **Pasted scripts**: users paste a whole finished script into Maestro and expect it used as written.
- **Video lengths**: users ask for lengths the templates don't offer.
- **Non-English**: users write to Maestro in other languages.

## Owner's to do (no code)

- **RunPod balance**: under $1 means every In This Town order is refused as a "short outage". A low-balance email
  before $1 would warn earlier (not built).
- **ElevenLabs**: the quota ran out on 11 Dec (3 failed orders, refunded). The voice health check gets 401 "missing permission
  user_read", so it cannot see the quota. Give the key the user_read permission (in the ElevenLabs dashboard).

## Not checked

- Live code could not be diffed before deploy (the Supabase CLI is blocked on this PC). The functions below were last
  to deploy (maestro-api, director-api, zyvo-mcp, job-worker, runware-image, render-long-form-scene) were not compared with
  live. Compare them with the dashboard before deploying if in doubt.
- The OpenAI fix reaches the other ~35 functions that use `_shared/ai.js` on their next deploy.
