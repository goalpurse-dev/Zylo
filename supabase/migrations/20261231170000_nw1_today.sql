-- nw1 moved (owner, 2026-12-07 16:59): Mon 7 Dec 17:15–21:00 Finnish (15:15–19:00 UTC), same email. Everyone with
-- updates ON, warmest first: 1 real openers since 4 Nov, 2 came back, 3 never had marketing, 4 everyone else, 5 LAST the
-- people with 3+ marketing emails and no open (most recently active first), only after groups 1–4 are out AND groups
-- 1–4 have at least 5% real Gmail opens AND no complaint (else skipped). Skipped as before: OFF, blocked, emailed in
-- 24 h, nobody twice. The site part is on main (bd187e2f1) since 16:5x.

-- 1. The gate: for kind 'campaign:nw1' only the "no open" check is skipped (group 5, behind the brake). Every other
--    check stays for every email.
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
  v_group5_ok boolean := (p_kind = 'campaign:nw1');  -- owner, 2026-12-07 17:00: nw1 group 5 = the 3+ no-open people, behind the brake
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
    -- (Off 2026-11-19 to 2026-11-21; back ON by the owner on 2026-11-21; nw1's group 5 is the owner's exception, 2026-12-07.)
    if not v_group5_ok
       and (select count(*) from email_sends where email = v_email and category = 'marketing') >= 2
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

-- 2. The pace: nw1 may claim one per second (the 2 s tick of 7 Dec); the spread (send_after) sets the real pace.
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
  -- At most one per 8 seconds per campaign (nw1: a 1 s gap with the 2 s tick of 7 Dec), however often this is called.
  if exists (select 1 from email_campaign_queue where campaign = p_campaign
               and claimed_at > now() - (case when p_campaign = 'nw1' then interval '500 milliseconds' else interval '8 seconds' end)) then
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

-- 3. The pick.
create or replace function public.nw1_candidates(p_campaign text, p_starts timestamptz, p_ends timestamptz)
returns table (profile_id uuid, email text, grp int, last_seen timestamptz)
language sql
stable
security definer
set search_path to 'public'
as $function$
  with on_people as (
    select distinct on (lower(btrim(p.email))) p.id, lower(btrim(p.email)) email, p.created_at from profiles p
     where p.email_updates is true and p.email like '%@%'
       and lower(btrim(p.email)) ~ '^[^[:space:]@]+@[^[:space:]@]+\.[^[:space:]@]+$'
       and lower(btrim(p.email)) !~ '(\.test|\.invalid)$'
       and lower(btrim(p.email)) not in ('upwardlift6@gmail.com', 'zzyloai@gmail.com', 'rakettileague@gmail.com')
       and p.created_at <= p_starts - interval '24 hours'
       and not exists (select 1 from email_suppressions s where s.email = lower(btrim(p.email)))
       and not exists (select 1 from email_sends e where e.email = lower(btrim(p.email)) and e.sent_at > p_ends - interval '24 hours')
       and not exists (select 1 from email_sends e where e.email = lower(btrim(p.email)) and e.kind = 'campaign:' || p_campaign)
     order by lower(btrim(p.email)), p.created_at desc
  ), delivered as (
    select resend_id, min(created_at) t, min(lower(btrim(email))) email
      from email_events where type = 'email.delivered' and created_at >= timestamptz '2026-11-04 00:00+02' group by resend_id
  ), real_open_rows as (
    select d.email, d.resend_id, o.t
      from delivered d
      join (select resend_id, min(created_at) t from email_events where type = 'email.opened' group by resend_id) o
        on o.resend_id = d.resend_id and o.t > d.t + interval '30 seconds'
  ), real_open as (
    select email, max(t) t from real_open_rows group by email
  ), sent_q as (
    select profile_id, min(sent_at) sent_at from email_campaign_queue
     where status = 'sent' and sent_at >= timestamptz '2026-11-04 00:00+02' group by profile_id
  ), came_back as (
    select s.profile_id, max(x.t) t from sent_q s
      join lateral (
        select u.last_sign_in_at t from auth.users u where u.id = s.profile_id
        union all select greatest(a.created_at, a.updated_at, a.refreshed_at) from auth.sessions a where a.user_id = s.profile_id
        union all select f.created_at from funnel_events f where f.user_id = s.profile_id
        union all select c.created_at from creations c where c.user_id = s.profile_id
        union all select l.created_at from long_form_projects l where l.user_id = s.profile_id
        union all select g.created_at from generation_credit_ledger g where g.user_id = s.profile_id
        union all select g.created_at from fruit_credit_ledger g where g.user_id = s.profile_id
        union all select g.created_at from blocky_credit_ledger g where g.user_id = s.profile_id
        union all select b.created_at from blocky_stories b where b.user_id = s.profile_id
        union all select b.created_at from blocky_ai_calls b where b.user_id = s.profile_id
        union all select b.created_at from blocky_worlds_events b where b.user_id = s.profile_id
        union all select b.created_at from blocky_worlds_drafts b where b.user_id = s.profile_id
        union all select b.created_at from blocky_worlds_runs b where b.user_id = s.profile_id
        union all select k.created_at from zyvo_kit_downloads k where k.user_id = s.profile_id
        union all select r.created_at from scary_runs r where r.user_id = s.profile_id
        union all select n.created_at from nw_jobs n where n.user_id = s.profile_id
      ) x on x.t > s.sent_at
     group by s.profile_id
  ), g as (
    select o.id, o.email, o.created_at, cb.t cb_t, ro.t ro_t,
           (select count(*) from email_sends e where e.email = o.email and e.category = 'marketing') mk,
           exists (select 1 from email_events v where lower(v.email) = o.email and v.type = 'email.opened') any_open,
           (select greatest(u.last_sign_in_at, o.created_at) from auth.users u where u.id = o.id) active_t
      from on_people o
      left join came_back cb on cb.profile_id = o.id
      left join real_open ro on ro.email = o.email
  ), sorted as (
    select *, (mk >= 3 and not any_open) unengaged from g
  )
  select id, email,
         case when unengaged then 5 when ro_t is not null then 1 when cb_t is not null then 2 when mk = 0 then 3 else 4 end,
         case when unengaged then coalesce(active_t, created_at) when ro_t is not null then ro_t when cb_t is not null then cb_t when mk = 0 then created_at else coalesce(active_t, created_at) end
    from sorted
   ;
$function$;
revoke all on function public.nw1_candidates(text, timestamptz, timestamptz) from public, anon, authenticated;

-- Who is in which group (for the group 5 check and the reports).
create table if not exists public.nw1_pick (profile_id uuid primary key, grp int not null, rn int not null);
alter table public.nw1_pick enable row level security;
revoke all on table public.nw1_pick from public, anon, authenticated;

-- 4. (Re)pick while nothing has gone out. All groups are spread over the window in order (warmest first).
create or replace function public.fill_nw1(p_campaign text, p_count int)
returns int
language plpgsql
security definer
set search_path to 'public'
as $function$
declare
  c email_campaigns%rowtype;
  v_n int;
begin
  select * into c from email_campaigns where id = p_campaign;
  if c.id is null or c.status not in ('waiting', 'approved') then
    return 0;
  end if;
  if exists (select 1 from email_campaign_queue where campaign = p_campaign and status <> 'queued') then
    return 0;  -- something already went out: never re-pick
  end if;
  delete from email_campaign_queue where campaign = p_campaign and status = 'queued';
  delete from nw1_pick;
  with pick as (
    select * from public.nw1_candidates(p_campaign, c.starts_at, c.ends_at) t
     order by t.grp, t.last_seen desc nulls last, t.email
     limit p_count
  ), ordered as (
    select *, row_number() over (order by grp, last_seen desc nulls last, email) rn, count(*) over () total, count(*) filter (where grp <= 4) over () total4 from pick
  ), kept as (
    insert into nw1_pick (profile_id, grp, rn) select profile_id, grp, rn from ordered returning 1
  ), ins as (
    insert into email_campaign_queue (campaign, profile_id, email, send_after, status)
    select p_campaign, profile_id, email,
           case when grp = 5 then c.ends_at + interval '1 day'
                else c.starts_at + ((c.ends_at - interval '15 minutes') - c.starts_at) * ((rn - 1)::numeric / greatest(total4, 1)) end,
           'queued'
      from ordered
    on conflict (campaign, profile_id) do nothing
    returning 1
  )
  select count(*) into v_n from ins;
  update email_campaigns set planned = (select count(*) from email_campaign_queue where campaign = p_campaign) where id = p_campaign;
  return v_n;
end;
$function$;
revoke all on function public.fill_nw1(text, int) from public, anon, authenticated;

-- 5. The group 5 check: once every group 1–4 email is out (none queued or sending), real Gmail opens of groups 1–4
--    (first open more than 30 s after delivery) over the Gmail emails of groups 1–4 sent. At least 5%: group 5 is spread
--    from now to the end of the window. Under 5%: group 5 is skipped. Decided once (system_logs row).
create or replace function public.nw1_group5_check()
returns text
language plpgsql
security definer
set search_path to 'public'
as $function$
declare
  c email_campaigns%rowtype;
  v_sent int; v_open int; v_rate numeric; v_n5 int;
begin
  select * into c from email_campaigns where id = 'nw1';
  if c.id is null or c.status not in ('approved', 'sending') then return 'not running'; end if;
  if exists (select 1 from system_logs where source = 'nw1' and event = 'group5_decided') then return 'decided'; end if;
  if exists (select 1 from email_campaign_queue q join nw1_pick p on p.profile_id = q.profile_id
              where q.campaign = 'nw1' and p.grp <= 4 and q.status in ('queued', 'sending')) then
    return 'groups 1-4 still sending';
  end if;
  select count(*), count(*) filter (where exists (
           select 1 from email_events d join email_events o on o.resend_id = d.resend_id and o.type = 'email.opened'
            where d.resend_id = q.resend_id and d.type = 'email.delivered' and o.created_at > d.created_at + interval '30 seconds'))
    into v_sent, v_open
    from email_campaign_queue q join nw1_pick p on p.profile_id = q.profile_id
   where q.campaign = 'nw1' and p.grp <= 4 and q.status = 'sent' and q.email like '%@gmail.com';
  v_rate := case when v_sent > 0 then v_open::numeric / v_sent else 0 end;
  -- (owner 2026-12-07) any complaint before group 5 = no group 5
  if exists (select 1 from email_events e join email_campaign_queue q on q.resend_id = e.resend_id and q.campaign = 'nw1' where e.type = 'email.complained') then v_rate := -1; end if;
  select count(*) into v_n5 from email_campaign_queue q join nw1_pick p on p.profile_id = q.profile_id
   where q.campaign = 'nw1' and p.grp = 5 and q.status = 'queued';
  if v_rate >= 0.05 then
    with g5 as (
      select q.id, row_number() over (order by p.rn) rn, count(*) over () total
        from email_campaign_queue q join nw1_pick p on p.profile_id = q.profile_id
       where q.campaign = 'nw1' and p.grp = 5 and q.status = 'queued'
    )
    update email_campaign_queue q set send_after = now() + ((c.ends_at - interval '15 minutes') - now()) * ((g5.rn - 1)::numeric / greatest(g5.total, 1))
      from g5 where q.id = g5.id;
  else
    update email_campaign_queue q set status = 'skipped', reason = case when v_rate < 0 then 'complaint_before_group5' else 'g14_gmail_opens_under_5pct' end
      from nw1_pick p
     where p.profile_id = q.profile_id and q.campaign = 'nw1' and p.grp = 5 and q.status = 'queued';
  end if;
  insert into system_logs (source, event, details)
  values ('nw1', 'group5_decided', jsonb_build_object('gmail_sent', v_sent, 'gmail_real_opens', v_open, 'rate', round(v_rate, 4),
          'group5', v_n5, 'sent', v_rate >= 0.05, 'at', now()));
  return case when v_rate >= 0.05 then 'group 5 released' else 'group 5 not sent: under 5%' end;
end;
$function$;
revoke all on function public.nw1_group5_check() from public, anon, authenticated;

-- 6. The go check (owner: "by 12:00, otherwise don't send and tell me"), 11:40 Finnish. What the database can see:
--    Scary Stories: the last finished episode is done, none failed in the 12 hours before, none stuck;
--    In This Town: the last finished full video is done and no "no working GPU pod" failure in the 12 hours before;
--    Runware: not paused and at least $3. (Payments on and the RunPod balance are read outside the database by the
--    session's own check at 11:45, which stops the campaign if they fail.) Decided once (system_logs nw1/go_check).
create or replace function public.nw1_go_check()
returns text
language plpgsql
security definer
set search_path to 'public'
as $function$
declare
  v_scary_last text; v_scary_failed int; v_scary_stuck int;
  v_town_last text; v_town_gpu int;
  v_rw_bal numeric; v_rw_paused boolean;
  v_ok boolean;
begin
  if not exists (select 1 from email_campaigns where id = 'nw1' and status = 'waiting') then return 'not waiting'; end if;
  select status into v_scary_last from scary_runs where status in ('done', 'failed') order by updated_at desc limit 1;
  select count(*) into v_scary_failed from scary_runs where status = 'failed' and updated_at > now() - interval '12 hours';
  select count(*) into v_scary_stuck from scary_runs where status in ('queued', 'writing', 'rendering') and created_at < now() - interval '30 minutes';
  select status into v_town_last from blocky_worlds_runs
   where status in ('done', 'failed') and not (coalesce(render, '{}'::jsonb) ? 'preview') and deleted_at is null
   order by coalesce(finished_at, updated_at) desc limit 1;
  select count(*) into v_town_gpu from blocky_worlds_runs
   where status = 'failed' and error_message ilike '%no working GPU pod%' and coalesce(finished_at, updated_at) > now() - interval '12 hours';
  select balance_usd, paused into v_rw_bal, v_rw_paused from provider_balance_guard where provider = 'runware';
  v_ok := v_scary_last = 'done' and v_scary_failed = 0 and v_scary_stuck = 0
          and v_town_last = 'done' and v_town_gpu = 0
          and coalesce(v_rw_paused, true) = false and coalesce(v_rw_bal, 0) >= 3;
  if v_ok then
    update email_campaigns set status = 'approved' where id = 'nw1' and status = 'waiting';
  end if;
  insert into system_logs (source, event, details)
  values ('nw1', 'go_check', jsonb_build_object('ok', v_ok, 'scary_last', v_scary_last, 'scary_failed_12h', v_scary_failed,
          'scary_stuck', v_scary_stuck, 'town_last', v_town_last, 'town_gpu_failed_12h', v_town_gpu,
          'runware_usd', v_rw_bal, 'runware_paused', v_rw_paused, 'at', now()));
  return case when v_ok then 'approved' else 'not approved' end;
end;
$function$;
revoke all on function public.nw1_go_check() from public, anon, authenticated;

update public.email_campaigns set starts_at = timestamptz '2026-12-07 15:15+00', ends_at = timestamptz '2026-12-07 19:00+00', status = 'waiting'
 where id = 'nw1' and status = 'waiting';
select public.fill_nw1('nw1', 20000);

select cron.unschedule(jobid) from cron.job where jobname in ('nw1-only-today', 'nw1-pace-back');
select cron.alter_job(jobid, schedule := '1 seconds') from cron.job where jobname = 'email-campaign-sender';
select cron.schedule('nw1-pace-back', '10 19 7 12 *', $job$
select cron.alter_job(jobid, schedule := '10 seconds') from cron.job where jobname = 'email-campaign-sender';
select cron.unschedule('nw1-pace-back');
$job$);
select cron.schedule('nw1-group5', '*/5 15-18 7 12 *', $job$ select public.nw1_group5_check(); $job$);
select cron.schedule('nw1-group5-off', '15 19 7 12 *', $job$
select cron.unschedule('nw1-group5');
select cron.unschedule('nw1-group5-off');
$job$);
select cron.schedule('nw1-only-today', '5 19 7 12 *', $job$
update public.email_campaign_queue set status = 'skipped', reason = 'window_closed'
 where campaign = 'nw1' and status = 'queued';
update public.email_campaigns set status = 'stopped', stop_reason = 'only Monday 7 Dec 17:15-21:00 (owner): not approved, or moved', finished_at = now(), followup_report_at = now()
 where id = 'nw1' and (status = 'waiting' or (status = 'approved' and starts_at > timestamptz '2026-12-07 19:00+00'));
select cron.unschedule('nw1-only-today');
$job$);
