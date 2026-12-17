# stripe-webhook, as live on 2026-12-17

Downloaded from the live project with `supabase functions download stripe-webhook --use-api` (CLI 2.80.0), committed
as-is so the deployed source is saved. Not deployed from here, and kept outside supabase/functions so it never is.

Compared with supabase/functions on laptop-transfer the same day:
- stripe-webhook/index.ts: the same code; only comments differ.
- _shared/signupBonus.js: only the sign-up bonus line's wording (the site's "with your first paid plan", 2026-12-17).
- _shared/affiliate/config.js: signupBonusCredits 5 here, 30 in the repo. The webhook never reads it; the bonus is
  given by affiliate-api, and live affiliate-api has 30. This copy is from before the 2026-11-25 change to 30.
- _shared/rewards/config.js: freeVideo here reads the live In This Town price (toolKey); the repo uses a fixed 200
  credits (2026-11-30). Only the Rewards cards' "about N videos" estimate uses it, not the webhook.
- offer.js, stripePlanPrices.js: identical.
