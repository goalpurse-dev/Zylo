-- "This one is going viral" (owner, 2026-12-07): one email Mon 7 Dec 12:00–20:00 Finnish (10–18 UTC) from
-- Niko <niko@tryzyvo.com>, plain, one link (the Nightmare Wheel page) plus the unsubscribe. Everyone with email
-- updates ON, warmest first:
--   Group 1: really opened any of our emails since 4 Nov (first open more than 30 s after delivery), latest first.
--   Group 2: came back to Zyvo after a campaign email since 4 Nov, most recent first.
--   Group 3: never had a marketing email, newest sign-ups first.
--   Group 4: everyone else eligible, most recently active first.
-- Skipped: updates OFF, blocked (suppressed), emailed (any email) in the 24 hours before the window ends, signed up in
-- the 24 hours before the window starts, 3+ marketing emails and not one open, the owner's and seed addresses, anyone
-- who already got nw1. Stop rules: campaigns.js (any complaint; 2+ real bounces and over 2%), checked every tick.
-- Created WAITING: approved by hand once the owner's 11:30 checks pass (the page for signed-out visitors, the free
-- short, payments, balances); otherwise the only-today job closes it at 20:05.

-- 1. The gate: the live version; for kind 'campaign:nw1' the "no open" rule needs 3+ marketing emails (2 for every
--    other email, as before). Every other check stays for every email. (The scary1 exception is gone: that email is done.)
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
  v_min_unopened int := case when p_kind = 'campaign:nw1' then 3 else 2 end;  -- owner, 2026-12-07: nw1 skips only 3+ emails, no open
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
    -- (Off 2026-11-19 to 2026-11-21; back ON by the owner on 2026-11-21; nw1 uses 3, owner 2026-12-07.)
    if (select count(*) from email_sends where email = v_email and category = 'marketing') >= v_min_unopened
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
               and claimed_at > now() - (case when p_campaign = 'nw1' then interval '1 second' else interval '8 seconds' end)) then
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
         case when ro_t is not null then 1 when cb_t is not null then 2 when mk = 0 then 3 else 4 end,
         case when ro_t is not null then ro_t when cb_t is not null then cb_t when mk = 0 then created_at else coalesce(active_t, created_at) end
    from sorted
   where not unengaged;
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
    select *, row_number() over (order by grp, last_seen desc nulls last, email) rn, count(*) over () total from pick
  ), kept as (
    insert into nw1_pick (profile_id, grp, rn) select profile_id, grp, rn from ordered returning 1
  ), ins as (
    insert into email_campaign_queue (campaign, profile_id, email, send_after, status)
    select p_campaign, profile_id, email,
           c.starts_at + ((c.ends_at - interval '15 minutes') - c.starts_at) * ((rn - 1)::numeric / greatest(total, 1)),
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

insert into public.email_campaigns (id, status, planned, starts_at, ends_at, depends_on) values
  ('nw1', 'waiting', 0, timestamptz '2026-12-07 10:00+00', timestamptz '2026-12-07 18:00+00', null)
on conflict (id) do nothing;

select public.fill_nw1('nw1', 20000);

-- 11:40 Finnish: a last re-pick (only while nothing has gone out).
select cron.schedule('nw1-repick', '40 9 7 12 *', $job$
select public.fill_nw1('nw1', 20000);
select cron.unschedule('nw1-repick');
$job$);

-- Seeds 11:45 Finnish: one copy each to the owner's two inboxes with the real subject, only if approved.
select cron.schedule('nw1-seeds', '45 9 7 12 *', $job$
select net.http_post(
  url := (select decrypted_secret from vault.decrypted_secrets where name = 'campaign_sender_url' limit 1),
  headers := jsonb_build_object('Content-Type', 'application/json', 'x-campaign-secret', (select decrypted_secret from vault.decrypted_secrets where name = 'campaign_sender_secret' limit 1)),
  body := jsonb_build_object('action', 'test', 'campaign', 'nw1', 'to', a, 'asSent', true),
  timeout_milliseconds := 20000)
from unnest(array['zzyloai@gmail.com', 'rakettileague@gmail.com']) a
where exists (select 1 from public.email_campaigns where id = 'nw1' and status in ('approved', 'sending'));
select cron.unschedule('nw1-seeds');
$job$);

-- The pace for the day: the sender tick every 2 seconds from 11:59 Finnish, back to every 10 seconds at 20:10.
select cron.schedule('nw1-pace-on', '59 9 7 12 *', $job$
select cron.alter_job(jobid, schedule := '2 seconds') from cron.job where jobname = 'email-campaign-sender';
select cron.unschedule('nw1-pace-on');
$job$);
select cron.schedule('nw1-pace-back', '10 18 7 12 *', $job$
select cron.alter_job(jobid, schedule := '10 seconds') from cron.job where jobname = 'email-campaign-sender';
select cron.unschedule('nw1-pace-back');
$job$);

-- Only today: at 20:05 Finnish, anything still queued is closed; an nw1 that never got approved is stopped.
select cron.schedule('nw1-only-today', '5 18 7 12 *', $job$
update public.email_campaign_queue set status = 'skipped', reason = 'window_closed'
 where campaign = 'nw1' and status = 'queued';
update public.email_campaigns set status = 'stopped', stop_reason = 'only Monday 7 Dec (owner): not approved by 11:30, or moved to another day', finished_at = now(), followup_report_at = now()
 where id = 'nw1' and (status = 'waiting' or (status = 'approved' and starts_at > timestamptz '2026-12-07 18:00+00'));
select cron.unschedule('nw1-only-today');
$job$);
