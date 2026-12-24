-- Takes the creator hub (20270112100000) out again: today's flow for everyone. Run "select public.hub_switch(false);" first:
-- that alone brings today's flow back. This file also removes the tables, the timer and the functions. Videos already made
-- stay in each template's own list. Not removed: event rows, prizes given, files in the creator-hub bucket.
do $$ begin
  if exists (select 1 from public.hub_videos where finish in ('starting', 'making') or (wanted_at is not null and finish = 'none' and public.hub_can_finish(hub_videos))) then
    raise exception 'A paid video is still being made. Wait until it is finished, then run this again.';
  end if;
end $$;
select cron.unschedule('creator-hub') where exists (select 1 from cron.job where jobname = 'creator-hub');
drop function if exists private.trigger_hub();
drop trigger if exists hub_no_welcome_spin on public.wheel_spins;
drop function if exists public.hub_no_welcome_spin(), public.hub_status(), public.hub_switch(boolean), public.hub_set_daily_usd(numeric), public.hub_tester(text, boolean), public.hub_reset(text),
  public.hub_start_preview(uuid, text, jsonb, jsonb, text, numeric), public.hub_save(uuid, text, jsonb, jsonb, text), public.hub_claim(text, text),
  public.hub_preview_done(uuid, int, boolean, text, jsonb, numeric, text), public.hub_sweep(), public.hub_gift_reddit(uuid, numeric), public.hub_want(uuid, text, text),
  public.hub_has_work(), public.hub_due(uuid), public.hub_finish(uuid, text), public.hub_town_take(uuid), public.hub_town_started(uuid, uuid, int), public.hub_follow(), public.hub_can_finish(public.hub_videos),
  public.hub_price(text), public.hub_event(uuid, text, text, jsonb), public.hub_spent_today(), public.hub_day(), public.hub_for(uuid), public.hub_report(timestamptz);
drop table if exists public.hub_preview_costs, public.hub_videos, public.hub_settings;
-- the event function as it was (20270108100000)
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
notify pgrst, 'reload schema';
