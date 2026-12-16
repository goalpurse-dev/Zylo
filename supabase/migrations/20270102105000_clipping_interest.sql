-- CLIPPING STUDIO "Notify me" (owner 2026-12-09): the streamer templates show as "Coming soon" for everyone the
-- streamer switch says no to; "Notify me" saves one row per user + template here (clipping-api `notify`). No email is
-- sent yet: the owner counts the interest. New table only; nothing else changes.
create table if not exists public.clip_interest (
  user_id uuid not null references auth.users(id) on delete cascade,
  template text not null check (template in ('find', 'clipping-cutout', 'clipping-split')),
  created_at timestamptz not null default now(),
  primary key (user_id, template)
);
alter table public.clip_interest enable row level security;
-- no policies: only the service role (clipping-api) reads or writes it
