-- LAUNCH (owner 2026-12-10): a spin can expire. wheel_spins.expires_at (NULL = never: the onboarding and level spins);
-- the email launch spins (source 'email-launch-dec') get now() + 7 days. An expired spin that was never spun can't be
-- spun any more (SPIN_EXPIRED); a spin already spun keeps its prize whatever the date. wheel-api hides expired spins.
-- The grant itself is scripts/rewards/grantLaunchSpins.sql (run once, after a backup; one spin per user even if run twice).

BEGIN;
SET LOCAL lock_timeout = '10s';

ALTER TABLE public.wheel_spins ADD COLUMN IF NOT EXISTS expires_at timestamptz;

CREATE OR REPLACE FUNCTION public.wheel_spin(p_user uuid, p_spin uuid, p_prize text, p_template text, p_length integer, p_roll integer)
RETURNS jsonb
LANGUAGE plpgsql SECURITY DEFINER SET search_path = public
AS $$
DECLARE s public.wheel_spins; pr public.wheel_prizes; fresh boolean := false;
BEGIN
  SELECT * INTO s FROM public.wheel_spins WHERE id = p_spin AND user_id = p_user FOR UPDATE;
  IF NOT FOUND THEN RAISE EXCEPTION 'NO_SPIN'; END IF;
  IF s.prize IS NULL THEN
    IF s.expires_at IS NOT NULL AND s.expires_at <= now() THEN RAISE EXCEPTION 'SPIN_EXPIRED'; END IF;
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
REVOKE ALL ON FUNCTION public.wheel_spin(uuid, uuid, text, text, integer, integer) FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.wheel_spin(uuid, uuid, text, text, integer, integer) TO service_role;

COMMIT;
