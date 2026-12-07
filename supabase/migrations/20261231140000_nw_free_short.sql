-- NIGHTMARE WHEEL free first short (owner, 2026-12-07): every existing account (made before 7 Dec 12:00 Finnish) can
-- make ONE 60 s Nightmare Wheel short for free, once per account ever, and only the first 300 in total. After that the
-- normal price. A free short that fails on our side gives the free short back (the job's claim row is removed), so the
-- account can try again; it still counts toward the 300 only while its row exists.
create table if not exists public.nw_free_shorts (
  user_id uuid primary key references auth.users(id) on delete cascade,
  job_id uuid not null,
  created_at timestamptz not null default now()
);
alter table public.nw_free_shorts enable row level security;
revoke all on table public.nw_free_shorts from public, anon, authenticated;

-- { eligible, left }: may this account make its free short now, and how many of the 300 are left
create or replace function public.nw_free_state(p_user uuid)
returns jsonb
language sql
stable
security definer
set search_path to 'public'
as $function$
  select jsonb_build_object(
    'eligible',
      (select count(*) from nw_free_shorts) < 300
      and not exists (select 1 from nw_free_shorts f where f.user_id = p_user)
      and not exists (select 1 from nw_jobs j where j.user_id = p_user and j.status <> 'failed')
      and exists (select 1 from auth.users u where u.id = p_user and u.created_at < timestamptz '2026-12-07 10:00+00'),
    'left', greatest(0, 300 - (select count(*) from nw_free_shorts)),
    'length', 60);
$function$;
revoke all on function public.nw_free_state(uuid) from public, anon, authenticated;

-- the free start: one claim at a time for everyone (so the 300 can't be passed), then the normal start at 0 credits
create or replace function public.nw_start_free(p_user uuid, p_params jsonb)
returns nw_jobs
language plpgsql
security definer
set search_path to 'public'
as $function$
declare j public.nw_jobs;
begin
  perform pg_advisory_xact_lock(hashtext('nw_free_shorts'));
  if not coalesce((public.nw_free_state(p_user)->>'eligible')::boolean, false) then
    raise exception 'FREE_NOT_AVAILABLE';
  end if;
  if coalesce((p_params->>'length')::int, 60) <> 60 then raise exception 'FREE_ONLY_60'; end if;
  j := public.nw_start(p_user, p_params || jsonb_build_object('free', true), 0);
  insert into public.nw_free_shorts (user_id, job_id) values (p_user, j.id);
  return j;
end $function$;
revoke all on function public.nw_start_free(uuid, jsonb) from public, anon, authenticated;

-- a free short that failed gives the free short back
create or replace function public.nw_free_release()
returns trigger
language plpgsql
security definer
set search_path to 'public'
as $function$
begin
  if new.status = 'failed' and old.status is distinct from 'failed' then
    delete from public.nw_free_shorts where job_id = new.id;
  end if;
  return new;
end $function$;
drop trigger if exists nw_free_release on public.nw_jobs;
create trigger nw_free_release after update of status on public.nw_jobs
  for each row execute function public.nw_free_release();
