-- SCARY STORIES (owner 2026-12-03): users make their own episodes. A series = one story (2-5 episodes); an episode = one
-- paid run. The charge happens in scary_start BEFORE the run is queued (deduct_credits refuses a short balance), and
-- scary_refund gives the whole price back once if the episode fails. The Fly worker claims queued runs with
-- scary_claim (one at a time, skip-locked), writes the script, renders and finishes the run.
-- Safe on live: new tables, functions, a bucket and one tool_prices row; nothing existing changes.
BEGIN;

CREATE TABLE IF NOT EXISTS public.scary_series (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id uuid NOT NULL REFERENCES auth.users(id) ON DELETE CASCADE,
  scenario text NOT NULL,
  twist text NOT NULL DEFAULT 'surprise',
  idea text,
  episodes integer NOT NULL CHECK (episodes BETWEEN 2 AND 5),
  title text NOT NULL DEFAULT '',
  -- the story so far, saved with every finished episode: characters, places, what happened, the cliffhanger, the
  -- villain's lines. The next episode is written from this (nothing re-watches the video).
  memory jsonb NOT NULL DEFAULT '{}'::jsonb,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now()
);
CREATE INDEX IF NOT EXISTS scary_series_user ON public.scary_series (user_id, created_at DESC);

CREATE TABLE IF NOT EXISTS public.scary_runs (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id uuid NOT NULL REFERENCES auth.users(id) ON DELETE CASCADE,
  series_id uuid NOT NULL REFERENCES public.scary_series(id) ON DELETE CASCADE,
  episode integer NOT NULL CHECK (episode BETWEEN 1 AND 5),
  status text NOT NULL DEFAULT 'queued' CHECK (status IN ('queued', 'writing', 'rendering', 'done', 'failed')),
  progress integer NOT NULL DEFAULT 0,
  credits_charged integer NOT NULL DEFAULT 0,
  credits_refunded integer NOT NULL DEFAULT 0,
  refunded_at timestamptz,
  script jsonb,
  fingerprint text,
  cost jsonb NOT NULL DEFAULT '{}'::jsonb,
  cost_usd numeric NOT NULL DEFAULT 0,
  video_path text,
  duration_sec numeric,
  error text,
  worker text,
  claimed_at timestamptz,
  finished_at timestamptz,
  env text NOT NULL DEFAULT 'prod',
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now(),
  UNIQUE (series_id, episode)
);
CREATE INDEX IF NOT EXISTS scary_runs_queue ON public.scary_runs (status, created_at);
CREATE INDEX IF NOT EXISTS scary_runs_user ON public.scary_runs (user_id, created_at DESC);

-- what the writer wanted but the action library lacks (owner: "log what it wanted, so I can see what to build next")
CREATE TABLE IF NOT EXISTS public.scary_action_wishes (
  id bigserial PRIMARY KEY,
  run_id uuid REFERENCES public.scary_runs(id) ON DELETE SET NULL,
  scenario text,
  wanted text NOT NULL,
  used text NOT NULL,
  why text,
  created_at timestamptz NOT NULL DEFAULT now()
);
CREATE OR REPLACE VIEW public.scary_action_wishes_top AS
  SELECT lower(wanted) AS wanted, used, count(*) AS times, max(created_at) AS last_seen
    FROM public.scary_action_wishes GROUP BY 1, 2 ORDER BY times DESC, last_seen DESC;

ALTER TABLE public.scary_series ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.scary_runs ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.scary_action_wishes ENABLE ROW LEVEL SECURITY;
DROP POLICY IF EXISTS scary_series_own ON public.scary_series;
CREATE POLICY scary_series_own ON public.scary_series FOR SELECT TO authenticated USING (user_id = auth.uid());
DROP POLICY IF EXISTS scary_runs_own ON public.scary_runs;
CREATE POLICY scary_runs_own ON public.scary_runs FOR SELECT TO authenticated USING (user_id = auth.uid());
-- wishes: service role only (no policy)

-- the start: charge FIRST (deduct_credits raises INSUFFICIENT_CREDITS), then queue the run
CREATE OR REPLACE FUNCTION public.scary_start(p_user uuid, p_series uuid, p_episode integer, p_credits integer, p_env text DEFAULT 'prod')
RETURNS public.scary_runs
LANGUAGE plpgsql SECURITY DEFINER SET search_path = public
AS $$
DECLARE v_run public.scary_runs; v_series public.scary_series;
BEGIN
  IF p_credits IS NULL OR p_credits <= 0 THEN RAISE EXCEPTION 'INVALID_CREDIT_AMOUNT'; END IF;
  SELECT * INTO v_series FROM public.scary_series WHERE id = p_series AND user_id = p_user;
  IF NOT FOUND THEN RAISE EXCEPTION 'SERIES_NOT_FOUND'; END IF;
  IF p_episode < 1 OR p_episode > v_series.episodes THEN RAISE EXCEPTION 'EPISODE_OUT_OF_RANGE'; END IF;
  IF p_episode > 1 AND NOT EXISTS (SELECT 1 FROM public.scary_runs WHERE series_id = p_series AND episode = p_episode - 1 AND status = 'done') THEN
    RAISE EXCEPTION 'PREVIOUS_EPISODE_NOT_DONE';
  END IF;
  -- a failed (refunded) attempt of this episode may be made again: the old row goes
  DELETE FROM public.scary_runs WHERE series_id = p_series AND episode = p_episode AND status = 'failed';
  PERFORM public.deduct_credits(p_user, p_credits);
  INSERT INTO public.scary_runs (user_id, series_id, episode, credits_charged, env)
  VALUES (p_user, p_series, p_episode, p_credits, COALESCE(p_env, 'prod'))
  RETURNING * INTO v_run;
  RETURN v_run;
END;
$$;

-- the worker takes the oldest queued run (one claim per call, never the same run twice)
CREATE OR REPLACE FUNCTION public.scary_claim(p_worker text)
RETURNS public.scary_runs
LANGUAGE plpgsql SECURITY DEFINER SET search_path = public
AS $$
DECLARE v_run public.scary_runs;
BEGIN
  SELECT * INTO v_run FROM public.scary_runs WHERE status = 'queued' ORDER BY created_at LIMIT 1 FOR UPDATE SKIP LOCKED;
  IF NOT FOUND THEN RETURN NULL; END IF;
  UPDATE public.scary_runs SET status = 'writing', worker = p_worker, claimed_at = now(), updated_at = now()
   WHERE id = v_run.id RETURNING * INTO v_run;
  RETURN v_run;
END;
$$;

-- a failed episode: the whole price back, once
CREATE OR REPLACE FUNCTION public.scary_refund(p_run uuid)
RETURNS integer
LANGUAGE plpgsql SECURITY DEFINER SET search_path = public
AS $$
DECLARE v_user uuid; v_credits integer;
BEGIN
  UPDATE public.scary_runs SET refunded_at = now(), credits_refunded = credits_charged, updated_at = now()
   WHERE id = p_run AND refunded_at IS NULL AND credits_charged > 0
   RETURNING user_id, credits_charged INTO v_user, v_credits;
  IF NOT FOUND THEN RETURN 0; END IF;
  PERFORM public.deduct_credits(v_user, -v_credits);
  RETURN v_credits;
END;
$$;

-- a run stuck in writing/rendering for 30 minutes (the machine died): failed and refunded
CREATE OR REPLACE FUNCTION public.scary_sweep()
RETURNS integer
LANGUAGE plpgsql SECURITY DEFINER SET search_path = public
AS $$
DECLARE r record; n integer := 0;
BEGIN
  FOR r IN SELECT id FROM public.scary_runs WHERE status IN ('writing', 'rendering') AND claimed_at < now() - interval '30 minutes' LOOP
    UPDATE public.scary_runs SET status = 'failed', error = 'TIMED_OUT', updated_at = now() WHERE id = r.id;
    PERFORM public.scary_refund(r.id);
    n := n + 1;
  END LOOP;
  RETURN n;
END;
$$;

REVOKE ALL ON FUNCTION public.scary_start(uuid, uuid, integer, integer, text) FROM PUBLIC, anon, authenticated;
REVOKE ALL ON FUNCTION public.scary_claim(text) FROM PUBLIC, anon, authenticated;
REVOKE ALL ON FUNCTION public.scary_refund(uuid) FROM PUBLIC, anon, authenticated;
REVOKE ALL ON FUNCTION public.scary_sweep() FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.scary_start(uuid, uuid, integer, integer, text) TO service_role;
GRANT EXECUTE ON FUNCTION public.scary_claim(text) TO service_role;
GRANT EXECUTE ON FUNCTION public.scary_refund(uuid) TO service_role;
GRANT EXECUTE ON FUNCTION public.scary_sweep() TO service_role;

-- the finished episodes: private, signed links only
INSERT INTO storage.buckets (id, name, public, file_size_limit)
VALUES ('scary-stories', 'scary-stories', false, 104857600)
ON CONFLICT (id) DO UPDATE SET file_size_limit = EXCLUDED.file_size_limit, public = false;

-- the price: scaryPricing.js (our measured cost x3 under $0.50, at $0.02 a credit). Keep the two equal.
INSERT INTO public.tool_prices (tool_key, credits_per_second, flat_credits, allowed_durations, notes) VALUES
  ('scary-stories:episode', NULL, 11, NULL, 'Scary Stories, one episode: our cost ~$0.067 x3 (owner rule 2026-12-03)')
ON CONFLICT (tool_key) DO UPDATE SET flat_credits = EXCLUDED.flat_credits, notes = EXCLUDED.notes, active = true;

DO $cron$
BEGIN
  IF EXISTS (SELECT 1 FROM pg_extension WHERE extname = 'pg_cron') THEN
    PERFORM cron.unschedule(jobid) FROM cron.job WHERE jobname = 'scary-stories-sweep';
    PERFORM cron.schedule('scary-stories-sweep', '*/10 * * * *', 'SELECT public.scary_sweep()');
  END IF;
END
$cron$;

COMMIT;
