-- NIGHTMARE WHEEL charging (owner 2026-12-06 round 7). Same credit system as Scary Stories: deduct_credits refuses a
-- short balance; the price is taken at Start (step 1); the optional "let AI fix it" round is charged at Make final;
-- a job that ends 'failed' gets everything it was charged back, once, automatically (trigger) and logged on the row.
-- Safe on live: new columns (with defaults), new functions, one trigger on nw_jobs, four tool_prices rows.

alter table public.nw_jobs
  add column if not exists credits_charged integer not null default 0,
  add column if not exists fix_credits integer not null default 0,
  add column if not exists credits_refunded integer not null default 0,
  add column if not exists refunded_at timestamptz;

-- start: charge, then queue (one running job per account, checked under the same lock)
create or replace function public.nw_start(p_user uuid, p_params jsonb, p_credits integer)
returns public.nw_jobs
language plpgsql security definer set search_path = public as $$
declare j public.nw_jobs;
begin
  if p_credits is null or p_credits < 0 then raise exception 'INVALID_CREDIT_AMOUNT'; end if;
  perform pg_advisory_xact_lock(hashtext('nw_start:' || p_user::text));
  if exists (select 1 from public.nw_jobs where user_id = p_user and status in ('queued_stills', 'writing', 'queued_final', 'rendering')) then
    raise exception 'ONE_AT_A_TIME';
  end if;
  if p_credits > 0 then perform public.deduct_credits(p_user, p_credits); end if;
  insert into public.nw_jobs (user_id, params, credits_charged) values (p_user, coalesce(p_params, '{}'::jsonb), p_credits)
  returning * into j;
  return j;
end $$;

-- the "let AI fix it" round: charged when the customer sends fixes, then the final is queued
create or replace function public.nw_final(p_job uuid, p_user uuid, p_fixes jsonb, p_credits integer)
returns public.nw_jobs
language plpgsql security definer set search_path = public as $$
declare j public.nw_jobs;
begin
  if p_credits is null or p_credits < 0 then raise exception 'INVALID_CREDIT_AMOUNT'; end if;
  select * into j from public.nw_jobs where id = p_job and user_id = p_user for update;
  if not found then raise exception 'NO_JOB'; end if;
  if j.status <> 'review' then raise exception 'NOT_IN_REVIEW'; end if;
  if p_credits > 0 then perform public.deduct_credits(p_user, p_credits); end if;
  update public.nw_jobs
     set status = 'queued_final', fixes = coalesce(p_fixes, '{}'::jsonb), progress = 0,
         fix_credits = fix_credits + p_credits, credits_charged = credits_charged + p_credits, updated_at = now()
   where id = p_job
  returning * into j;
  return j;
end $$;

-- everything charged back, once
create or replace function public.nw_refund(p_job uuid)
returns integer
language plpgsql security definer set search_path = public as $$
declare v_user uuid; v_credits integer;
begin
  update public.nw_jobs set refunded_at = now(), credits_refunded = credits_charged, updated_at = now()
   where id = p_job and refunded_at is null and credits_charged > 0
  returning user_id, credits_charged into v_user, v_credits;
  if not found then return 0; end if;
  perform public.deduct_credits(v_user, -v_credits);
  return v_credits;
end $$;

-- any way a job ends 'failed' (worker error, the 30-min sweep, by hand): refunded automatically
create or replace function public.nw_refund_on_fail()
returns trigger
language plpgsql security definer set search_path = public as $$
begin
  if new.status = 'failed' and old.status is distinct from 'failed' and new.refunded_at is null and new.credits_charged > 0 then
    perform public.nw_refund(new.id);
  end if;
  return null;
end $$;
drop trigger if exists nw_jobs_refund_on_fail on public.nw_jobs;
create trigger nw_jobs_refund_on_fail after update of status on public.nw_jobs
  for each row execute function public.nw_refund_on_fail();

revoke all on function public.nw_start(uuid, jsonb, integer) from public, anon, authenticated;
revoke all on function public.nw_final(uuid, uuid, jsonb, integer) from public, anon, authenticated;
revoke all on function public.nw_refund(uuid) from public, anon, authenticated;
revoke all on function public.nw_refund_on_fail() from public, anon, authenticated;
grant execute on function public.nw_start(uuid, jsonb, integer) to service_role;
grant execute on function public.nw_final(uuid, uuid, jsonb, integer) to service_role;
grant execute on function public.nw_refund(uuid) to service_role;

-- prices (owner 2026-12-06): 60 s 35, 90 s 45, 120 s 55; the fix round = one more story-writer call x3 (proposal)
insert into public.tool_prices (tool_key, credits_per_second, flat_credits, allowed_durations, notes) values
  ('nightmare-wheel:60', null, 35, null, 'Nightmare Wheel 60 s (owner 2026-12-06)'),
  ('nightmare-wheel:90', null, 45, null, 'Nightmare Wheel 90 s (owner 2026-12-06)'),
  ('nightmare-wheel:120', null, 55, null, 'Nightmare Wheel 120 s (owner 2026-12-06)'),
  ('nightmare-wheel:fix', null, 20, null, 'Nightmare Wheel "let AI fix it" round: one writer call ~$0.11-0.16 x3 (proposal 2026-12-06)')
on conflict (tool_key) do update set flat_credits = excluded.flat_credits, notes = excluded.notes, active = true;
