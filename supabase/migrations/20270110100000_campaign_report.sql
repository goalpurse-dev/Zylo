-- The numbers behind /admin/campaigns (owner, 2026-12-22, step 7): one row per email campaign or flow.
-- Read-only: campaign_report() only counts what is already stored. It sends nothing and touches no switch or timer.
-- Rollback: supabase/rollbacks/20270110100000_campaign_report_rollback.sql

-- What a campaign can say about itself, so a new one shows up complete without a change to the page:
--   subject        written by campaign-sender when the campaign's first email goes out
--   audience       who it went to, in words (written by whoever creates the campaign; optional)
--   click_tracked  its links carry ?from=email&r=<id>, so clicks are recorded (written by campaign-sender)
alter table public.email_campaigns add column if not exists subject text;
alter table public.email_campaigns add column if not exists audience text;
alter table public.email_campaigns add column if not exists click_tracked boolean not null default false;

-- p_from / p_to: emails SENT in that time, and everything that happened to them since. null = no limit.
-- p_exclude: the owner's addresses (lower case). *.test and *.invalid are always left out.
-- One mail = one email to one person. Rules:
--   click      a recorded click, given to that person's latest email of that flow before the click
--   payment    a paid plan or credits within 7 days after a click, given to the LAST email clicked before it, once
--              (automatic renewals and refunds are sorted out against Stripe by the campaigns-dashboard function)
--   came back  made a video within 7 days after the click
--   unsubscribed  still unsubscribed now; given to the last email they got in the 30 days before, once
-- "…_base" = how many of the sent emails could have been measured at all; 0 = not tracked.
create or replace function public.campaign_report(p_from timestamptz default null, p_to timestamptz default null, p_exclude text[] default '{}')
returns jsonb language plpgsql stable security definer set search_path to 'public' as $$
#variable_conflict use_column
declare
  c_events constant timestamptz := '2026-10-11 13:00+00';   -- Resend's delivered / bounced / complained are stored from here
  c_opens constant timestamptz := '2026-10-13 13:00+00';    -- opens from here
  c_welcome constant timestamptz := '2026-11-03 21:00+00';  -- the welcome email: events and clicks from here
  v jsonb;
begin
  with tagged as materialized (  -- one row per Resend email that carries a campaign tag
    select resend_id, max(campaign) as campaign, max(lower(btrim(email))) as email, min(created_at) as at,
           bool_or(type = 'email.delivered') as delivered, bool_or(type = 'email.opened') as opened,
           bool_or(type = 'email.bounced') as bounced, bool_or(type = 'email.complained') as complained
      from email_events where campaign is not null group by resend_id
  ), welcome_ids as materialized (
    select distinct on (email) email, resend_id from tagged where campaign = 'welcome' order by email, at desc
  ), raw as (
    -- one-time campaigns
    select q.campaign as flow, 'one_time' as grp, q.profile_id as user_id, lower(btrim(q.email)) as email, q.resend_id, q.sent_at,
           null::text as variant, w.plan_id as plan, w.clicked_at as own_click,
           (c.click_tracked or c.id = 'checkout_winback1') as click_ok
      from email_campaign_queue q join email_campaigns c on c.id = q.campaign
      left join checkout_winback w on q.campaign = 'checkout_winback1' and w.user_id = q.profile_id
     where q.status = 'sent' and q.sent_at is not null
    union all -- one-time campaigns from before the queue: only the sending gate's record exists
    select substr(s.kind, 10), 'one_time', null, lower(btrim(s.email)), null, s.sent_at, null, null, null, false
      from email_sends s
     where s.kind like 'campaign:%' and s.category <> 'test' and not exists (select 1 from email_campaigns c where c.id = substr(s.kind, 10))
    union all
    select 'welcome', 'automatic', null, lower(btrim(s.email)), w.resend_id, s.sent_at, null, null, null, s.sent_at >= c_welcome
      from email_sends s left join welcome_ids w on w.email = lower(btrim(s.email))
     where s.kind = 'welcome' and s.category <> 'test'
    union all
    select case s.step when 1 then 'checkout_1h' when 2 then 'checkout_24h' else 'checkout_72h' end, 'automatic', r.user_id,
           lower(btrim(r.email)), s.resend_id, s.sent_at, s.version, r.plan_id, s.clicked_at, true
      from checkout_reminder_sends s join checkout_reminders r on r.id = s.reminder_id where s.resend_id is not null
    union all
    select 'scary_followup_' || s.step, 'automatic', f.user_id, lower(btrim(f.email)), s.resend_id, s.sent_at, null, null, null, true
      from scary_followup_sends s join scary_followups f on f.run_id = s.run_id where s.resend_id is not null
    union all -- a flow this function has never heard of: anything Resend reports with its own campaign tag
    select t.campaign, 'automatic', null, t.email, t.resend_id, t.at, null, null, null, true
      from tagged t
     where t.campaign <> 'welcome' and t.campaign !~ '^(checkout_|scary_followup_)'
       and t.campaign !~ '(^|_)(tests?|seed|alerts?|reviews?|apology|reports?|receipts?)(_|$)'
       and not exists (select 1 from email_campaigns c where c.id = t.campaign)
  ), mails as materialized (
    select row_number() over () as id, r.flow, r.grp, coalesce(r.user_id, pe.id) as user_id, r.resend_id, r.sent_at, r.variant,
           coalesce(r.plan, nullif(lower(btrim(coalesce(pi.plan_code, pe.plan_code))), ''), 'free') as plan, r.own_click, r.click_ok,
           r.flow = 'welcome' and r.sent_at < c_welcome as early_welcome,
           (p_from is null or r.sent_at >= p_from) and (p_to is null or r.sent_at < p_to) as in_period
      from raw r
      left join profiles pi on pi.id = r.user_id
      left join profiles pe on r.user_id is null and lower(btrim(pe.email)) = r.email
     where r.email <> all (coalesce(p_exclude, '{}')) and r.email !~ '\.(test|invalid)$'
  ), site_clicks as materialized ( -- links with ?from=email, recorded by the site once the person is signed in
    select e.id, e.user_id, e.created_at as at, regexp_replace(coalesce(e.props->>'path', ''), '[0-9a-f]{8}-[0-9a-f-]{27}', '…') as path,
           case when coalesce(nullif(e.props->>'email', ''), 'welcome') = 'welcome' and e.props->>'path' like '/create/scary/%' then 'scary_followup'
                when e.props->>'email' = 'checkout_1' then 'checkout_1h' when e.props->>'email' = 'checkout_2' then 'checkout_24h'
                when e.props->>'email' = 'checkout_3' then 'checkout_72h' when e.props->>'email' = 'checkout_winback' then 'checkout_winback1'
                else coalesce(nullif(e.props->>'email', ''), 'welcome') end as key
      from funnel_events e where e.event = 'welcome_email_clicked' and e.user_id is not null
  ), clicks as materialized (
    select id as mail, flow, user_id, own_click as at, 'checkout'::text as button from mails where own_click is not null
    union all
    select mail, flow, user_id, at, path from (
      select distinct on (c.id) c.id, m.id as mail, m.flow, c.user_id, c.at, c.path
        from site_clicks c join mails m on m.user_id = c.user_id and m.sent_at <= c.at
         and (m.flow = c.key or m.flow = 'reminder_' || c.key or (c.key = 'scary_followup' and m.flow like 'scary_followup_%'))
       order by c.id, m.sent_at desc) x
  ), payments as materialized (
    select distinct on (g.external_id) g.external_id as ref, g.created_at as at, c.mail, c.flow, c.button, g.user_id
      from credit_grants g join clicks c on c.user_id = g.user_id and g.created_at > c.at and g.created_at <= c.at + interval '7 days'
     where g.reason in ('plan_renewal', 'subscription_create', 'plan_upgrade', 'topup') and g.external_id ~ '^(in_|cs_live_)'
     order by g.external_id, c.at desc
  ), clickers as materialized (select distinct user_id from clicks
  ), videos as materialized ( -- finished videos of the people who clicked; free = the free preview
    select user_id, created_at, coalesce(free_preview, false) as free from cutaway_runs where status = 'done' and user_id in (select user_id from clickers)
    union all select user_id, created_at, false from scary_runs where status = 'done' and user_id in (select user_id from clickers)
    union all select user_id, created_at, false from blocky_worlds_runs where status = 'done' and user_id in (select user_id from clickers)
    union all select user_id, created_at, false from nw_jobs where status = 'done' and user_id in (select user_id from clickers)
    union all select user_id, created_at, false from clip_jobs where status = 'done' and user_id in (select user_id from clickers)
    union all select user_id, created_at, false from long_form_projects where status = 'complete' and user_id in (select user_id from clickers)
    union all select user_id, created_at, false from fruit_stories where final_status = 'ready' and user_id in (select user_id from clickers)
    union all select user_id, created_at, false from blocky_stories where final_status = 'ready' and user_id in (select user_id from clickers)
    union all select user_id, created_at, false from zyvo_studio_jobs where status = 'done' and kind in ('video', 'finish') and user_id in (select user_id from clickers)
    union all select user_id, created_at, false from jobs where type::text = 'video' and status::text = 'succeeded' and user_id in (select user_id from clickers)
    union all select user_id, created_at, false from creations where type::text = 'video' and user_id in (select user_id from clickers)
  ), clicked as materialized ( -- one row per clicked email
    select c.mail, min(c.at) as at,
           coalesce(bool_or(v.user_id is not null), false) as came_back, coalesce(bool_or(not v.free), false) as full_video
      from clicks c left join videos v on v.user_id = c.user_id and v.created_at > c.at and v.created_at <= c.at + interval '7 days'
     group by c.mail
  ), last_unsub as materialized (
    select user_id, at from (
      select distinct on (user_id) user_id, event, created_at as at from system_logs
       where source = 'email-unsubscribe' and user_id is not null order by user_id, created_at desc) x
     where event = 'email_unsubscribed'
  ), unsub as materialized (
    select distinct on (u.user_id) m.id as mail from last_unsub u join mails m on m.user_id = u.user_id and m.sent_at <= u.at and m.sent_at > u.at - interval '30 days'
     order by u.user_id, m.sent_at desc
  ), countries as materialized (
    select distinct on (user_id) user_id, upper(props->>'country') as country from funnel_events
     where event in ('checkout_opened', 'checkout_paid') and user_id is not null and props->>'country' is not null order by user_id, created_at desc
  ), counted as materialized (
    select m.id, m.flow, m.grp, m.sent_at, m.variant, m.plan, co.country,
           m.click_ok or c.mail is not null as click_ok,
           m.sent_at >= c_opens and not m.early_welcome and m.resend_id is not null as open_ok,
           m.sent_at >= c_events and not m.early_welcome and m.resend_id is not null or t.resend_id is not null as event_ok,
           coalesce(t.delivered, false) as delivered, coalesce(t.opened, false) as opened, coalesce(t.bounced, false) as bounced, coalesce(t.complained, false) as complained,
           c.mail is not null as clicked, coalesce(c.came_back, false) as came_back, coalesce(c.full_video, false) as full_video, u.mail is not null as unsubscribed
      from mails m left join tagged t on t.resend_id = m.resend_id left join clicked c on c.mail = m.id
      left join unsub u on u.mail = m.id left join countries co on co.user_id = m.user_id
     where m.in_period
  )
  select jsonb_build_object(
    'flows', (select coalesce(jsonb_agg(to_jsonb(f)), '[]') from (
      select flow, min(grp) as grp, count(*) as sent, min(sent_at) as first_sent, max(sent_at) as last_sent,
             count(*) filter (where open_ok) as open_base, count(*) filter (where open_ok and opened) as opened,
             count(*) filter (where event_ok) as event_base, count(*) filter (where delivered) as delivered,
             count(*) filter (where bounced) as bounced, count(*) filter (where complained) as complained,
             count(*) filter (where click_ok) as click_base, count(*) filter (where clicked) as clicked,
             count(*) filter (where came_back) as came_back, count(*) filter (where full_video) as full_video,
             count(*) filter (where unsubscribed) as unsubscribed
        from counted group by flow) f),
    'splits', (select coalesce(jsonb_agg(to_jsonb(s)), '[]') from (
      select flow, 'plan' as dim, plan as key, count(*) as sent, count(*) filter (where clicked) as clicked, count(*) filter (where came_back) as came_back from counted group by flow, plan
      union all select flow, 'country', country, count(*), count(*) filter (where clicked), count(*) filter (where came_back) from counted where country is not null group by flow, country
      union all select flow, 'version', variant, count(*), count(*) filter (where clicked), count(*) filter (where came_back) from counted where variant is not null group by flow, variant
      union all select m.flow, 'button', c.button, null, count(distinct c.mail), null from clicks c join mails m on m.id = c.mail where m.in_period group by m.flow, c.button) s),
    -- every payment, whenever its email was sent: the page's 7 and 30 day totals go by the payment's own date
    'payments', (select coalesce(jsonb_agg(to_jsonb(p) order by p.at desc), '[]') from (
      select p.ref, p.at, p.mail, p.flow, p.button, m.in_period, m.plan, m.variant, co.country
        from payments p join mails m on m.id = p.mail left join countries co on co.user_id = p.user_id) p),
    'campaigns', (select coalesce(jsonb_agg(jsonb_build_object('id', c.id, 'status', c.status, 'starts_at', c.starts_at, 'stop_reason', c.stop_reason,
        'subject', c.subject, 'audience', c.audience)), '[]') from email_campaigns c),
    'switches', jsonb_build_object(
      'welcome', (select welcome_email_on from onboarding_settings where id = 1),
      'checkout', (select "on" from checkout_reminder_settings where id = 1),
      'scary_followup', (select "on" from scary_followup_settings where id = 1))
  ) into v;
  return v;
end $$;
revoke all on function public.campaign_report(timestamptz, timestamptz, text[]) from public, anon, authenticated;
grant execute on function public.campaign_report(timestamptz, timestamptz, text[]) to service_role;
