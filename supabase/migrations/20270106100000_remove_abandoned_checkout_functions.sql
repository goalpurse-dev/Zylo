-- 2026-12-21 (owner): remove the old abandoned-checkout email system, step A.
-- The function abandoned-checkout-processor last emailed on 2026-08-24 and is deleted from the code.
-- This drops its SQL helpers, its timer (if one was ever registered) and its two vault secrets.
-- The tables abandoned_checkouts / _sessions / _events stay until the owner has checked in Stripe
-- that nothing posts to the old Vercel route any more (step B, separate migration).
-- Not touched: checkout-reminders (the new system) and its tables.
--
-- Undo: supabase/rollbacks/20270106100000_remove_abandoned_checkout_functions_rollback.sql
-- (needs the function definitions saved by the owner's step-0 query before this runs).

do $$
declare j record;
begin
  for j in select jobid from cron.job
           where jobname ilike '%abandoned%' or command ilike '%abandoned_checkout%'
  loop
    perform cron.unschedule(j.jobid);
  end loop;
end $$;

drop function if exists private.trigger_abandoned_checkout_processor();
drop function if exists public.claim_due_abandoned_checkouts(integer);
drop function if exists public.release_abandoned_checkout_claim(uuid);
drop function if exists public.attach_abandoned_checkout_session(uuid, text, text, timestamp with time zone, text);
drop function if exists public.create_abandoned_checkout_attempt(uuid, text, text, text, text, text, text, text, text, text, integer, text, timestamp with time zone);
drop function if exists public.find_abandoned_checkout_by_stripe_session(text);

delete from vault.secrets
 where name in ('abandoned_checkout_processor_url', 'abandoned_checkout_processor_secret');
