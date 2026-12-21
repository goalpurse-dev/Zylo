-- Undo of 20270106120000_onboarding_record_partial_answers.sql: the survey save as it was (8 arguments,
-- a skip keeps nothing), no first-video save. Deploy the previous site first (it does not send p_hope_status).
-- The three new columns are left in place (dropping them would lose what was recorded); drop by hand if wanted:
--   alter table public.user_onboarding drop column hope_status, drop column first_video_choice, drop column first_video_choice_at;
DROP FUNCTION IF EXISTS public.save_first_video_choice(text);
DROP FUNCTION IF EXISTS public.save_onboarding_survey(text[], text, text, text, boolean, text, boolean, text, text);
CREATE OR REPLACE FUNCTION public.save_onboarding_survey(p_goals text[], p_experience text, p_heard_from text, p_heard_creator text, p_email_consent boolean, p_consent_text text DEFAULT NULL, p_skipped boolean DEFAULT false, p_hope text DEFAULT NULL)
RETURNS void LANGUAGE plpgsql SECURITY DEFINER SET search_path = public AS $$
DECLARE v_user uuid := auth.uid();
BEGIN
  IF v_user IS NULL THEN RAISE EXCEPTION 'AUTH_REQUIRED' USING ERRCODE = '42501'; END IF;
  INSERT INTO public.user_onboarding (user_id) VALUES (v_user) ON CONFLICT (user_id) DO NOTHING;
  UPDATE public.user_onboarding SET
    goals = CASE WHEN p_skipped THEN goals ELSE p_goals[1:8] END,
    experience = CASE WHEN p_skipped THEN experience ELSE left(p_experience, 40) END,
    heard_from = CASE WHEN p_skipped THEN heard_from ELSE left(p_heard_from, 40) END,
    heard_creator = CASE WHEN p_skipped THEN heard_creator ELSE left(p_heard_creator, 120) END,
    hope = CASE WHEN p_skipped THEN hope ELSE NULLIF(left(btrim(p_hope), 300), '') END,
    survey_done_at = CASE WHEN p_skipped THEN survey_done_at ELSE COALESCE(survey_done_at, now()) END,
    survey_skipped_at = CASE WHEN p_skipped THEN COALESCE(survey_skipped_at, now()) ELSE survey_skipped_at END
  WHERE user_id = v_user;
  UPDATE public.profiles SET onboarding_completed = true WHERE id = v_user;
  IF NOT p_skipped THEN PERFORM public.set_email_consent(COALESCE(p_email_consent, false), p_consent_text); END IF;
END $$;
REVOKE ALL ON FUNCTION public.save_onboarding_survey(text[], text, text, text, boolean, text, boolean, text) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.save_onboarding_survey(text[], text, text, text, boolean, text, boolean, text) TO authenticated, service_role;

