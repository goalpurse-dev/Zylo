-- "We added a spin to your account" (owner, 2026-12-10): the launch email, Fri 11 Dec 13:00–18:00 Finnish (11–16 UTC),
-- from Niko from Zyvo <niko@tryzyvo.com>, the designed email (campaigns.js spin1), every link = the spin link. Only
-- accounts that hold the email gift spin (wheel_spins source email-launch-dec, not spun, not expired). Warmest first,
-- as nw1 on 7 Dec: 1 real openers since 4 Nov, 2 came back, 3 never had marketing, 4 everyone else (spread 13:00–16:00),
-- 5 LAST the people with 3+ marketing emails and no open, only after groups 1–4 are out AND groups 1–4 have at least
-- 5% real Gmail opens AND no complaint (else skipped). Skipped: OFF, blocked, emailed in the 24 h before the window
-- ends, signed up in the 24 h before it starts, nobody twice. Created WAITING: approved by hand after the owner's OK on
-- the test copy and the 12:30 go check; never approved = closed at 18:05.

-- 1. The gate: for kind 'campaign:spin1' only the "no open" check is skipped (group 5, behind the brake), as nw1 had on
--    7 Dec. Every other check stays for every email. (nw1 is done: its exception is gone.)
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
  v_group5_ok boolean := (p_kind = 'campaign:spin1');  -- 2026-12-11: spin1 group 5 = the 3+ no-open people, behind the brake (as nw1, 7 Dec)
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
    -- (Off 2026-11-19 to 2026-11-21; back ON by the owner on 2026-11-21; spin1's group 5 follows nw1's setup, 2026-12-11.)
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

-- 2. The pace: spin1 may claim every 0.5 s (the 1 s tick of 11 Dec); the spread (send_after) sets the real pace.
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
  -- At most one per 8 seconds per campaign (spin1: a 0.5 s gap with the 1 s tick of 11 Dec), however often this is called.
  if exists (select 1 from email_campaign_queue where campaign = p_campaign
               and claimed_at > now() - (case when p_campaign = 'spin1' then interval '500 milliseconds' else interval '8 seconds' end)) then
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
create or replace function public.spin1_candidates(p_campaign text, p_starts timestamptz, p_ends timestamptz)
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
       -- (spin1) only accounts that hold the email gift spin, not spun yet, still valid when the window ends
       and exists (select 1 from wheel_spins w where w.user_id = p.id and w.source = 'email-launch-dec' and w.prize is null and w.expires_at > p_ends)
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
revoke all on function public.spin1_candidates(text, timestamptz, timestamptz) from public, anon, authenticated;

-- Who is in which group (for the group 5 check and the reports).
create table if not exists public.spin1_pick (profile_id uuid primary key, grp int not null, rn int not null);
alter table public.spin1_pick enable row level security;
revoke all on table public.spin1_pick from public, anon, authenticated;

-- 4. (Re)pick while nothing has gone out. Groups 1–4 are spread over the first 3 hours in order (warmest first);
--    group 5 waits (send_after a day later) for the brake.
create or replace function public.fill_spin1(p_campaign text, p_count int)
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
  delete from spin1_pick;
  with pick as (
    select * from public.spin1_candidates(p_campaign, c.starts_at, c.ends_at) t
     order by t.grp, t.last_seen desc nulls last, t.email
     limit p_count
  ), ordered as (
    select *, row_number() over (order by grp, last_seen desc nulls last, email) rn, count(*) over () total, count(*) filter (where grp <= 4) over () total4 from pick
  ), kept as (
    insert into spin1_pick (profile_id, grp, rn) select profile_id, grp, rn from ordered returning 1
  ), ins as (
    insert into email_campaign_queue (campaign, profile_id, email, send_after, status)
    select p_campaign, profile_id, email,
           case when grp = 5 then c.ends_at + interval '1 day'
                else c.starts_at + interval '3 hours' * ((rn - 1)::numeric / greatest(total4, 1)) end,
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
revoke all on function public.fill_spin1(text, int) from public, anon, authenticated;

-- 5. The group 5 check: once every group 1–4 email is out (none queued or sending), real Gmail opens of groups 1–4
--    (first open more than 30 s after delivery) over the Gmail emails of groups 1–4 sent. At least 5%: group 5 is spread
--    from now to the end of the window. Under 5%: group 5 is skipped. Decided once (system_logs row).
create or replace function public.spin1_group5_check()
returns text
language plpgsql
security definer
set search_path to 'public'
as $function$
declare
  c email_campaigns%rowtype;
  v_sent int; v_open int; v_rate numeric; v_n5 int;
begin
  select * into c from email_campaigns where id = 'spin1';
  if c.id is null or c.status not in ('approved', 'sending') then return 'not running'; end if;
  if exists (select 1 from system_logs where source = 'spin1' and event = 'group5_decided') then return 'decided'; end if;
  if exists (select 1 from email_campaign_queue q join spin1_pick p on p.profile_id = q.profile_id
              where q.campaign = 'spin1' and p.grp <= 4 and q.status in ('queued', 'sending')) then
    return 'groups 1-4 still sending';
  end if;
  select count(*), count(*) filter (where exists (
           select 1 from email_events d join email_events o on o.resend_id = d.resend_id and o.type = 'email.opened'
            where d.resend_id = q.resend_id and d.type = 'email.delivered' and o.created_at > d.created_at + interval '30 seconds'))
    into v_sent, v_open
    from email_campaign_queue q join spin1_pick p on p.profile_id = q.profile_id
   where q.campaign = 'spin1' and p.grp <= 4 and q.status = 'sent' and q.email like '%@gmail.com';
  v_rate := case when v_sent > 0 then v_open::numeric / v_sent else 0 end;
  -- (as nw1, owner 2026-12-07) any complaint before group 5 = no group 5
  if exists (select 1 from email_events e join email_campaign_queue q on q.resend_id = e.resend_id and q.campaign = 'spin1' where e.type = 'email.complained') then v_rate := -1; end if;
  select count(*) into v_n5 from email_campaign_queue q join spin1_pick p on p.profile_id = q.profile_id
   where q.campaign = 'spin1' and p.grp = 5 and q.status = 'queued';
  if v_rate >= 0.05 then
    with g5 as (
      select q.id, row_number() over (order by p.rn) rn, count(*) over () total
        from email_campaign_queue q join spin1_pick p on p.profile_id = q.profile_id
       where q.campaign = 'spin1' and p.grp = 5 and q.status = 'queued'
    )
    update email_campaign_queue q set send_after = now() + ((c.ends_at - interval '15 minutes') - now()) * ((g5.rn - 1)::numeric / greatest(g5.total, 1))
      from g5 where q.id = g5.id;
  else
    update email_campaign_queue q set status = 'skipped', reason = case when v_rate < 0 then 'complaint_before_group5' else 'g14_gmail_opens_under_5pct' end
      from spin1_pick p
     where p.profile_id = q.profile_id and q.campaign = 'spin1' and p.grp = 5 and q.status = 'queued';
  end if;
  insert into system_logs (source, event, details)
  values ('spin1', 'group5_decided', jsonb_build_object('gmail_sent', v_sent, 'gmail_real_opens', v_open, 'rate', round(v_rate, 4),
          'group5', v_n5, 'sent', v_rate >= 0.05, 'at', now()));
  return case when v_rate >= 0.05 then 'group 5 released' else 'group 5 not sent: under 5%' end;
end;
$function$;
revoke all on function public.spin1_group5_check() from public, anon, authenticated;


insert into public.email_campaigns (id, status, planned, starts_at, ends_at, depends_on) values
  ('spin1', 'waiting', 0, timestamptz '2026-12-11 11:00+00', timestamptz '2026-12-11 16:00+00', null)
on conflict (id) do nothing;
select public.fill_spin1('spin1', 20000);

-- 12:40 Finnish: a last re-pick (only while nothing has gone out: new opens, new unsubscribes, spins already spun).
select cron.schedule('spin1-repick', '40 10 11 12 *', $job$
select public.fill_spin1('spin1', 20000);
select cron.unschedule('spin1-repick');
$job$);

-- Seeds 12:45 Finnish: one copy each to the owner's two inboxes with the real subject, only if approved.
select cron.schedule('spin1-seeds', '45 10 11 12 *', $job$
select net.http_post(
  url := (select decrypted_secret from vault.decrypted_secrets where name = 'campaign_sender_url' limit 1),
  headers := jsonb_build_object('Content-Type', 'application/json', 'x-campaign-secret', (select decrypted_secret from vault.decrypted_secrets where name = 'campaign_sender_secret' limit 1)),
  body := jsonb_build_object('action', 'test', 'campaign', 'spin1', 'to', a, 'asSent', true),
  timeout_milliseconds := 20000)
from unnest(array['zzyloai@gmail.com', 'rakettileague@gmail.com']) a
where exists (select 1 from public.email_campaigns where id = 'spin1' and status in ('approved', 'sending'));
select cron.unschedule('spin1-seeds');
$job$);

-- The pace for the day: the sender tick every second from 12:59 Finnish, back to every 10 seconds at 18:10.
select cron.schedule('spin1-pace-on', '59 10 11 12 *', $job$
select cron.alter_job(jobid, schedule := '1 seconds') from cron.job where jobname = 'email-campaign-sender';
select cron.unschedule('spin1-pace-on');
$job$);
select cron.schedule('spin1-pace-back', '10 16 11 12 *', $job$
select cron.alter_job(jobid, schedule := '10 seconds') from cron.job where jobname = 'email-campaign-sender';
select cron.unschedule('spin1-pace-back');
$job$);

-- The group 5 brake, every 5 minutes 13:00–17:55 Finnish.
select cron.schedule('spin1-group5', '*/5 11-15 11 12 *', $job$ select public.spin1_group5_check(); $job$);
select cron.schedule('spin1-group5-off', '15 16 11 12 *', $job$
select cron.unschedule('spin1-group5');
select cron.unschedule('spin1-group5-off');
$job$);

-- Only Friday: at 18:05 Finnish anything still queued is closed; a spin1 that never got approved is stopped.
select cron.schedule('spin1-only-today', '5 16 11 12 *', $job$
update public.email_campaign_queue set status = 'skipped', reason = 'window_closed'
 where campaign = 'spin1' and status = 'queued';
update public.email_campaigns set status = 'stopped', stop_reason = 'only Friday 11 Dec 13:00-18:00 (owner): not approved, or moved', finished_at = now(), followup_report_at = now()
 where id = 'spin1' and (status = 'waiting' or (status = 'approved' and starts_at > timestamptz '2026-12-11 16:00+00'));
select cron.unschedule('spin1-only-today');
$job$);
