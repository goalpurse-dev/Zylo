-- Undo of 20270111100000_pricing_emails.sql. First run 20270111110000_campaign_report_pricing_rollback.sql. The records of
-- the pricing emails are deleted and unused 10% offers stop working; what was sent stays in email_sends and email_events.
-- The checkout emails, their 15% and the win-back are not touched.
select public.pricing_emails_switch(false);
select cron.unschedule('pricing-emails') where exists (select 1 from cron.job where jobname = 'pricing-emails');
drop function if exists public.pricing_emails_test();
drop function if exists private.trigger_pricing_emails();
drop function if exists private.call_pricing_emails(text);
drop function if exists public.pricing_emails_sync();
drop function if exists public.pricing_email_candidates(timestamptz);
drop function if exists public.pricing_email_stop_reason(uuid, timestamptz);
drop function if exists public.grant_pricing_offer(uuid, uuid);
drop function if exists public.had_discount_email(uuid);
drop function if exists public.pricing_email_click(uuid, int);
drop function if exists public.pricing_emails_switch(boolean);
drop table if exists public.pricing_email_sends;
drop table if exists public.pricing_email_series;
drop function if exists public.pricing_email_one_per_60_days();
drop table if exists public.pricing_email_settings;
alter table public.email_campaigns drop column if exists discount;
delete from public.checkout_offers where source = 'pricing';
alter table public.checkout_offers drop constraint if exists checkout_offers_kind;
alter table public.checkout_offers add constraint checkout_offers_source_check check (source in ('series', 'winback'));
alter table public.checkout_offers add constraint checkout_offers_billing_check check (billing in ('monthly', 'yearly'));
alter table public.checkout_offers add constraint checkout_offers_percent_check check (percent = 15);
-- in_checkout_flow() as it was in 20270109100000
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
