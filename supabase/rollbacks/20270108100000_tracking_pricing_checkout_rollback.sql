-- Undo of 20270108100000_tracking_pricing_checkout.sql. Deploy the previous site and functions first (the new site
-- calls track_funnel_event with p_anon_id, checkout_exit_state and save_checkout_exit).
-- The signed-in rows recorded meanwhile stay (pricing_*, checkout_*, credits_ran_out, plan_cancelled); the anonymous
-- rows are deleted, because user_id becomes required again.
SELECT cron.alter_job(jobid, command := 'select private.trigger_storage_cleanup();') FROM cron.job WHERE jobname = 'storage-cleanup';
DROP FUNCTION IF EXISTS private.prune_old_tracking();
DROP FUNCTION IF EXISTS public.save_checkout_exit(text, text, text, text);
DROP FUNCTION IF EXISTS public.checkout_exit_state();
DROP FUNCTION IF EXISTS public.track_funnel_event(text, jsonb, uuid);
DROP INDEX IF EXISTS public.funnel_events_credits_once;
DROP INDEX IF EXISTS public.funnel_events_ref_once;
DROP INDEX IF EXISTS public.funnel_events_anon_time;
DROP INDEX IF EXISTS public.funnel_events_anon;
DELETE FROM public.funnel_events WHERE user_id IS NULL;
ALTER TABLE public.funnel_events DROP CONSTRAINT IF EXISTS funnel_events_someone;
ALTER TABLE public.funnel_events DROP COLUMN IF EXISTS anon_id;
ALTER TABLE public.funnel_events ALTER COLUMN user_id SET NOT NULL;

-- The browser can report only these. preview_generated, upgraded and full_video_completed_after_upgrade come from the server.
CREATE OR REPLACE FUNCTION public.track_funnel_event(p_event text, p_props jsonb DEFAULT '{}'::jsonb)
RETURNS void LANGUAGE plpgsql SECURITY DEFINER SET search_path = public AS $$
DECLARE v_user uuid := auth.uid();
BEGIN
  IF v_user IS NULL THEN RETURN; END IF;
  IF p_event NOT IN ('signed_up', 'survey_started', 'survey_answer', 'survey_completed', 'survey_skipped', 'plan_screen_shown', 'plan_screen_finished', 'tutorial_started', 'tutorial_step_completed', 'preview_watched_to_end', 'tutorial_skipped', 'upgrade_screen_shown', 'upgrade_click', 'compare_plan_click', 'checkout_opened', 'welcome_email_clicked', 'spam_note_shown', 'spam_note_found') THEN
    RAISE EXCEPTION 'UNKNOWN_EVENT' USING ERRCODE = '22023';
  END IF;
  -- signed_up counts only for an account made in the last day: an old account can't enter the new funnel
  IF p_event = 'signed_up' AND NOT EXISTS (SELECT 1 FROM public.profiles WHERE id = v_user AND created_at > now() - interval '1 day') THEN RETURN; END IF;
  INSERT INTO public.funnel_events (user_id, event, props) VALUES (v_user, p_event, COALESCE(p_props, '{}'::jsonb)) ON CONFLICT DO NOTHING;
END $$;
REVOKE ALL ON FUNCTION public.track_funnel_event(text, jsonb) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.track_funnel_event(text, jsonb) TO authenticated, service_role;
NOTIFY pgrst, 'reload schema';
