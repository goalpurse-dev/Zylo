-- The pricing-page emails (owner, 2026-12-23, step 8): people who looked at the prices, or ran out of credits, and didn't
-- open checkout. _shared/pricingEmails.js has the timing and the texts, the pricing-emails function sends them.
-- Sends nothing by itself: the switch is OFF. The running checkout emails and the win-back keep working as they are.
--   pricing_email_settings   the switch, starts_at (only what happens after it counts), the small caps
--   pricing_email_series     one series per person per 60 days: a = the pricing page, b = ran out of credits
--   pricing_email_sends      one row per email (or skipped step): version, Resend's id, the click
--   had_discount_email()     THE shared check: a discount email from us in the last 30 days, whichever flow sent it
-- Rollback: supabase/rollbacks/20270111100000_pricing_emails_rollback.sql

-- ---------- 1. tables and the switch ----------
create table if not exists public.pricing_email_settings (
  id int primary key default 1 check (id = 1),
  "on" boolean not null default false,
  starts_at timestamptz,
  daily_cap int not null default 150 check (daily_cap between 0 and 500),
  per_tick int not null default 10 check (per_tick between 0 and 50),
  skip_emails text[] not null default '{}',     -- more of the owner's test addresses (ADMIN_EMAILS are always skipped)
  updated_at timestamptz not null default now()
);
insert into public.pricing_email_settings (id) values (1) on conflict (id) do nothing;
alter table public.pricing_email_settings enable row level security; -- no policies: the service role only
revoke all on table public.pricing_email_settings from public, anon, authenticated;

create table if not exists public.pricing_email_series (
  id uuid primary key default gen_random_uuid(),   -- also the token in the buttons' addresses
  user_id uuid not null references auth.users(id) on delete cascade,
  trigger text not null check (trigger in ('a', 'b')),
  trigger_at timestamptz not null,                 -- the emails are counted from here
  template text,                                   -- b: what they tried to make
  needed int,                                      -- b: what it costs
  short int,                                       -- b: how many credits were missing
  stopped_at timestamptz,
  stop_reason text,                                -- checkout / paid / unsubscribed / winback / account_deleted / owner / gate / switched_off / done
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);
create index if not exists pricing_email_series_user on public.pricing_email_series (user_id, trigger_at desc);
create index if not exists pricing_email_series_running on public.pricing_email_series (trigger_at) where stopped_at is null;
alter table public.pricing_email_series enable row level security;
revoke all on table public.pricing_email_series from public, anon, authenticated;

create table if not exists public.pricing_email_sends (
  series_id uuid not null references public.pricing_email_series(id) on delete cascade,
  step smallint not null check (step in (1, 2)),
  version text,                                    -- 24h_a / 24h_b / 4d_a / 4d_b
  plan_id text,                                    -- the plan the email suggested
  resend_id text,                                  -- null for a skipped step
  skipped text,
  sent_at timestamptz not null default now(),
  clicked_at timestamptz,
  primary key (series_id, step)
);
create index if not exists pricing_email_sends_sent_at on public.pricing_email_sends (sent_at);
alter table public.pricing_email_sends enable row level security;
revoke all on table public.pricing_email_sends from public, anon, authenticated;

-- One series per person per 60 days, held here so that two runs at once can't make two: the second insert is dropped.
create or replace function public.pricing_email_one_per_60_days()
returns trigger language plpgsql security definer set search_path to 'public' as $$
begin
  perform pg_advisory_xact_lock(hashtextextended('pricing_series:' || new.user_id::text, 0));
  if exists (select 1 from pricing_email_series where user_id = new.user_id and trigger_at > new.trigger_at - interval '60 days') then
    return null;
  end if;
  return new;
end $$;
revoke all on function public.pricing_email_one_per_60_days() from public, anon, authenticated;
drop trigger if exists pricing_email_one_per_60_days on public.pricing_email_series;
create trigger pricing_email_one_per_60_days before insert on public.pricing_email_series
  for each row execute function public.pricing_email_one_per_60_days();

-- The switch. Every "on" starts the clock again: only what happens after that moment counts, and a series left over from
-- before it never continues.
create or replace function public.pricing_emails_switch(p_on boolean)
returns text language plpgsql security definer set search_path to 'public' as $$
declare s pricing_email_settings%rowtype;
begin
  select * into s from pricing_email_settings where id = 1 for update;
  if p_on and not s."on" then
    update pricing_email_series set stopped_at = now(), stop_reason = 'switched_off', updated_at = now() where stopped_at is null;
  end if;
  update pricing_email_settings
     set starts_at = case when p_on and not "on" then now() else starts_at end, "on" = p_on, updated_at = now()
   where id = 1 returning * into s;
  return case when s."on" then 'ON: pricing visits and "out of credits" after ' || to_char(s.starts_at at time zone 'Europe/Helsinki', 'DD Mon YYYY HH24:MI') || ' (Helsinki) count'
              else 'OFF: nothing is sent' end;
end $$;
revoke all on function public.pricing_emails_switch(boolean) from public, anon, authenticated;
grant execute on function public.pricing_emails_switch(boolean) to service_role;

-- The click: the link carries the series' id (t) and the step (s). Anyone with the link may mark it clicked once; it
-- changes nothing else and tells the caller nothing.
create or replace function public.pricing_email_click(p_token uuid, p_step int)
returns void language sql security definer set search_path to 'public' as $$
  update pricing_email_sends set clicked_at = now()
   where series_id = p_token and step = p_step and resend_id is not null and clicked_at is null;
$$;
revoke all on function public.pricing_email_click(uuid, int) from public;
grant execute on function public.pricing_email_click(uuid, int) to anon, authenticated, service_role;

-- ---------- 2. one discount email per person per 30 days ----------
-- A one-time campaign that carried a discount says so here. Off again for one campaign:
--   update public.email_campaigns set discount = false where id = 'xmas1';
alter table public.email_campaigns add column if not exists discount boolean not null default false;
update public.email_campaigns set discount = true where id = 'xmas1'; -- 20% off the first month, sent 17 Dec 2026

-- The 10% lives in the same table as the checkout emails' 15%, so those (and the win-back) see it without any change:
-- their own check is "any row here in the last 30 days".
alter table public.checkout_offers drop constraint if exists checkout_offers_source_check;
alter table public.checkout_offers drop constraint if exists checkout_offers_billing_check;
alter table public.checkout_offers drop constraint if exists checkout_offers_percent_check;
alter table public.checkout_offers drop constraint if exists checkout_offers_kind;
alter table public.checkout_offers add constraint checkout_offers_kind check (
  (source in ('series', 'winback') and percent = 15 and billing in ('monthly', 'yearly'))
  or (source = 'pricing' and percent = 10 and billing = 'any' and plan_id = 'any'));

create or replace function public.had_discount_email(p_user uuid)
returns boolean language sql stable security definer set search_path to 'public' as $$
  select
    exists (select 1 from checkout_offers where user_id = p_user and granted_at > now() - interval '30 days')          -- checkout 15%, win-back 15%, pricing 10%
    or exists (select 1 from email_campaign_queue q join email_campaigns c on c.id = q.campaign
                where c.discount and q.profile_id = p_user and q.status = 'sent' and q.sent_at > now() - interval '30 days')
    or exists (select 1 from scary_followup_sends s join scary_followups f on f.run_id = s.run_id                        -- the Scary Stories 10% code
                where f.user_id = p_user and s.step in (2, 3) and s.resend_id is not null and s.sent_at > now() - interval '30 days');
$$;
revoke all on function public.had_discount_email(uuid) from public, anon, authenticated;
grant execute on function public.had_discount_email(uuid) to service_role;

-- Gives one person the 10% for their first payment, any plan, monthly or yearly, for 48 hours. No row when they had a
-- discount email in the last 30 days. The same lock as grant_checkout_offer: the two can't both give one at once.
create or replace function public.grant_pricing_offer(p_user uuid, p_series uuid)
returns setof public.checkout_offers language plpgsql security definer set search_path to 'public' as $$
begin
  perform pg_advisory_xact_lock(hashtextextended('checkout_offer:' || p_user::text, 0));
  if had_discount_email(p_user) then return; end if;
  return query insert into checkout_offers (user_id, source, source_id, plan_id, billing, percent, expires_at)
    values (p_user, 'pricing', p_series, 'any', 'any', 10, now() + interval '48 hours') returning *;
end $$;
revoke all on function public.grant_pricing_offer(uuid, uuid) from public, anon, authenticated;
grant execute on function public.grant_pricing_offer(uuid, uuid) to service_role;

-- "Is this person in the checkout flow?": as before, except that OUR 10% is not a checkout email (f.source <> 'pricing').
create or replace function public.in_checkout_flow(p_user uuid)
returns boolean language sql stable security definer set search_path to 'public' as $$
  select
    (coalesce((select "on" from checkout_reminder_settings where id = 1), false) and (
      exists (select 1 from checkout_reminders where user_id = p_user and stopped_at is null)
      or exists (select 1 from funnel_events o where o.user_id = p_user and o.event = 'checkout_opened' and o.created_at > now() - interval '2 hours'
                  and coalesce(o.props->>'kind', 'subscription') = 'subscription'
                  and not exists (select 1 from funnel_events p where p.user_id = p_user and p.event = 'checkout_paid' and p.created_at >= o.created_at)
                  and not exists (select 1 from checkout_reminders r where r.user_id = p_user and r.opened_at > now() - interval '30 days'))))
    or exists (select 1 from checkout_offers f where f.user_id = p_user and f.source <> 'pricing' and f.expires_at > now()
                and not exists (select 1 from funnel_events p where p.user_id = p_user and p.event = 'checkout_paid' and p.created_at >= f.granted_at))
    or exists (select 1 from email_campaign_queue q join email_campaigns c on c.id = q.campaign
                where q.campaign = 'checkout_winback1' and q.profile_id = p_user and q.status in ('queued', 'sending') and c.status in ('approved', 'sending'));
$$;
revoke all on function public.in_checkout_flow(uuid) from public, anon, authenticated;
grant execute on function public.in_checkout_flow(uuid) to service_role;

-- ---------- 3. who ----------
-- Why this person gets no (more) pricing emails, or null. Asked when a series starts, every 10 minutes while it runs, and
-- right before each email. A checkout opened in the 30 days before the trigger counts too: the checkout emails had them.
create or replace function public.pricing_email_stop_reason(p_user uuid, p_trigger_at timestamptz)
returns text language sql stable security definer set search_path to 'public' as $$
  select case
    when p.id is null then 'account_deleted'
    when lower(btrim(coalesce(p.plan_code, 'free'))) not in ('free', '') or p.stripe_subscription_id is not null
      or exists (select 1 from credit_grants g where g.user_id = p_user and g.reason in ('plan_renewal', 'plan_upgrade', 'subscription_create', 'topup', 'annual_monthly_topup'))
      then 'paid'
    when p.email_updates is not true then 'unsubscribed'
    when exists (select 1 from checkout_winback w where w.user_id = p_user)
      or exists (select 1 from email_campaign_queue q where q.campaign = 'checkout_winback1' and q.profile_id = p_user) then 'winback'
    when exists (select 1 from funnel_events e where e.user_id = p_user and e.event = 'checkout_opened' and e.created_at > p_trigger_at - interval '30 days')
      or exists (select 1 from checkout_reminders r where r.user_id = p_user and r.last_opened_at > p_trigger_at - interval '30 days')
      or in_checkout_flow(p_user) then 'checkout'
  end from (select 1) one left join profiles p on p.id = p_user;
$$;
revoke all on function public.pricing_email_stop_reason(uuid, timestamptz) from public, anon, authenticated;
grant execute on function public.pricing_email_stop_reason(uuid, timestamptz) to service_role;

-- Everyone whose series would start now (or change from a to b). Only what happened after p_starts_at.
--   a  10 seconds or more on the pricing page, or a second visit more than 5 minutes after the first (a reload is not a visit)
--   b  a template said "not enough credits" (credits_ran_out); wins over a
create or replace function public.pricing_email_candidates(p_starts_at timestamptz)
returns table (user_id uuid, trigger text, trigger_at timestamptz, template text, needed int, short int)
language sql stable security definer set search_path to 'public' as $$
  with ev as (
    select e.user_id, e.event, e.props, e.created_at as at from funnel_events e
     where e.user_id is not null and e.created_at >= p_starts_at and e.created_at > now() - interval '30 days'
       and e.event in ('pricing_viewed', 'pricing_visit_summary', 'credits_ran_out')
  ), b as (
    select distinct on (ev.user_id) ev.user_id, ev.at, ev.props from ev where event = 'credits_ran_out' order by ev.user_id, ev.at desc
  ), long_visit as (
    select ev.user_id, min(ev.at) as at from ev
     where event = 'pricing_visit_summary' and at > now() - interval '3 days' and (case when props->>'seconds' ~ '^[0-9]{1,7}$' then (props->>'seconds')::int else 0 end) >= 10 group by 1
  ), first_view as (
    select ev.user_id, min(ev.at) as at from ev where event = 'pricing_viewed' group by 1
  ), second_visit as (
    select ev.user_id, min(ev.at) as at from ev join first_view f on f.user_id = ev.user_id
     where ev.event = 'pricing_viewed' and ev.at > f.at + interval '5 minutes' and ev.at > now() - interval '3 days' group by 1
  ), a as (
    select x.user_id, min(x.at) as at from (select * from long_visit union all select * from second_visit) x group by 1
  ), t as (
    select b.user_id, 'b'::text as trigger, b.at, left(b.props->>'template', 40) as template,
           case when b.props->>'needed' ~ '^[0-9]{1,7}$' then (b.props->>'needed')::int end as needed,
           case when b.props->>'short' ~ '^[0-9]{1,7}$' then (b.props->>'short')::int end as short
      from b where b.at > now() - interval '3 days'
    union all
    select a.user_id, 'a', a.at, null, null, null from a where not exists (select 1 from b where b.user_id = a.user_id and b.at > now() - interval '3 days')
  )
  select t.user_id, t.trigger, t.at, t.template, t.needed, t.short from t
   where p_starts_at is not null
     and not exists (select 1 from pricing_email_series s where s.user_id = t.user_id and s.trigger_at > t.at - interval '60 days'
                       and not (s.stopped_at is null and s.trigger = 'a' and t.trigger = 'b' and not exists (select 1 from pricing_email_sends x where x.series_id = s.id)))
     and pricing_email_stop_reason(t.user_id, t.at) is null;
$$;
revoke all on function public.pricing_email_candidates(timestamptz) from public, anon, authenticated;
grant execute on function public.pricing_email_candidates(timestamptz) to service_role;

-- One step of bookkeeping before the sending: end the series that must end, turn a into b, start the new ones.
create or replace function public.pricing_emails_sync()
returns jsonb language plpgsql security definer set search_path to 'public' as $$
declare s pricing_email_settings%rowtype; v_stopped int; v_changed int; v_started int;
begin
  select * into s from pricing_email_settings where id = 1;
  if not coalesce(s."on", false) or s.starts_at is null then return jsonb_build_object('skipped', 'switched off'); end if;
  with r as (select x.id, pricing_email_stop_reason(x.user_id, x.trigger_at) as why from pricing_email_series x where x.stopped_at is null)
  update pricing_email_series x set stopped_at = now(), stop_reason = r.why, updated_at = now() from r where r.id = x.id and r.why is not null;
  get diagnostics v_stopped = row_count;
  -- ran out of credits before the first email: b, counted from then
  with c as (select * from pricing_email_candidates(s.starts_at) where trigger = 'b')
  update pricing_email_series x set trigger = 'b', trigger_at = c.trigger_at, template = c.template, needed = c.needed, short = c.short, updated_at = now()
    from c where c.user_id = x.user_id and x.stopped_at is null and x.trigger = 'a'
     and not exists (select 1 from pricing_email_sends n where n.series_id = x.id);
  get diagnostics v_changed = row_count;
  insert into pricing_email_series (user_id, trigger, trigger_at, template, needed, short)
    select c.user_id, c.trigger, c.trigger_at, c.template, c.needed, c.short from pricing_email_candidates(s.starts_at) c;
  get diagnostics v_started = row_count;
  return jsonb_build_object('stopped', v_stopped, 'a_to_b', v_changed, 'started', v_started);
end $$;
revoke all on function public.pricing_emails_sync() from public, anon, authenticated;
grant execute on function public.pricing_emails_sync() to service_role;

-- ---------- 4. the timer, and the owner's test command ----------
create or replace function private.call_pricing_emails(p_action text)
returns boolean language plpgsql security definer set search_path to '' as $$
declare secret text; fn_url text;
begin
  select decrypted_secret into secret from vault.decrypted_secrets where name = 'ops_health_secret' limit 1;
  select decrypted_secret into fn_url from vault.decrypted_secrets where name = 'ops_health_url' limit 1;
  if secret is null or fn_url is null or fn_url !~ '/ops-health$' then return false; end if;
  perform net.http_post(
    url := regexp_replace(fn_url, '/ops-health$', '/pricing-emails'),
    headers := jsonb_build_object('Content-Type', 'application/json', 'x-ops-secret', secret),
    body := jsonb_build_object('action', p_action),
    timeout_milliseconds := 60000);
  return true;
end $$;
revoke all on function private.call_pricing_emails(text) from public, anon, authenticated;

create or replace function private.trigger_pricing_emails()
returns void language plpgsql security definer set search_path to '' as $$
begin
  if coalesce((select "on" from public.pricing_email_settings where id = 1), false) then
    perform private.call_pricing_emails('tick');
  end if;
end $$;
revoke all on function private.trigger_pricing_emails() from public, anon, authenticated;

-- select public.pricing_emails_test();   one copy of every version to the owner's own address, nobody else
create or replace function public.pricing_emails_test()
returns text language plpgsql security definer set search_path to 'public' as $$
begin
  return case when private.call_pricing_emails('test') then 'Asked for one copy of every version, to your own address only. They arrive within a minute.'
              else 'NOT sent: the ops_health address or secret is missing in the vault' end;
end $$;
revoke all on function public.pricing_emails_test() from public, anon, authenticated;

select cron.unschedule('pricing-emails') where exists (select 1 from cron.job where jobname = 'pricing-emails');
select cron.schedule('pricing-emails', '5,15,25,35,45,55 * * * *', 'select private.trigger_pricing_emails();');
