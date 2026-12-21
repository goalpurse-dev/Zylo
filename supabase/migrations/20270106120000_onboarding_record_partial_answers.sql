-- Owner, 2026-12-21: record three things the onboarding asked but did not keep on the account.
--   1. Answers given before pressing Skip: until now a skip kept nothing of them (only the funnel event log had
--      them). A skip now keeps every answer already given; it never overwrites a saved answer with an empty one.
--      The email "yes" still needs the survey's last screen and its button (a skip never sets consent).
--   2. The "What do you hope..." question: written, left empty, or skipped (user_onboarding.hope_status).
--   3. The first-video choice after onboarding: In This Town or Scary Story (first_video_choice + _at; the
--      first pick is kept).
-- Safe with the live site: its survey call (8 named arguments) still works through the new argument's default,
-- and the live page already sends its answers on a skip, so partial answers are kept from the moment this runs.
-- Run this BEFORE deploying the site that sends p_hope_status (an unknown argument would fail the save).
-- Rollback: supabase/rollbacks/20270106120000_onboarding_record_partial_answers_rollback.sql
ALTER TABLE public.user_onboarding ADD COLUMN IF NOT EXISTS hope_status text CHECK (hope_status IN ('written', 'empty', 'skipped'));
ALTER TABLE public.user_onboarding ADD COLUMN IF NOT EXISTS first_video_choice text CHECK (first_video_choice IN ('town', 'scary'));
ALTER TABLE public.user_onboarding ADD COLUMN IF NOT EXISTS first_video_choice_at timestamptz;

-- One function, not two: an overload would make the live page's call ambiguous.
DROP FUNCTION IF EXISTS public.save_onboarding_survey(text[], text, text, text, boolean, text, boolean, text);
CREATE OR REPLACE FUNCTION public.save_onboarding_survey(p_goals text[], p_experience text, p_heard_from text, p_heard_creator text, p_email_consent boolean, p_consent_text text DEFAULT NULL, p_skipped boolean DEFAULT false, p_hope text DEFAULT NULL, p_hope_status text DEFAULT NULL)
RETURNS void LANGUAGE plpgsql SECURITY DEFINER SET search_path = public AS $$
DECLARE v_user uuid := auth.uid();
BEGIN
  IF v_user IS NULL THEN RAISE EXCEPTION 'AUTH_REQUIRED' USING ERRCODE = '42501'; END IF;
  INSERT INTO public.user_onboarding (user_id) VALUES (v_user) ON CONFLICT (user_id) DO NOTHING;
  UPDATE public.user_onboarding SET
    -- finished: what was answered; skipped: what was answered before the skip, never blanking a saved answer
    goals = CASE WHEN p_skipped THEN COALESCE(NULLIF(p_goals[1:8], '{}'::text[]), goals) ELSE p_goals[1:8] END,
    experience = CASE WHEN p_skipped THEN COALESCE(NULLIF(left(p_experience, 40), ''), experience) ELSE left(p_experience, 40) END,
    heard_from = CASE WHEN p_skipped THEN COALESCE(NULLIF(left(p_heard_from, 40), ''), heard_from) ELSE left(p_heard_from, 40) END,
    heard_creator = CASE WHEN p_skipped THEN COALESCE(NULLIF(left(p_heard_creator, 120), ''), heard_creator) ELSE left(p_heard_creator, 120) END,
    hope = CASE WHEN p_skipped THEN COALESCE(NULLIF(left(btrim(p_hope), 300), ''), hope) ELSE NULLIF(left(btrim(p_hope), 300), '') END,
    hope_status = CASE WHEN p_hope_status IN ('written', 'empty', 'skipped') THEN p_hope_status ELSE hope_status END,
    survey_done_at = CASE WHEN p_skipped THEN survey_done_at ELSE COALESCE(survey_done_at, now()) END,
    survey_skipped_at = CASE WHEN p_skipped THEN COALESCE(survey_skipped_at, now()) ELSE survey_skipped_at END
  WHERE user_id = v_user;
  UPDATE public.profiles SET onboarding_completed = true WHERE id = v_user;
  IF NOT p_skipped THEN PERFORM public.set_email_consent(COALESCE(p_email_consent, false), p_consent_text); END IF;
END $$;
REVOKE ALL ON FUNCTION public.save_onboarding_survey(text[], text, text, text, boolean, text, boolean, text, text) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.save_onboarding_survey(text[], text, text, text, boolean, text, boolean, text, text) TO authenticated, service_role;

-- "What video would you like to make first?": the signed-in user's own pick, the first one kept.
CREATE OR REPLACE FUNCTION public.save_first_video_choice(p_choice text)
RETURNS void LANGUAGE plpgsql SECURITY DEFINER SET search_path = public AS $$
DECLARE v_user uuid := auth.uid();
BEGIN
  IF v_user IS NULL THEN RAISE EXCEPTION 'AUTH_REQUIRED' USING ERRCODE = '42501'; END IF;
  IF p_choice IS NULL OR p_choice NOT IN ('town', 'scary') THEN RETURN; END IF;
  INSERT INTO public.user_onboarding (user_id) VALUES (v_user) ON CONFLICT (user_id) DO NOTHING;
  UPDATE public.user_onboarding
     SET first_video_choice = p_choice, first_video_choice_at = now()
   WHERE user_id = v_user AND first_video_choice IS NULL;
END $$;
REVOKE ALL ON FUNCTION public.save_first_video_choice(text) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.save_first_video_choice(text) TO authenticated, service_role;
