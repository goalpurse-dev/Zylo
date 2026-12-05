-- NIGHTMARE WHEEL jobs (owner 2026-12-05 round 5: Maestro's /nightmare-wheel runs on Fly). OWNER-ONLY: the API
-- (functions/nightmare-wheel-api) lets in only NIGHTMARE_WHEEL_ACCESS accounts; nothing is charged (costs are logged).
-- Two steps like Scary Stories / In This Town: queued_stills -> writing -> review (script + one still per scene)
-- -> queued_final (with fixes) -> rendering -> done | failed. The worker (Fly app zyvo-nightmare-wheel) claims jobs.
create table if not exists public.nw_jobs (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references auth.users(id) on delete cascade,
  status text not null default 'queued_stills'
    check (status in ('queued_stills', 'writing', 'review', 'queued_final', 'rendering', 'done', 'failed')),
  progress int not null default 0,
  params jsonb not null default '{}'::jsonb,       -- { nightmare, savior, room, length, situation, narrator }
  pick jsonb,                                      -- { nightmare, savior, spun, room }
  script jsonb,
  stills jsonb,                                    -- [{ scene, path, say }]
  sheet_path text,
  fixes jsonb,                                     -- { "<scene>": "fix" }
  video_path text,
  duration_sec numeric,
  cost jsonb not null default '{}'::jsonb,         -- { writer, fixes, narration, server, total, seconds }
  error text,
  worker text,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);
create index if not exists nw_jobs_user on public.nw_jobs (user_id, created_at desc);
create index if not exists nw_jobs_queue on public.nw_jobs (status, created_at) where status in ('queued_stills', 'queued_final');

alter table public.nw_jobs enable row level security;
drop policy if exists nw_jobs_own_read on public.nw_jobs;
create policy nw_jobs_own_read on public.nw_jobs for select using (auth.uid() = user_id);
-- writes only through the service role (API + worker)

-- the worker takes the oldest queued job (one at a time, SKIP LOCKED)
create or replace function public.nw_claim(p_worker text) returns public.nw_jobs
language plpgsql security definer set search_path = public as $$
declare j public.nw_jobs;
begin
  select * into j from public.nw_jobs
   where status in ('queued_stills', 'queued_final')
   order by created_at
   for update skip locked limit 1;
  if j.id is null then return null; end if;
  update public.nw_jobs
     set status = case when j.status = 'queued_stills' then 'writing' else 'rendering' end,
         worker = p_worker, progress = 5, updated_at = now()
   where id = j.id
  returning * into j;
  return j;
end $$;
revoke all on function public.nw_claim(text) from public, anon, authenticated;

-- a job stuck in writing / rendering for 30 min (machine died) is marked failed
create or replace function public.nw_sweep() returns int
language sql security definer set search_path = public as $$
  with s as (
    update public.nw_jobs set status = 'failed', error = coalesce(error, 'TIMEOUT: the worker stopped'), updated_at = now()
     where status in ('writing', 'rendering') and updated_at < now() - interval '30 minutes'
    returning 1)
  select count(*)::int from s;
$$;
revoke all on function public.nw_sweep() from public, anon, authenticated;

-- private bucket: the API hands out signed links
insert into storage.buckets (id, name, public) values ('nightmare-wheel', 'nightmare-wheel', false)
on conflict (id) do nothing;
