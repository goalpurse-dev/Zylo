-- CLIPPING STUDIO round 6 (owner 2026-12-09): more ways to give a Reddit Story.
-- NOT RUN: the owner runs it with the other Clipping migrations.
--  * "Use my own voice": a voiceover upload (mp3 / wav / m4a) is a new clip_uploads kind 'audio'
--  * "Write it for me": one Claude Haiku call per press, free for the user; clip_writes counts them so clipping-api
--    can cap them per account per day (REDDIT_WRITES_PER_DAY, owners unlimited) and log what each one cost

alter table public.clip_uploads drop constraint if exists clip_uploads_kind_check;
alter table public.clip_uploads add constraint clip_uploads_kind_check check (kind in ('video', 'doc', 'media', 'audio'));

create table if not exists public.clip_writes (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references auth.users(id) on delete cascade,
  mode text not null check (mode in ('story', 'ask', 'doc')),
  ok boolean not null default true,
  usd numeric(10, 6) not null default 0,
  created_at timestamptz not null default now()
);
create index if not exists clip_writes_user_day on public.clip_writes (user_id, created_at desc);
alter table public.clip_writes enable row level security;
-- written and read only by clipping-api (service role); users may read their own rows
drop policy if exists clip_writes_own_read on public.clip_writes;
create policy clip_writes_own_read on public.clip_writes for select using (auth.uid() = user_id);
