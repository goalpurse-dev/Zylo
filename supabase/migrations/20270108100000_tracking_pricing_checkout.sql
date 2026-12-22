-- Owner, 2026-12-22 (step 5): tracking in our own database, tied to the user, in the EXISTING funnel event log
-- (funnel_events + track_funnel_event). Nothing here changes what anyone sees.
--   1. Pricing page: viewed (and from where), monthly/yearly switch, plan button, compare table, FAQ question, and ONE
--      summary row per visit (seconds, deepest scroll). Signed-out visitors too, under a random id kept in their
--      browser (anon_id); a signed-in visit stores user_id AND anon_id, so earlier anonymous rows of that browser can
--      be joined to the account in a query. No other identifier is stored.
--   2. Checkout opened / paid / left without paying, and 4. plan cancelled: written by the server (create-checkout-session
--      and stripe-webhook) with a "ref" (Stripe session or subscription id), so a Stripe retry never adds a second row.
--   3. Credits ran out: the first time per account; the server reads the balance, the page only says what was needed.
--   5. "What stopped you?" after leaving checkout unpaid: checkout_exit_state() + save_checkout_exit().
--   6. Light: at most 120 rows per account / 60 per browser per 10 minutes, 600 anonymous rows a minute for the whole
--      site; these rows are deleted after 12 months by the existing nightly clean-up job (storage-cleanup, 03:30 UTC).
-- Safe with the live site: the old 2-argument track_funnel_event calls still work through the new argument's default.
-- Rollback: supabase/rollbacks/20270108100000_tracking_pricing_checkout_rollback.sql

-- ---------- the log: anonymous rows, server refs ----------
ALTER TABLE public.funnel_events ALTER COLUMN user_id DROP NOT NULL;
ALTER TABLE public.funnel_events ADD COLUMN IF NOT EXISTS anon_id uuid;
ALTER TABLE public.funnel_events DROP CONSTRAINT IF EXISTS funnel_events_someone;
ALTER TABLE public.funnel_events ADD CONSTRAINT funnel_events_someone CHECK (user_id IS NOT NULL OR anon_id IS NOT NULL) NOT VALID;
CREATE INDEX IF NOT EXISTS funnel_events_anon ON public.funnel_events (anon_id, created_at) WHERE anon_id IS NOT NULL;
CREATE INDEX IF NOT EXISTS funnel_events_anon_time ON public.funnel_events (created_at) WHERE user_id IS NULL;
-- one row per Stripe session / subscription and event, however often Stripe sends it
CREATE UNIQUE INDEX IF NOT EXISTS funnel_events_ref_once ON public.funnel_events (event, (props->>'ref')) WHERE props ? 'ref';
-- "the first time": one credits_ran_out per account
CREATE UNIQUE INDEX IF NOT EXISTS funnel_events_credits_once ON public.funnel_events (user_id, event) WHERE event = 'credits_ran_out';

-- ---------- what the browser may report ----------
-- One function, not two: an overload would make the live page's 2-argument call ambiguous.
DROP FUNCTION IF EXISTS public.track_funnel_event(text, jsonb);
CREATE OR REPLACE FUNCTION public.track_funnel_event(p_event text, p_props jsonb DEFAULT '{}'::jsonb, p_anon_id uuid DEFAULT NULL)
RETURNS void LANGUAGE plpgsql SECURITY DEFINER SET search_path = public AS $$
DECLARE
  v_user uuid := auth.uid();
  v_props jsonb := COALESCE(p_props, '{}'::jsonb) - 'ref';  -- a ref is only ever set by the server
  v_needed int;
  v_balance int;
BEGIN
  IF v_user IS NULL AND p_anon_id IS NULL THEN RETURN; END IF;
  IF p_event NOT IN ('signed_up', 'survey_started', 'survey_answer', 'survey_completed', 'survey_skipped', 'plan_screen_shown', 'plan_screen_finished', 'tutorial_started', 'tutorial_step_completed', 'preview_watched_to_end', 'tutorial_skipped', 'upgrade_screen_shown', 'upgrade_click', 'compare_plan_click', 'checkout_opened', 'welcome_email_clicked', 'spam_note_shown', 'spam_note_found',
                     'pricing_viewed', 'pricing_interval', 'pricing_plan_click', 'pricing_compare_open', 'pricing_faq_open', 'pricing_visit_summary', 'credits_ran_out') THEN
    RAISE EXCEPTION 'UNKNOWN_EVENT' USING ERRCODE = '22023';
  END IF;
  -- signed out: only the pricing page
  IF v_user IS NULL AND p_event NOT LIKE 'pricing\_%' THEN RETURN; END IF;

  -- keep it light: a flood is dropped quietly
  IF v_user IS NOT NULL THEN
    IF (SELECT count(*) FROM public.funnel_events WHERE user_id = v_user AND created_at > now() - interval '10 minutes') >= 120 THEN RETURN; END IF;
  ELSE
    IF (SELECT count(*) FROM public.funnel_events WHERE anon_id = p_anon_id AND created_at > now() - interval '10 minutes') >= 60 THEN RETURN; END IF;
    IF (SELECT count(*) FROM public.funnel_events WHERE user_id IS NULL AND created_at > now() - interval '1 minute') >= 600 THEN RETURN; END IF;
  END IF;

  -- signed_up counts only for an account made in the last day: an old account can't enter the new funnel
  IF p_event = 'signed_up' AND NOT EXISTS (SELECT 1 FROM public.profiles WHERE id = v_user AND created_at > now() - interval '1 day') THEN RETURN; END IF;

  -- credits ran out: the page says which template and what it needed; the balance is read here
  IF p_event = 'credits_ran_out' THEN
    v_needed := CASE WHEN (v_props->>'needed') ~ '^[0-9]{1,7}$' THEN (v_props->>'needed')::int END;
    SELECT credit_balance INTO v_balance FROM public.profiles WHERE id = v_user;
    v_props := jsonb_build_object('template', left(COALESCE(v_props->>'template', 'unknown'), 40), 'needed', v_needed, 'balance', v_balance,
                                  'short', CASE WHEN v_needed IS NOT NULL THEN greatest(v_needed - COALESCE(v_balance, 0), 0) END);
  END IF;

  INSERT INTO public.funnel_events (user_id, anon_id, event, props) VALUES (v_user, p_anon_id, p_event, v_props) ON CONFLICT DO NOTHING;
END $$;
REVOKE ALL ON FUNCTION public.track_funnel_event(text, jsonb, uuid) FROM PUBLIC;
GRANT EXECUTE ON FUNCTION public.track_funnel_event(text, jsonb, uuid) TO anon, authenticated, service_role;

-- ---------- "What stopped you?" ----------
-- The account's checkout left unpaid in the last 24 hours that has not been asked about yet; null otherwise.
-- Never for someone who has ever paid (a paid grant, a live plan) or whose checkout was paid.
CREATE OR REPLACE FUNCTION public.checkout_exit_state()
RETURNS jsonb LANGUAGE plpgsql SECURITY DEFINER SET search_path = public AS $$
DECLARE v_user uuid := auth.uid(); v_open record;
BEGIN
  IF v_user IS NULL THEN RETURN NULL; END IF;
  IF EXISTS (SELECT 1 FROM public.profiles WHERE id = v_user AND (lower(COALESCE(plan_code, 'free')) <> 'free' OR stripe_subscription_status IN ('active', 'trialing'))) THEN RETURN NULL; END IF;
  IF EXISTS (SELECT 1 FROM public.credit_grants WHERE user_id = v_user AND reason IN ('subscription_create', 'topup', 'plan_renewal', 'plan_upgrade', 'annual_monthly_topup')) THEN RETURN NULL; END IF;
  SELECT props INTO v_open FROM public.funnel_events
   WHERE user_id = v_user AND event = 'checkout_opened' AND props ? 'ref' AND created_at > now() - interval '24 hours'
   ORDER BY created_at DESC LIMIT 1;
  IF NOT FOUND THEN RETURN NULL; END IF;
  IF EXISTS (SELECT 1 FROM public.funnel_events WHERE event IN ('checkout_paid', 'checkout_exit_shown', 'checkout_exit_answer') AND props->>'ref' = v_open.props->>'ref') THEN RETURN NULL; END IF;
  RETURN jsonb_build_object('ref', v_open.props->>'ref', 'kind', v_open.props->>'kind', 'plan', v_open.props->>'plan', 'interval', v_open.props->>'interval');
END $$;
REVOKE ALL ON FUNCTION public.checkout_exit_state() FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.checkout_exit_state() TO authenticated, service_role;

-- p_answer: 'shown' (the box appeared), 'payment_failed', 'too_expensive', 'just_looking', 'other', 'dismissed' (closed).
-- p_detail (after 'payment_failed'): 'card_declined', 'method_missing', 'other'. p_text: the optional words (300 chars).
-- One "shown" and one answer per checkout; plan, interval, country and currency are copied from the checkout itself.
CREATE OR REPLACE FUNCTION public.save_checkout_exit(p_ref text, p_answer text, p_detail text DEFAULT NULL, p_text text DEFAULT NULL)
RETURNS void LANGUAGE plpgsql SECURITY DEFINER SET search_path = public AS $$
DECLARE v_user uuid := auth.uid(); v_open jsonb;
BEGIN
  IF v_user IS NULL THEN RAISE EXCEPTION 'AUTH_REQUIRED' USING ERRCODE = '42501'; END IF;
  IF p_answer IS NULL OR p_answer NOT IN ('shown', 'payment_failed', 'too_expensive', 'just_looking', 'other', 'dismissed') THEN RETURN; END IF;
  SELECT props INTO v_open FROM public.funnel_events
   WHERE user_id = v_user AND event = 'checkout_opened' AND props->>'ref' = p_ref LIMIT 1;
  IF v_open IS NULL THEN RETURN; END IF;  -- not this account's checkout
  INSERT INTO public.funnel_events (user_id, event, props) VALUES (v_user,
    CASE WHEN p_answer = 'shown' THEN 'checkout_exit_shown' ELSE 'checkout_exit_answer' END,
    jsonb_strip_nulls(jsonb_build_object('ref', p_ref, 'answer', CASE WHEN p_answer = 'shown' THEN NULL ELSE p_answer END,
      'detail', CASE WHEN p_answer = 'payment_failed' AND p_detail IN ('card_declined', 'method_missing', 'other') THEN p_detail END,
      'text', NULLIF(left(btrim(COALESCE(p_text, '')), 300), ''),
      'kind', v_open->>'kind', 'plan', v_open->>'plan', 'interval', v_open->>'interval', 'pack', v_open->>'pack',
      'country', v_open->>'country', 'currency', v_open->>'currency')))
  ON CONFLICT DO NOTHING;
END $$;
REVOKE ALL ON FUNCTION public.save_checkout_exit(text, text, text, text) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.save_checkout_exit(text, text, text, text) TO authenticated, service_role;

-- ---------- 12 months, in the existing nightly clean-up job ----------
CREATE OR REPLACE FUNCTION private.prune_old_tracking()
RETURNS int LANGUAGE plpgsql SECURITY DEFINER SET search_path = public AS $$
DECLARE v_n int;
BEGIN
  DELETE FROM public.funnel_events WHERE id IN (
    SELECT id FROM public.funnel_events
     WHERE created_at < now() - interval '12 months'
       AND (event LIKE 'pricing\_%' OR event IN ('checkout_opened', 'checkout_paid', 'checkout_expired', 'checkout_exit_shown', 'checkout_exit_answer', 'credits_ran_out', 'plan_cancelled'))
     LIMIT 50000);
  GET DIAGNOSTICS v_n = ROW_COUNT;
  RETURN v_n;
END $$;
REVOKE ALL ON FUNCTION private.prune_old_tracking() FROM PUBLIC, anon, authenticated;
SELECT cron.alter_job(jobid, command := 'select private.trigger_storage_cleanup(); select private.prune_old_tracking();')
  FROM cron.job WHERE jobname = 'storage-cleanup';

NOTIFY pgrst, 'reload schema';
