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
DECLARE v_plan text; v_sub text;
BEGIN
  SELECT coalesce(plan_code, 'free'), stripe_subscription_id INTO v_plan, v_sub FROM public.profiles WHERE id = p_user;
  IF NOT FOUND THEN RETURN 'NO_PROFILE'; END IF;
  IF v_plan <> 'free' OR v_sub IS NOT NULL THEN RETURN 'PAID'; END IF;
  IF EXISTS (SELECT 1 FROM public.credit_grants WHERE user_id = p_user
             AND reason IN ('plan_renewal', 'plan_upgrade', 'subscription_create', 'annual_monthly_topup', 'topup', 'invoice_failed')) THEN
    RETURN 'PAID';
  END IF;
  -- (owner 2026-12-04) no email-confirmed rule: Zyvo has no email confirmation step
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

-- ---------------------------------------------------------------------------------------------------------------------
-- (owner 2026-12-04) THE FOLLOW-UP after a free first episode, while no plan is bought (_shared/scary/freeFollowup.js
-- has the timing and the texts; the scary-followup function sends them every 10 minutes while the switch is on):
--   60 min  "Your episode 2 is waiting"
--   1 day   "Make episode 2, 10% off" (the code in scary_followup_settings.code)
--   3 days  "Last chance": the free episode is removed at 4 days
--   4 days  the free episode's video is deleted and its episode 2 can't be made any more
-- Buying anything stops it all; nothing is ever removed after a purchase.
create table if not exists public.scary_followup_settings (
  id int primary key default 1 check (id = 1),
  "on" boolean not null default false,
  starts_at timestamptz,                      -- the first "on": only free episodes finished after it are followed up
  code text,                                  -- the 10% Stripe promotion code email 2 shows (email 2 waits until it is set)
  daily_cap int not null default 300 check (daily_cap between 0 and 2000),
  per_tick int not null default 25 check (per_tick between 0 and 100),
  skip_emails text[] not null default '{}',
  updated_at timestamptz not null default now()
);
insert into public.scary_followup_settings (id) values (1) on conflict (id) do nothing;
alter table public.scary_followup_settings enable row level security;

create table if not exists public.scary_followups (
  run_id uuid primary key references public.scary_runs(id) on delete cascade,
  user_id uuid not null references auth.users(id) on delete cascade,
  series_id uuid not null references public.scary_series(id) on delete cascade,
  email text not null,
  done_at timestamptz not null,               -- when the free episode finished
  expires_at timestamptz not null,            -- done_at + 4 days: the video and episode 2 go, unless they bought
  paid_at timestamptz,
  stopped_at timestamptz,
  stop_reason text,                           -- paid / done / declined / owner / no_email / gate
  gate_reason text,
  expired_at timestamptz,                     -- when the video was really removed
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);
create index if not exists scary_followups_user on public.scary_followups (user_id);
create index if not exists scary_followups_running on public.scary_followups (done_at) where stopped_at is null;
alter table public.scary_followups enable row level security;

create table if not exists public.scary_followup_sends (
  run_id uuid not null references public.scary_followups(run_id) on delete cascade,
  step smallint not null check (step between 1 and 3),
  resend_id text,
  skipped text,
  sent_at timestamptz not null default now(),
  primary key (run_id, step)
);
create index if not exists scary_followup_sends_sent_at on public.scary_followup_sends (sent_at);
alter table public.scary_followup_sends enable row level security;

create or replace function private.trigger_scary_followup()
returns void
language plpgsql
security definer
set search_path to ''
as $$
declare secret text; fn_url text;
begin
  if not coalesce((select "on" from public.scary_followup_settings where id = 1), false) then
    return;
  end if;
  select decrypted_secret into secret from vault.decrypted_secrets where name = 'ops_health_secret' limit 1;
  select decrypted_secret into fn_url from vault.decrypted_secrets where name = 'ops_health_url' limit 1;
  if secret is null or fn_url is null or fn_url !~ '/ops-health$' then
    return;
  end if;
  perform net.http_post(
    url := regexp_replace(fn_url, '/ops-health$', '/scary-followup'),
    headers := jsonb_build_object('Content-Type', 'application/json', 'x-ops-secret', secret),
    body := jsonb_build_object('action', 'tick'),
    timeout_milliseconds := 60000
  );
end;
$$;
revoke all on function private.trigger_scary_followup() from public, anon, authenticated;

select cron.unschedule('scary-followup') where exists (select 1 from cron.job where jobname = 'scary-followup');
select cron.schedule('scary-followup', '*/10 * * * *', 'select private.trigger_scary_followup();');
