-- Undo of 20270109100000_checkout_emails.sql. First switch the emails off, cancel the win-back and deploy the previous
-- checkout-reminders, campaign-sender and create-checkout-session. Unused 15% offers stop working. The records of which
-- offer went to whom are deleted; the emails already sent stay in email_sends and email_events.
select public.checkout_emails_switch(false);
select public.cancel_checkout_winback();
drop function if exists public.in_checkout_flow(uuid);
drop function if exists public.schedule_checkout_winback();
drop function if exists public.cancel_checkout_winback();
drop function if exists private.trigger_checkout_winback_fill();
drop function if exists public.fill_checkout_winback(jsonb);
drop function if exists public.checkout_winback_click(uuid);
drop table if exists public.checkout_winback;
drop function if exists public.grant_checkout_offer(uuid, text, uuid, text, text);
drop table if exists public.checkout_offers;
drop function if exists public.checkout_emails_switch(boolean);
update public.checkout_reminder_settings set daily_cap = 40, per_tick = 5 where id = 1;
drop trigger if exists checkout_reminders_one_per_30_days on public.checkout_reminders;
drop function if exists public.checkout_reminders_one_per_30_days();
drop index if exists public.checkout_reminders_user;
alter table public.checkout_reminder_sends drop column if exists version;
alter table public.checkout_reminders drop column if exists paypal;
alter table public.checkout_reminders drop column if exists shown_currency;
-- back to one series per person, ever: keep each person's newest
delete from public.checkout_reminders a using public.checkout_reminders b where a.user_id = b.user_id and (a.opened_at, a.id) < (b.opened_at, b.id);
alter table public.checkout_reminders add constraint checkout_reminders_user_id_key unique (user_id);
