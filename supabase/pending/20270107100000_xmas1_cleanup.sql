-- NOT BEFORE 26 December 2026 (owner, 2026-12-21: the xmas deal runs to the 24th).
-- Removes what is left of the dated campaigns once xmas1 is over:
--   1. any xmas1-* timer still registered;
--   2. the five pick tables (town_update1, scary1, nw1, spin1, xmas1) and the SQL functions that read them
--      (fill_* and *_group5_check of those campaigns). The campaign rows, queue and send history stay.
--   3. the xmas1 exceptions: the "no open" rule applies to every campaign again, and the 8-second claim gap
--      is the same for every campaign again. Every other line of the two functions is unchanged.
-- Before running: the owner checks no campaign is 'approved' or 'sending':
--   select id, status from email_campaigns where status in ('approved','sending');
-- Undo: re-run supabase/migrations/20270104100000_xmas1.sql sections 1-2 (gate + pace) for the exceptions;
-- the pick tables only held the lists of who got which campaign and are not needed again.

do $$
declare j record;
begin
  for j in select jobid, jobname from cron.job where jobname like 'xmas1-%' loop
    perform cron.unschedule(j.jobid);
    raise notice 'removed cron job %', j.jobname;
  end loop;
end $$;

drop function if exists public.fill_town_update1(text, int);
drop function if exists public.fill_scary1(text, int);
drop function if exists public.fill_nw1(text, int);
drop function if exists public.fill_spin1(text, int);
drop function if exists public.fill_xmas1(text, int);
drop function if exists public.town_update1_group5_check();
drop function if exists public.scary1_group5_check();
drop function if exists public.nw1_group5_check();
drop function if exists public.spin1_group5_check();
drop function if exists public.xmas1_group5_check();
drop table if exists public.town_update1_pick;
drop table if exists public.scary1_pick;
drop table if exists public.nw1_pick;
drop table if exists public.spin1_pick;
drop table if exists public.xmas1_pick;

CREATE OR REPLACE FUNCTION public.claim_email_send(p_email text, p_kind text, p_category text)
 RETURNS jsonb
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'public'
AS $function$
declare
  v_email text := lower(btrim(coalesce(p_email, '')));
  v_signed_up timestamptz;
  v_last_day int;
  v_id bigint;
begin
  if v_email !~ '^[^[:space:]@]+@[^[:space:]@]+\.[^[:space:]@]+$' then
    return jsonb_build_object('ok', false, 'reason', 'bad_address');
  end if;
  if coalesce(btrim(p_kind), '') = '' or p_category is null or p_category not in ('marketing', 'account', 'test') then
    return jsonb_build_object('ok', false, 'reason', 'bad_request');
  end if;

  -- One claim at a time per address: two callers can't both count "0 so far".
  perform pg_advisory_xact_lock(hashtextextended(v_email, 0));

  if exists (select 1 from email_suppressions where email = v_email) then
    return jsonb_build_object('ok', false, 'reason', 'suppressed');
  end if;

  if p_category = 'marketing' then
    -- The newest ON profile with this address decides (there is normally one).
    select max(created_at) into v_signed_up
      from profiles where lower(btrim(email)) = v_email and email_updates is true;
    if v_signed_up is null then
      return jsonb_build_object('ok', false, 'reason', 'no_consent');
    end if;
    if v_signed_up > now() - interval '24 hours' then
      return jsonb_build_object('ok', false, 'reason', 'signed_up_today');
    end if;
    -- Owner, 2026-10-29: 2 marketing emails and not one opened → no marketing for now.
    -- (Off 2026-11-19 to 2026-11-21; back ON by the owner on 2026-11-21; no campaign exceptions since 2026-12-26.)
    if (select count(*) from email_sends where email = v_email and category = 'marketing') >= 2
       and not exists (select 1 from email_events where email = v_email and type = 'email.opened') then
      return jsonb_build_object('ok', false, 'reason', 'unengaged');
    end if;
  end if;

  if exists (select 1 from email_sends where email = v_email and kind = p_kind) then
    return jsonb_build_object('ok', false, 'reason', 'already_sent');
  end if;

  -- Each category has its own count. The ceilings are constants on purpose: a caller cannot raise them.
  select count(*) into v_last_day
    from email_sends
   where email = v_email
     and category = p_category
     and sent_at > now() - interval '24 hours';
  if v_last_day >= (case p_category when 'marketing' then 1 when 'account' then 10 else 20 end) then
    return jsonb_build_object('ok', false, 'reason', 'daily_limit');
  end if;

  insert into email_sends (email, kind, category) values (v_email, p_kind, p_category) returning id into v_id;
  return jsonb_build_object('ok', true, 'id', v_id);
end;
$function$;

CREATE OR REPLACE FUNCTION public.claim_campaign_email(p_campaign text)
 RETURNS SETOF email_campaign_queue
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'public'
AS $function$
begin
  perform pg_advisory_xact_lock(hashtextextended('campaign:' || p_campaign, 0));
  if not exists (select 1 from email_campaigns where id = p_campaign and status in ('approved', 'sending') and starts_at <= now() and ends_at > now()) then
    return;
  end if;
  -- At most one per 8 seconds per campaign, however often this is called.
  if exists (select 1 from email_campaign_queue where campaign = p_campaign
               and claimed_at > now() - interval '8 seconds') then
    return;
  end if;
  return query
    update email_campaign_queue q set status = 'sending', claimed_at = now()
     where q.id = (select id from email_campaign_queue
                    where campaign = p_campaign and status = 'queued' and send_after <= now()
                    order by send_after, id limit 1 for update skip locked)
    returning q.*;
end;
$function$;
