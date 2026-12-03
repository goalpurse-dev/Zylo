-- Scary Stories, owner 2026-12-03: ONE free first episode for accounts that have never paid (no plan, no subscription,
-- no credit pack, ever). It costs us ~$0.01: the episode reuses a script from the library below (one per story + twist +
-- country, written once) and only the render runs. A combination nobody has made yet is written once (~$0.10) and then
-- saved for everyone after. Paid episodes 2+ of that series cost the normal price.

-- which runs were the free first episode (a failed one doesn't count: it can be made again)
ALTER TABLE public.scary_runs ADD COLUMN IF NOT EXISTS free boolean NOT NULL DEFAULT false;
CREATE UNIQUE INDEX IF NOT EXISTS scary_runs_one_free ON public.scary_runs (user_id) WHERE free AND status <> 'failed';

-- the script library: an episode 1 written without the user's own idea, reused by free episodes of the same pick
CREATE TABLE IF NOT EXISTS public.scary_stock_scripts (
  scenario text NOT NULL,
  twist text NOT NULL,
  country text NOT NULL DEFAULT 'US',
  script jsonb NOT NULL,
  memory jsonb NOT NULL DEFAULT '{}'::jsonb,
  fingerprint text,
  source_run uuid,
  uses integer NOT NULL DEFAULT 0,
  created_at timestamptz NOT NULL DEFAULT now(),
  PRIMARY KEY (scenario, twist, country)
);
ALTER TABLE public.scary_stock_scripts ENABLE ROW LEVEL SECURITY;
REVOKE ALL ON public.scary_stock_scripts FROM PUBLIC, anon, authenticated;
GRANT ALL ON public.scary_stock_scripts TO service_role;

-- may this account have its free first episode? 'OK' or the reason it may not
CREATE OR REPLACE FUNCTION public.scary_free_status(p_user uuid)
RETURNS text
LANGUAGE plpgsql STABLE SECURITY DEFINER SET search_path = public
AS $$
DECLARE v_plan text; v_sub text; v_confirmed timestamptz;
BEGIN
  SELECT coalesce(plan_code, 'free'), stripe_subscription_id INTO v_plan, v_sub FROM public.profiles WHERE id = p_user;
  IF NOT FOUND THEN RETURN 'NO_PROFILE'; END IF;
  IF v_plan <> 'free' OR v_sub IS NOT NULL THEN RETURN 'PAID'; END IF;
  IF EXISTS (SELECT 1 FROM public.credit_grants WHERE user_id = p_user
             AND reason IN ('plan_renewal', 'plan_upgrade', 'subscription_create', 'annual_monthly_topup', 'topup', 'invoice_failed')) THEN
    RETURN 'PAID';
  END IF;
  SELECT email_confirmed_at INTO v_confirmed FROM auth.users WHERE id = p_user;
  IF v_confirmed IS NULL THEN RETURN 'UNCONFIRMED'; END IF;
  IF EXISTS (SELECT 1 FROM public.scary_runs WHERE user_id = p_user AND free AND status <> 'failed') THEN RETURN 'USED'; END IF;
  RETURN 'OK';
END;
$$;

-- the free start: checks again inside the transaction (the unique index stops two at once), the daily cap on all free
-- episodes, then queues episode 1 with nothing charged
CREATE OR REPLACE FUNCTION public.scary_start_free(p_user uuid, p_series uuid, p_daily_cap integer, p_env text DEFAULT 'prod')
RETURNS public.scary_runs
LANGUAGE plpgsql SECURITY DEFINER SET search_path = public
AS $$
DECLARE v_run public.scary_runs; v_status text;
BEGIN
  IF NOT EXISTS (SELECT 1 FROM public.scary_series WHERE id = p_series AND user_id = p_user) THEN RAISE EXCEPTION 'SERIES_NOT_FOUND'; END IF;
  v_status := public.scary_free_status(p_user);
  IF v_status <> 'OK' THEN RAISE EXCEPTION 'FREE_%', v_status; END IF;
  IF (SELECT count(*) FROM public.scary_runs WHERE free AND created_at > now() - interval '24 hours') >= coalesce(p_daily_cap, 0) THEN
    RAISE EXCEPTION 'FREE_BUSY';
  END IF;
  DELETE FROM public.scary_runs WHERE series_id = p_series AND episode = 1 AND status = 'failed';
  INSERT INTO public.scary_runs (user_id, series_id, episode, credits_charged, free, env)
  VALUES (p_user, p_series, 1, 0, true, COALESCE(p_env, 'prod'))
  RETURNING * INTO v_run;
  RETURN v_run;
END;
$$;

REVOKE ALL ON FUNCTION public.scary_free_status(uuid) FROM PUBLIC, anon, authenticated;
REVOKE ALL ON FUNCTION public.scary_start_free(uuid, uuid, integer, text) FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.scary_free_status(uuid) TO service_role;
GRANT EXECUTE ON FUNCTION public.scary_start_free(uuid, uuid, integer, text) TO service_role;
