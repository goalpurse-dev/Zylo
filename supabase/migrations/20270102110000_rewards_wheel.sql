-- REWARDS: SPIN THE WHEEL + LEVELS (owner 2026-12-09). Run on production 2026-12-09 (Part B, after a backup).
-- New tables and functions only, plus ONE new trigger on profiles (it only reads the balance change and writes
-- wheel_levels; it never changes profiles). The rules (prizes, odds, levels) are in
-- supabase/functions/_shared/wheel/config.js; wheel-api is the only caller (service role), behind REWARDS_ACCESS.
--
--   wheel_spins   one row per EARNED spin (onboarding, level:2, level:3, ...); the first result is kept for good
--   wheel_prizes  the prize of a spin: ready -> reserved (a video start took it) -> used (the video was made);
--                 a failed video (or a start that never made its job) puts it back to ready
--   wheel_levels  credits SPENT per account (not bought): the level bar

CREATE TABLE IF NOT EXISTS public.wheel_spins (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id uuid NOT NULL REFERENCES auth.users (id) ON DELETE CASCADE,
  source text NOT NULL,                       -- 'onboarding' | 'level:<n>'
  prize text,                                 -- null until spun; then never changes
  roll integer,                               -- 0..9999, the server's secure roll
  spun_at timestamptz,
  created_at timestamptz NOT NULL DEFAULT now(),
  UNIQUE (user_id, source)
);
CREATE INDEX IF NOT EXISTS wheel_spins_user ON public.wheel_spins (user_id, created_at DESC);

CREATE TABLE IF NOT EXISTS public.wheel_prizes (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id uuid NOT NULL REFERENCES auth.users (id) ON DELETE CASCADE,
  spin_id uuid NOT NULL UNIQUE REFERENCES public.wheel_spins (id) ON DELETE CASCADE,
  prize text NOT NULL,                        -- reddit | document | scary | nightmare | town
  template text NOT NULL,                     -- clipping-reddit | clipping-document | scary-stories | nightmare-wheel | in-this-town
  length_sec integer NOT NULL,
  status text NOT NULL DEFAULT 'ready' CHECK (status IN ('ready', 'reserved', 'used')),
  job_table text CHECK (job_table IS NULL OR job_table IN ('clip_jobs', 'scary_runs', 'nw_jobs', 'blocky_worlds_runs')),
  job_id uuid,
  reserved_at timestamptz,
  used_at timestamptz,
  created_at timestamptz NOT NULL DEFAULT now()
);
CREATE INDEX IF NOT EXISTS wheel_prizes_user ON public.wheel_prizes (user_id, status);
CREATE INDEX IF NOT EXISTS wheel_prizes_reserved_day ON public.wheel_prizes (reserved_at) WHERE status <> 'ready';

CREATE TABLE IF NOT EXISTS public.wheel_levels (
  user_id uuid PRIMARY KEY REFERENCES auth.users (id) ON DELETE CASCADE,
  spent bigint NOT NULL DEFAULT 0,            -- credits spent since this migration ran (refunds taken back)
  refundable bigint NOT NULL DEFAULT 0,       -- spent in the current 24 h window: a refund can take back at most this
  window_start timestamptz,
  awarded_level integer,                      -- the highest level whose spin was given (null = not seen yet)
  updated_at timestamptz NOT NULL DEFAULT now()
);

ALTER TABLE public.wheel_spins ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.wheel_prizes ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.wheel_levels ENABLE ROW LEVEL SECURITY;
REVOKE ALL ON public.wheel_spins, public.wheel_prizes, public.wheel_levels FROM PUBLIC, anon, authenticated;
GRANT ALL ON public.wheel_spins, public.wheel_prizes, public.wheel_levels TO service_role;

-- ------------------------------------------------------------------------------------------------ spending -> levels
-- A balance that goes DOWN is spending. A balance that goes UP is either a purchase / grant or a refund of a failed job.
-- Purchases, grants and clawbacks all write a credit_grants row in the SAME transaction (grant_credits_once,
-- rewards_take_back; checked 2026-12-09: no edge function changes credit_balance any other way), so a change with
-- such a row (created_at = now(), the transaction's start) is skipped either way: not spending, not a refund.
-- A refund is taken back from what was spent in the last 24 h, never more (so the meter can only under-count).
-- FAILS SAFE: everything runs inside its own exception block (any error = a warning, the balance update goes on),
-- waits at most 200 ms for the wheel_levels row lock, and it is an AFTER trigger that never changes profiles.
CREATE OR REPLACE FUNCTION public.wheel_track_spend()
RETURNS trigger
LANGUAGE plpgsql SECURITY DEFINER SET search_path = public SET lock_timeout = '200ms'
AS $$
DECLARE d bigint; v public.wheel_levels; back bigint;
BEGIN
  BEGIN
    d := COALESCE(NEW.credit_balance, 0)::bigint - COALESCE(OLD.credit_balance, 0)::bigint;
    IF d = 0 THEN RETURN NEW; END IF;
    -- a prize start (wheel_scary_start / wheel_town_start_run) adds the price and takes it again: not spending
    IF current_setting('wheel.prize', true) = 'on' THEN RETURN NEW; END IF;
    -- a purchase, a grant or a clawback (its credit_grants row is from this same transaction): not spending, not a refund
    IF EXISTS (SELECT 1 FROM public.credit_grants WHERE user_id = NEW.id AND created_at = now()) THEN RETURN NEW; END IF;
    INSERT INTO public.wheel_levels (user_id) VALUES (NEW.id) ON CONFLICT (user_id) DO NOTHING;
    SELECT * INTO v FROM public.wheel_levels WHERE user_id = NEW.id FOR UPDATE;
    IF d < 0 THEN
      IF v.window_start IS NULL OR v.window_start < now() - interval '24 hours' THEN
        UPDATE public.wheel_levels SET spent = spent + (-d), refundable = (-d), window_start = now(), updated_at = now() WHERE user_id = NEW.id;
      ELSE
        UPDATE public.wheel_levels SET spent = spent + (-d), refundable = refundable + (-d), updated_at = now() WHERE user_id = NEW.id;
      END IF;
    ELSIF v.window_start IS NOT NULL AND v.window_start >= now() - interval '24 hours' THEN
      back := LEAST(d, v.refundable);
      IF back > 0 THEN
        UPDATE public.wheel_levels SET spent = GREATEST(0, spent - back), refundable = refundable - back, updated_at = now() WHERE user_id = NEW.id;
      END IF;
    END IF;
  EXCEPTION WHEN OTHERS THEN
    RAISE WARNING 'wheel_track_spend: %', SQLERRM;
  END;
  RETURN NEW;
END;
$$;
DROP TRIGGER IF EXISTS wheel_track_spend ON public.profiles;
CREATE TRIGGER wheel_track_spend AFTER UPDATE OF credit_balance ON public.profiles
  FOR EACH ROW WHEN (OLD.credit_balance IS DISTINCT FROM NEW.credit_balance) EXECUTE FUNCTION public.wheel_track_spend();

-- the level spins: the first look sets the baseline (no spins for levels reached before the meter existed); after
-- that every new level gets one spin ('level:<n>'). p_level is worked out by wheel-api from wheel_levels.spent.
CREATE OR REPLACE FUNCTION public.wheel_award_levels(p_user uuid, p_level integer)
RETURNS integer[]
LANGUAGE plpgsql SECURITY DEFINER SET search_path = public
AS $$
DECLARE v public.wheel_levels; n integer; out integer[] := '{}';
BEGIN
  INSERT INTO public.wheel_levels (user_id) VALUES (p_user) ON CONFLICT (user_id) DO NOTHING;
  SELECT * INTO v FROM public.wheel_levels WHERE user_id = p_user FOR UPDATE;
  IF v.awarded_level IS NULL THEN
    UPDATE public.wheel_levels SET awarded_level = p_level, updated_at = now() WHERE user_id = p_user;
    RETURN out;
  END IF;
  IF p_level > v.awarded_level THEN
    FOR n IN (v.awarded_level + 1)..p_level LOOP
      INSERT INTO public.wheel_spins (user_id, source) VALUES (p_user, 'level:' || n) ON CONFLICT (user_id, source) DO NOTHING;
      out := out || n;
    END LOOP;
    UPDATE public.wheel_levels SET awarded_level = p_level, updated_at = now() WHERE user_id = p_user;
  END IF;
  RETURN out;
END;
$$;

-- an earned spin (idempotent: the same source twice is the same spin)
CREATE OR REPLACE FUNCTION public.wheel_earn_spin(p_user uuid, p_source text)
RETURNS public.wheel_spins
LANGUAGE plpgsql SECURITY DEFINER SET search_path = public
AS $$
DECLARE s public.wheel_spins;
BEGIN
  INSERT INTO public.wheel_spins (user_id, source) VALUES (p_user, p_source) ON CONFLICT (user_id, source) DO NOTHING;
  SELECT * INTO s FROM public.wheel_spins WHERE user_id = p_user AND source = p_source;
  RETURN s;
END;
$$;

-- THE SPIN: the first result is kept. wheel-api rolls with secure randomness and passes the result; a second call for
-- the same spin (refresh, Back, double tap) gets the stored result back, never a new roll.
CREATE OR REPLACE FUNCTION public.wheel_spin(p_user uuid, p_spin uuid, p_prize text, p_template text, p_length integer, p_roll integer)
RETURNS jsonb
LANGUAGE plpgsql SECURITY DEFINER SET search_path = public
AS $$
DECLARE s public.wheel_spins; pr public.wheel_prizes; fresh boolean := false;
BEGIN
  SELECT * INTO s FROM public.wheel_spins WHERE id = p_spin AND user_id = p_user FOR UPDATE;
  IF NOT FOUND THEN RAISE EXCEPTION 'NO_SPIN'; END IF;
  IF s.prize IS NULL THEN
    UPDATE public.wheel_spins SET prize = p_prize, roll = p_roll, spun_at = now() WHERE id = s.id RETURNING * INTO s;
    INSERT INTO public.wheel_prizes (user_id, spin_id, prize, template, length_sec) VALUES (p_user, s.id, p_prize, p_template, p_length)
      RETURNING * INTO pr;
    fresh := true;
  ELSE
    SELECT * INTO pr FROM public.wheel_prizes WHERE spin_id = s.id;
  END IF;
  RETURN jsonb_build_object('spin', to_jsonb(s), 'prize', to_jsonb(pr), 'fresh', fresh);
END;
$$;

-- a video start takes a prize: it must be this account's, ready, and for this template; the daily cap counts every
-- prize taken today (UTC) across all users. Over the cap: PRIZE_BUSY, the prize stays ready for tomorrow.
CREATE OR REPLACE FUNCTION public.wheel_reserve_prize(p_user uuid, p_prize uuid, p_template text, p_cap integer)
RETURNS public.wheel_prizes
LANGUAGE plpgsql SECURITY DEFINER SET search_path = public
AS $$
DECLARE pr public.wheel_prizes;
BEGIN
  SELECT * INTO pr FROM public.wheel_prizes WHERE id = p_prize AND user_id = p_user FOR UPDATE;
  IF NOT FOUND THEN RAISE EXCEPTION 'NO_PRIZE'; END IF;
  IF pr.template <> p_template THEN RAISE EXCEPTION 'PRIZE_OTHER_TEMPLATE'; END IF;
  IF pr.status <> 'ready' THEN RAISE EXCEPTION 'PRIZE_USED'; END IF;
  PERFORM pg_advisory_xact_lock(hashtext('wheel_prize_day'));
  IF (SELECT count(*) FROM public.wheel_prizes WHERE status <> 'ready' AND reserved_at >= date_trunc('day', now() AT TIME ZONE 'utc') AT TIME ZONE 'utc') >= COALESCE(p_cap, 0) THEN
    RAISE EXCEPTION 'PRIZE_BUSY';
  END IF;
  UPDATE public.wheel_prizes SET status = 'reserved', reserved_at = now(), job_table = NULL, job_id = NULL WHERE id = pr.id RETURNING * INTO pr;
  RETURN pr;
END;
$$;

CREATE OR REPLACE FUNCTION public.wheel_attach_prize(p_prize uuid, p_table text, p_job uuid)
RETURNS void
LANGUAGE sql SECURITY DEFINER SET search_path = public
AS $$
  UPDATE public.wheel_prizes SET job_table = p_table, job_id = p_job WHERE id = p_prize AND status = 'reserved';
$$;

CREATE OR REPLACE FUNCTION public.wheel_release_prize(p_prize uuid)
RETURNS void
LANGUAGE sql SECURITY DEFINER SET search_path = public
AS $$
  UPDATE public.wheel_prizes SET status = 'ready', reserved_at = NULL, job_table = NULL, job_id = NULL WHERE id = p_prize AND status = 'reserved';
$$;

-- a taken prize follows its video: done -> used; failed -> back to ready; no job after 15 min -> back to ready
CREATE OR REPLACE FUNCTION public.wheel_settle(p_user uuid)
RETURNS integer
LANGUAGE plpgsql SECURITY DEFINER SET search_path = public
AS $$
DECLARE pr public.wheel_prizes; st text; n integer := 0;
BEGIN
  FOR pr IN SELECT * FROM public.wheel_prizes WHERE user_id = p_user AND status = 'reserved' FOR UPDATE LOOP
    IF pr.job_id IS NULL THEN
      IF pr.reserved_at < now() - interval '15 minutes' THEN
        UPDATE public.wheel_prizes SET status = 'ready', reserved_at = NULL WHERE id = pr.id; n := n + 1;
      END IF;
      CONTINUE;
    END IF;
    st := NULL;
    IF pr.job_table IN ('clip_jobs', 'scary_runs', 'nw_jobs', 'blocky_worlds_runs') THEN
      EXECUTE format('SELECT status::text FROM public.%I WHERE id = $1', pr.job_table) INTO st USING pr.job_id;
    END IF;
    IF st = 'done' THEN
      UPDATE public.wheel_prizes SET status = 'used', used_at = now() WHERE id = pr.id; n := n + 1;
    ELSIF st IS NULL OR st IN ('failed', 'canceled', 'cancelled', 'refunded') THEN
      UPDATE public.wheel_prizes SET status = 'ready', reserved_at = NULL, job_table = NULL, job_id = NULL WHERE id = pr.id; n := n + 1;
    END IF;
  END LOOP;
  RETURN n;
END;
$$;

-- PRIZE STARTS for the two video kinds whose start refuses 0 credits (scary_start, blocky_worlds_start_run): in ONE
-- transaction the price is added, the normal start takes it, and the run is marked as charged 0, so a failed run never
-- refunds real credits (the prize comes back instead, wheel_settle). The balance ends where it started; the spend
-- trigger skips it; credits_spent_today is put back. clip_start and nw_start take 0 credits as they are.
CREATE OR REPLACE FUNCTION public.wheel_scary_start(p_user uuid, p_series uuid, p_credits integer, p_env text DEFAULT 'prod')
RETURNS public.scary_runs
LANGUAGE plpgsql SECURITY DEFINER SET search_path = public
AS $$
DECLARE v_run public.scary_runs;
BEGIN
  IF p_credits IS NULL OR p_credits <= 0 THEN RAISE EXCEPTION 'INVALID_CREDIT_AMOUNT'; END IF;
  PERFORM set_config('wheel.prize', 'on', true);
  UPDATE public.profiles SET credit_balance = COALESCE(credit_balance, 0) + p_credits WHERE id = p_user;
  v_run := public.scary_start(p_user, p_series, 1, p_credits, p_env);
  UPDATE public.scary_runs SET credits_charged = 0 WHERE id = v_run.id RETURNING * INTO v_run;
  UPDATE public.profiles SET credits_spent_today = GREATEST(0, COALESCE(credits_spent_today, 0) - p_credits) WHERE id = p_user;
  PERFORM set_config('wheel.prize', '', true);
  RETURN v_run;
END;
$$;

CREATE OR REPLACE FUNCTION public.wheel_town_start_run(p_user uuid, p_draft uuid, p_title text, p_length integer,
  p_lines jsonb, p_narration text, p_post jsonb, p_narrator jsonb, p_end_card boolean, p_credits integer, p_env text,
  p_engine text DEFAULT 'pipeline')
RETURNS public.blocky_worlds_runs
LANGUAGE plpgsql SECURITY DEFINER SET search_path = public
AS $$
DECLARE v_run public.blocky_worlds_runs;
BEGIN
  IF p_credits IS NULL OR p_credits <= 0 THEN RAISE EXCEPTION 'INVALID_CREDIT_AMOUNT'; END IF;
  PERFORM set_config('wheel.prize', 'on', true);
  UPDATE public.profiles SET credit_balance = COALESCE(credit_balance, 0) + p_credits WHERE id = p_user;
  v_run := public.blocky_worlds_start_run(p_user, p_draft, p_title, p_length, p_lines, p_narration, p_post, p_narrator,
    p_end_card, p_credits, p_env, p_engine, NULL);
  UPDATE public.blocky_worlds_runs SET credits_charged = 0 WHERE id = v_run.id RETURNING * INTO v_run;
  UPDATE public.profiles SET credits_spent_today = GREATEST(0, COALESCE(credits_spent_today, 0) - p_credits) WHERE id = p_user;
  PERFORM set_config('wheel.prize', '', true);
  RETURN v_run;
END;
$$;
REVOKE ALL ON FUNCTION public.wheel_scary_start(uuid, uuid, integer, text) FROM PUBLIC, anon, authenticated;
REVOKE ALL ON FUNCTION public.wheel_town_start_run(uuid, uuid, text, integer, jsonb, text, jsonb, jsonb, boolean, integer, text, text) FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.wheel_scary_start(uuid, uuid, integer, text) TO service_role;
GRANT EXECUTE ON FUNCTION public.wheel_town_start_run(uuid, uuid, text, integer, jsonb, text, jsonb, jsonb, boolean, integer, text, text) TO service_role;

REVOKE ALL ON FUNCTION public.wheel_track_spend() FROM PUBLIC, anon, authenticated;
REVOKE ALL ON FUNCTION public.wheel_award_levels(uuid, integer) FROM PUBLIC, anon, authenticated;
REVOKE ALL ON FUNCTION public.wheel_earn_spin(uuid, text) FROM PUBLIC, anon, authenticated;
REVOKE ALL ON FUNCTION public.wheel_spin(uuid, uuid, text, text, integer, integer) FROM PUBLIC, anon, authenticated;
REVOKE ALL ON FUNCTION public.wheel_reserve_prize(uuid, uuid, text, integer) FROM PUBLIC, anon, authenticated;
REVOKE ALL ON FUNCTION public.wheel_attach_prize(uuid, text, uuid) FROM PUBLIC, anon, authenticated;
REVOKE ALL ON FUNCTION public.wheel_release_prize(uuid) FROM PUBLIC, anon, authenticated;
REVOKE ALL ON FUNCTION public.wheel_settle(uuid) FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.wheel_award_levels(uuid, integer), public.wheel_earn_spin(uuid, text),
  public.wheel_spin(uuid, uuid, text, text, integer, integer), public.wheel_reserve_prize(uuid, uuid, text, integer),
  public.wheel_attach_prize(uuid, text, uuid), public.wheel_release_prize(uuid), public.wheel_settle(uuid) TO service_role;
