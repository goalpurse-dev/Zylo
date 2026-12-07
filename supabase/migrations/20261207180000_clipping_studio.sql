-- CLIPPING STUDIO (owner 2026-12-07). OWNER-ONLY until the owner says it's ready: clipping-api lets in only accounts
-- CLIPPING_ACCESS allows (owner = the Blocky owner list + STUDIO_V2_TESTERS, the default | all | off).
-- Jobs run on the Fly app zyvo-clipping (one machine, stopped until clipping-api wakes it; same pattern as Nightmare
-- Wheel). Two kinds of job:
--   analyze : an upload -> the facecam box suggestion + a preview frame (free), optionally the best moments
--             (faster-whisper + one Claude Haiku call: charged tool_prices clipping:moments)
--   render  : one 1080x1920 video (charged tool_prices clipping:<15|30|60|90> at start)
--   doctext : the text of an uploaded PDF / Word / text file (free)
-- Anything charged comes back automatically, once, if the job ends 'failed' (trigger), like Nightmare Wheel.
-- Safe on live: new tables, functions, buckets and tool_prices rows only.

create table if not exists public.clip_uploads (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references auth.users(id) on delete cascade,
  path text not null,                              -- clipping/<user>/uploads/<id>/source.<ext>
  name text,
  bytes bigint,
  kind text not null default 'video' check (kind in ('video', 'doc')),
  created_at timestamptz not null default now()
);
create index if not exists clip_uploads_user on public.clip_uploads (user_id, created_at desc);
alter table public.clip_uploads enable row level security;
drop policy if exists clip_uploads_own_read on public.clip_uploads;
create policy clip_uploads_own_read on public.clip_uploads for select using (auth.uid() = user_id);

create table if not exists public.clip_jobs (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references auth.users(id) on delete cascade,
  kind text not null check (kind in ('analyze', 'render', 'doctext')),
  status text not null default 'queued' check (status in ('queued', 'running', 'done', 'failed')),
  progress int not null default 0,
  step text,
  params jsonb not null default '{}'::jsonb,
  result jsonb,                                    -- analyze: { width, height, duration, box, faceSeen, moments }; render: { seconds, steps, gameplay }; doctext: { text }
  preview_path text,
  video_path text,
  watermark boolean not null default false,        -- never-paid accounts: the small top-left Zyvo badge (same as Scary Stories' free episode)
  cost jsonb not null default '{}'::jsonb,         -- { machineSeconds, machineUsd, haikuUsd, total } (internal, never sent to the page)
  error text,
  worker text,
  credits_charged integer not null default 0,
  credits_refunded integer not null default 0,
  refunded_at timestamptz,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);
create index if not exists clip_jobs_user on public.clip_jobs (user_id, created_at desc);
create index if not exists clip_jobs_queue on public.clip_jobs (status, created_at) where status = 'queued';
alter table public.clip_jobs enable row level security;
drop policy if exists clip_jobs_own_read on public.clip_jobs;
create policy clip_jobs_own_read on public.clip_jobs for select using (auth.uid() = user_id);
-- writes only through the service role (API + worker)

-- has this account ever paid? (the same rule as scary_free_status: no plan, no subscription, no bought credits ever)
create or replace function public.clip_never_paid(p_user uuid) returns boolean
language plpgsql stable security definer set search_path = public as $$
declare v_plan text; v_sub text;
begin
  select coalesce(plan_code, 'free'), stripe_subscription_id into v_plan, v_sub from public.profiles where id = p_user;
  if not found then return true; end if;
  if v_plan <> 'free' or v_sub is not null then return false; end if;
  if exists (select 1 from public.credit_grants where user_id = p_user
             and reason in ('plan_renewal', 'plan_upgrade', 'subscription_create', 'annual_monthly_topup', 'topup', 'invoice_failed')) then
    return false;
  end if;
  return true;
end $$;

-- start a job: at most 6 open jobs per account (a stream's moments render side by side in the queue), charge, queue
create or replace function public.clip_start(p_user uuid, p_kind text, p_params jsonb, p_credits integer, p_watermark boolean default false)
returns public.clip_jobs
language plpgsql security definer set search_path = public as $$
declare j public.clip_jobs;
begin
  if p_credits is null or p_credits < 0 then raise exception 'INVALID_CREDIT_AMOUNT'; end if;
  perform pg_advisory_xact_lock(hashtext('clip_start:' || p_user::text));
  if (select count(*) from public.clip_jobs where user_id = p_user and status in ('queued', 'running')) >= 6 then
    raise exception 'ONE_AT_A_TIME';
  end if;
  if p_credits > 0 then perform public.deduct_credits(p_user, p_credits); end if;
  insert into public.clip_jobs (user_id, kind, params, credits_charged, watermark)
  values (p_user, p_kind, coalesce(p_params, '{}'::jsonb), p_credits, coalesce(p_watermark, false))
  returning * into j;
  return j;
end $$;

-- the worker takes the oldest queued job (one at a time, SKIP LOCKED)
create or replace function public.clip_claim(p_worker text) returns public.clip_jobs
language plpgsql security definer set search_path = public as $$
declare j public.clip_jobs;
begin
  select * into j from public.clip_jobs where status = 'queued' order by created_at for update skip locked limit 1;
  if j.id is null then return null; end if;
  update public.clip_jobs set status = 'running', worker = p_worker, progress = 5, updated_at = now() where id = j.id returning * into j;
  return j;
end $$;

-- a job stuck running for 30 min (machine died) is failed (and so refunded)
create or replace function public.clip_sweep() returns int
language sql security definer set search_path = public as $$
  with s as (
    update public.clip_jobs set status = 'failed', error = coalesce(error, 'TIMEOUT: the worker stopped'), updated_at = now()
     where status = 'running' and updated_at < now() - interval '30 minutes'
    returning 1)
  select count(*)::int from s;
$$;

create or replace function public.clip_refund(p_job uuid) returns integer
language plpgsql security definer set search_path = public as $$
declare v_user uuid; v_credits integer;
begin
  update public.clip_jobs set refunded_at = now(), credits_refunded = credits_charged, updated_at = now()
   where id = p_job and refunded_at is null and credits_charged > 0
  returning user_id, credits_charged into v_user, v_credits;
  if not found then return 0; end if;
  perform public.deduct_credits(v_user, -v_credits);
  return v_credits;
end $$;

create or replace function public.clip_refund_on_fail() returns trigger
language plpgsql security definer set search_path = public as $$
begin
  if new.status = 'failed' and old.status is distinct from 'failed' and new.refunded_at is null and new.credits_charged > 0 then
    perform public.clip_refund(new.id);
  end if;
  return null;
end $$;
drop trigger if exists clip_jobs_refund_on_fail on public.clip_jobs;
create trigger clip_jobs_refund_on_fail after update of status on public.clip_jobs
  for each row execute function public.clip_refund_on_fail();

revoke all on function public.clip_never_paid(uuid) from public, anon, authenticated;
revoke all on function public.clip_start(uuid, text, jsonb, integer, boolean) from public, anon, authenticated;
revoke all on function public.clip_claim(text) from public, anon, authenticated;
revoke all on function public.clip_sweep() from public, anon, authenticated;
revoke all on function public.clip_refund(uuid) from public, anon, authenticated;
revoke all on function public.clip_refund_on_fail() from public, anon, authenticated;
grant execute on function public.clip_never_paid(uuid) to service_role;
grant execute on function public.clip_start(uuid, text, jsonb, integer, boolean) to service_role;
grant execute on function public.clip_claim(text) to service_role;
grant execute on function public.clip_sweep() to service_role;
grant execute on function public.clip_refund(uuid) to service_role;

-- private buckets: uploads + outputs (signed links only), and the gameplay library (the worker downloads + caches)
insert into storage.buckets (id, name, public, file_size_limit) values ('clipping', 'clipping', false, 1073741824)
on conflict (id) do update set file_size_limit = excluded.file_size_limit;
insert into storage.buckets (id, name, public) values ('clipping-gameplay', 'clipping-gameplay', false)
on conflict (id) do nothing;

-- PRICES: the 2026-12-07 PROPOSAL (3x the estimated Fly cost, rounded up; worst case = Streamer Cutout) (docs/clipping-studio.md "Prices"), waiting for the owner's OK before this runs.
-- Change the numbers here if the owner picks others (the page and Maestro read them from this table).
insert into public.tool_prices (tool_key, credits_per_second, flat_credits, allowed_durations, notes) values
  ('clipping:15', null, 2, null, 'Clipping Studio 15 s video (proposal 2026-12-07)'),
  ('clipping:30', null, 3, null, 'Clipping Studio 30 s video (proposal 2026-12-07)'),
  ('clipping:60', null, 4, null, 'Clipping Studio 60 s video (proposal 2026-12-07)'),
  ('clipping:90', null, 5, null, 'Clipping Studio 90 s video (proposal 2026-12-07)'),
  ('clipping:moments', null, 5, null, 'Clipping Studio "Find best moments" on a long upload (proposal 2026-12-07)')
on conflict (tool_key) do update set flat_credits = excluded.flat_credits, notes = excluded.notes, active = true;
