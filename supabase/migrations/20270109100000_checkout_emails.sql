-- The unfinished-checkout emails, second round (owner, 2026-12-22): one series per person per 30 days (was: one ever),
-- versions, the personal 15%, "is in the checkout flow", and the one-time win-back of 25 December 2026.
-- Sends nothing by itself: the switch stays OFF and the win-back is not scheduled (schedule_checkout_winback() does that).
-- Rollback: supabase/rollbacks/20270109100000_checkout_emails_rollback.sql

-- ---------- 1. the series ----------
alter table public.checkout_reminders drop constraint if exists checkout_reminders_user_id_key;
alter table public.checkout_reminders add column if not exists shown_currency text;               -- what checkout showed the price in
alter table public.checkout_reminders add column if not exists paypal boolean not null default false; -- PayPal was on their checkout
alter table public.checkout_reminder_sends add column if not exists version text;                 -- reminder / payment_failed / value / plain / offer
create index if not exists checkout_reminders_user on public.checkout_reminders (user_id, opened_at desc);

-- One series per person per 30 days, held here so that two runs at once can't make two: the second insert is dropped.
create or replace function public.checkout_reminders_one_per_30_days()
returns trigger language plpgsql security definer set search_path to 'public' as $$
begin
  perform pg_advisory_xact_lock(hashtextextended('checkout_series:' || new.user_id::text, 0));
  if exists (select 1 from checkout_reminders where user_id = new.user_id and opened_at > new.opened_at - interval '30 days') then
    return null;
  end if;
  return new;
end $$;
revoke all on function public.checkout_reminders_one_per_30_days() from public, anon, authenticated;
drop trigger if exists checkout_reminders_one_per_30_days on public.checkout_reminders;
create trigger checkout_reminders_one_per_30_days before insert on public.checkout_reminders
  for each row execute function public.checkout_reminders_one_per_30_days();

-- Room for 15 to 70 new checkouts a day, up to 3 emails each. Still small numbers per 10 minutes.
update public.checkout_reminder_settings set daily_cap = 250, per_tick = 10 where id = 1;

-- The switch. Every "on" starts the clock again: only checkouts opened after that moment, never the ones before.
create or replace function public.checkout_emails_switch(p_on boolean)
returns text language plpgsql security definer set search_path to 'public' as $$
declare s checkout_reminder_settings%rowtype;
begin
  update checkout_reminder_settings
     set starts_at = case when p_on and not "on" then now() else starts_at end, "on" = p_on, updated_at = now()
   where id = 1 returning * into s;
  return case when s."on" then 'ON: checkouts opened after ' || to_char(s.starts_at at time zone 'Europe/Helsinki', 'DD Mon YYYY HH24:MI') || ' (Helsinki) get the emails'
              else 'OFF: nothing is sent' end;
end $$;
revoke all on function public.checkout_emails_switch(boolean) from public, anon, authenticated;
grant execute on function public.checkout_emails_switch(boolean) to service_role;

-- ---------- 2. the personal 15% ----------
create table if not exists public.checkout_offers (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references auth.users(id) on delete cascade,
  source text not null check (source in ('series', 'winback')),
  source_id uuid,                    -- the checkout_reminders or checkout_winback row
  plan_id text not null,
  billing text not null check (billing in ('monthly', 'yearly')),
  percent int not null default 15 check (percent = 15),
  granted_at timestamptz not null default now(),
  expires_at timestamptz not null,
  stripe_promo text,                 -- made at their first click: locked to their Stripe customer, one redemption
  stripe_customer text
);
create index if not exists checkout_offers_user on public.checkout_offers (user_id, granted_at desc);
alter table public.checkout_offers enable row level security; -- no policies: the service role only
revoke all on table public.checkout_offers from public, anon, authenticated;

-- Gives one person the 15% for one plan and interval, for 48 hours. No row when they had one in the last 30 days,
-- whichever email it came from.
create or replace function public.grant_checkout_offer(p_user uuid, p_source text, p_source_id uuid, p_plan text, p_billing text)
returns setof public.checkout_offers language plpgsql security definer set search_path to 'public' as $$
begin
  perform pg_advisory_xact_lock(hashtextextended('checkout_offer:' || p_user::text, 0));
  if exists (select 1 from checkout_offers where user_id = p_user and granted_at > now() - interval '30 days') then
    return;
  end if;
  return query insert into checkout_offers (user_id, source, source_id, plan_id, billing, expires_at)
    values (p_user, p_source, p_source_id, p_plan, p_billing, now() + interval '48 hours') returning *;
end $$;
revoke all on function public.grant_checkout_offer(uuid, text, uuid, text, text) from public, anon, authenticated;
grant execute on function public.grant_checkout_offer(uuid, text, uuid, text, text) to service_role;

-- ---------- 3. the win-back (campaign checkout_winback1, sent by campaign-sender) ----------
create table if not exists public.checkout_winback (
  id uuid primary key default gen_random_uuid(),   -- also the token in the button's address
  user_id uuid not null unique references auth.users(id) on delete cascade,
  plan_id text not null,
  billing text not null,
  amount int not null,
  currency text not null,
  shown_currency text,
  opened_at timestamptz not null,                  -- the last checkout they opened
  created_at timestamptz not null default now(),
  clicked_at timestamptz
);
alter table public.checkout_winback enable row level security;
revoke all on table public.checkout_winback from public, anon, authenticated;

create or replace function public.checkout_winback_click(p_token uuid)
returns void language sql security definer set search_path to 'public' as $$
  update checkout_winback w set clicked_at = now()
   where w.id = p_token and w.clicked_at is null
     and exists (select 1 from email_campaign_queue q where q.campaign = 'checkout_winback1' and q.profile_id = w.user_id and q.status = 'sent');
$$;
revoke all on function public.checkout_winback_click(uuid) from public;
grant execute on function public.checkout_winback_click(uuid) to anon, authenticated, service_role;

-- The list, written by the checkout-reminders function (action winback_fill) half an hour before the start. Only while
-- the campaign is approved and nothing has gone out; a second fill replaces the first. Spread over the first 3 hours.
create or replace function public.fill_checkout_winback(p_rows jsonb)
returns int language plpgsql security definer set search_path to 'public' as $$
declare c email_campaigns%rowtype; v_n int;
begin
  select * into c from email_campaigns where id = 'checkout_winback1' for update;
  if c.id is null or c.status <> 'approved' or now() >= c.starts_at then return -1; end if;
  if exists (select 1 from email_campaign_queue where campaign = c.id and status <> 'queued') then return -1; end if;
  delete from email_campaign_queue where campaign = c.id;
  delete from checkout_winback where user_id is not null; -- (the API refuses a delete without a where)
  insert into checkout_winback (user_id, plan_id, billing, amount, currency, shown_currency, opened_at)
    select r.user_id, r.plan_id, r.billing, r.amount, r.currency, r.shown_currency, r.opened_at
      from jsonb_to_recordset(p_rows) r(user_id uuid, email text, plan_id text, billing text, amount int, currency text, shown_currency text, opened_at timestamptz)
    on conflict (user_id) do nothing;
  with o as (
    select r.user_id, lower(btrim(r.email)) as email, row_number() over (order by r.opened_at desc) - 1 as rn, count(*) over () as total
      from jsonb_to_recordset(p_rows) r(user_id uuid, email text, opened_at timestamptz)
  )
  insert into email_campaign_queue (campaign, profile_id, email, send_after)
    select c.id, user_id, email, c.starts_at + interval '3 hours' * (rn::numeric / greatest(total, 1)) from o
    on conflict do nothing;
  select count(*) into v_n from email_campaign_queue where campaign = c.id;
  update email_campaigns set planned = v_n where id = c.id;
  return v_n;
end $$;
revoke all on function public.fill_checkout_winback(jsonb) from public, anon, authenticated;
grant execute on function public.fill_checkout_winback(jsonb) to service_role;

-- The timer: asks for the list at 17:20, 17:35 and 17:50 Helsinki on 25 Dec 2026, then removes itself. In any other year
-- it only removes itself.
create or replace function private.trigger_checkout_winback_fill()
returns void language plpgsql security definer set search_path to '' as $$
declare secret text; fn_url text;
begin
  if now() < timestamptz '2026-12-25 15:00+00' then return; end if;
  if now() < timestamptz '2026-12-25 16:00+00' and exists (select 1 from public.email_campaigns where id = 'checkout_winback1' and status = 'approved') then
    select decrypted_secret into secret from vault.decrypted_secrets where name = 'ops_health_secret' limit 1;
    select decrypted_secret into fn_url from vault.decrypted_secrets where name = 'ops_health_url' limit 1;
    if secret is not null and fn_url ~ '/ops-health$' then
      perform net.http_post(
        url := regexp_replace(fn_url, '/ops-health$', '/checkout-reminders'),
        headers := jsonb_build_object('Content-Type', 'application/json', 'x-ops-secret', secret),
        body := jsonb_build_object('action', 'winback_fill'),
        timeout_milliseconds := 120000);
    end if;
  end if;
  if now() >= timestamptz '2026-12-25 15:45+00' then
    perform cron.unschedule(jobid) from cron.job where jobname = 'checkout-winback-fill';
  end if;
end $$;
revoke all on function private.trigger_checkout_winback_fill() from public, anon, authenticated;

-- The owner's two commands (SQL editor).
create or replace function public.schedule_checkout_winback()
returns text language plpgsql security definer set search_path to 'public' as $$
begin
  if now() >= timestamptz '2026-12-25 15:15+00' then return 'NOT scheduled: it is too late for 25 December 2026, 18:00'; end if;
  if exists (select 1 from email_campaign_queue where campaign = 'checkout_winback1' and status <> 'queued') then return 'NOT scheduled: it has already been sent'; end if;
  insert into email_campaigns (id, status, planned, starts_at, ends_at)
    values ('checkout_winback1', 'approved', 0, timestamptz '2026-12-25 16:00+00', timestamptz '2026-12-25 20:00+00')
    on conflict (id) do update set status = 'approved', starts_at = excluded.starts_at, ends_at = excluded.ends_at, planned = 0,
      stop_reason = null, finished_at = null, followup_report_at = null;
  perform cron.unschedule(jobid) from cron.job where jobname = 'checkout-winback-fill';
  perform cron.schedule('checkout-winback-fill', '20,35,50 15 25 12 *', 'select private.trigger_checkout_winback_fill();');
  return 'Scheduled: Fri 25 Dec 2026, 18:00 to about 21:00 Helsinki. Cancel: select public.cancel_checkout_winback();';
end $$;
revoke all on function public.schedule_checkout_winback() from public, anon, authenticated;

create or replace function public.cancel_checkout_winback()
returns text language plpgsql security definer set search_path to 'public' as $$
declare v_sent int;
begin
  perform cron.unschedule(jobid) from cron.job where jobname = 'checkout-winback-fill';
  update email_campaigns set status = 'stopped', stop_reason = 'cancelled by the owner', finished_at = now()
   where id = 'checkout_winback1' and status in ('waiting', 'approved', 'sending');
  select count(*) into v_sent from email_campaign_queue where campaign = 'checkout_winback1' and status in ('sent', 'sending');
  if v_sent = 0 then
    delete from email_campaign_queue where campaign = 'checkout_winback1' and status = 'queued';
    delete from checkout_winback where user_id is not null;
  else
    update email_campaign_queue set status = 'skipped', reason = 'cancelled' where campaign = 'checkout_winback1' and status = 'queued';
  end if;
  return 'Cancelled. Already sent: ' || v_sent;
end $$;
revoke all on function public.cancel_checkout_winback() from public, anon, authenticated;

-- ---------- 4. "is this person in the checkout flow?" ----------
-- The one shared check: every other email about plans or prices asks it first and waits while it is true.
-- True while: a series is running (or a checkout of the last 2 hours is about to start one), a 15% of theirs is still
-- valid, or the win-back is waiting to reach them. JS: inCheckoutFlow() in _shared/checkoutPeople.js.
create or replace function public.in_checkout_flow(p_user uuid)
returns boolean language sql stable security definer set search_path to 'public' as $$
  select
    (coalesce((select "on" from checkout_reminder_settings where id = 1), false) and (
      exists (select 1 from checkout_reminders where user_id = p_user and stopped_at is null)
      or exists (select 1 from funnel_events o where o.user_id = p_user and o.event = 'checkout_opened' and o.created_at > now() - interval '2 hours'
                  and coalesce(o.props->>'kind', 'subscription') = 'subscription'
                  and not exists (select 1 from funnel_events p where p.user_id = p_user and p.event = 'checkout_paid' and p.created_at >= o.created_at)
                  and not exists (select 1 from checkout_reminders r where r.user_id = p_user and r.opened_at > now() - interval '30 days'))))
    or exists (select 1 from checkout_offers f where f.user_id = p_user and f.expires_at > now()
                and not exists (select 1 from funnel_events p where p.user_id = p_user and p.event = 'checkout_paid' and p.created_at >= f.granted_at))
    or exists (select 1 from email_campaign_queue q join email_campaigns c on c.id = q.campaign
                where q.campaign = 'checkout_winback1' and q.profile_id = p_user and q.status in ('queued', 'sending') and c.status in ('approved', 'sending'));
$$;
revoke all on function public.in_checkout_flow(uuid) from public, anon, authenticated;
grant execute on function public.in_checkout_flow(uuid) to service_role;
