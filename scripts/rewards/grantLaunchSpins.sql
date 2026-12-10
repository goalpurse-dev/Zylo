-- LAUNCH (owner 2026-12-10): ONE unclaimed wheel spin for every email-opted-in user, source 'email-launch-dec',
-- expiring in 7 days. Opted in = profiles.email_updates is true (the same rule as the email gate claim_email_send).
-- Skipped: suppressed addresses (unsubscribed / bounced / complained: email_suppressions), banned or deleted accounts,
-- profiles with no address. One spin per user even if run twice (UNIQUE (user_id, source) + ON CONFLICT DO NOTHING):
-- a second run grants 0. Needs migration 20270102130000_wheel_spin_expiry first. Returns the number granted now.
WITH granted AS (
  INSERT INTO public.wheel_spins (user_id, source, expires_at)
  SELECT p.id, 'email-launch-dec', now() + interval '7 days'
    FROM public.profiles p
    JOIN auth.users u ON u.id = p.id
   WHERE p.email_updates IS TRUE
     AND coalesce(btrim(p.email), '') <> ''
     AND NOT EXISTS (SELECT 1 FROM public.email_suppressions s WHERE s.email = lower(btrim(p.email)))
     AND (u.banned_until IS NULL OR u.banned_until <= now())
     AND u.deleted_at IS NULL
  ON CONFLICT (user_id, source) DO NOTHING
  RETURNING 1
)
SELECT count(*) AS granted,
       (SELECT count(*) FROM public.wheel_spins WHERE source = 'email-launch-dec') AS total_email_launch_spins
  FROM granted;
