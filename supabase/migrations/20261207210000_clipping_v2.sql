-- CLIPPING STUDIO v2 (owner 2026-12-07; runs AFTER 20261207180000_clipping_studio.sql). Still owner-only (CLIPPING_ACCESS).
--   find   : the AI clip finder on an upload or a Twitch / Kick / Drive / Dropbox link -> a folder of ranked clips
--            (5 credits per started 30 min searched; the FIRST search of a never-paid account is free on up to 30 min,
--            with the small Zyvo badge, and at most CLIP_FREE_FINDS_PER_DAY free searches per day across ALL users)
--   export : an editor export of one clip (the edit spec), priced like a video of that length (2 / 3 / 4 / 5 credits)
-- Safe on live: new columns / functions, wider checks, price notes.

alter table public.clip_jobs drop constraint if exists clip_jobs_kind_check;
alter table public.clip_jobs add constraint clip_jobs_kind_check check (kind in ('analyze', 'render', 'doctext', 'find', 'export'));
alter table public.clip_jobs add column if not exists free boolean not null default false;
alter table public.clip_jobs add column if not exists notified_at timestamptz;
create index if not exists clip_jobs_free_day on public.clip_jobs (created_at) where free;
create index if not exists clip_jobs_user_kind on public.clip_jobs (user_id, kind, created_at desc);

alter table public.clip_uploads drop constraint if exists clip_uploads_kind_check;
alter table public.clip_uploads add constraint clip_uploads_kind_check check (kind in ('video', 'doc', 'media'));

-- can this account's next search be the free one? 'ok' | 'PAID' (has paid: no free try) | 'FREE_USED' | 'FREE_FULL' (today's cap)
create or replace function public.clip_free_find_status(p_user uuid, p_cap integer) returns text
language plpgsql stable security definer set search_path = public as $$
begin
  if not public.clip_never_paid(p_user) then return 'PAID'; end if;
  if exists (select 1 from public.clip_jobs where user_id = p_user and kind = 'find' and free) then return 'FREE_USED'; end if;
  if (select count(*) from public.clip_jobs where free and created_at >= date_trunc('day', now())) >= greatest(0, coalesce(p_cap, 100)) then
    return 'FREE_FULL';
  end if;
  return 'ok';
end $$;

-- start a search: free (checked again under a global lock, so the daily cap holds) or charged
create or replace function public.clip_start_find(p_user uuid, p_params jsonb, p_credits integer, p_free boolean, p_cap integer, p_watermark boolean)
returns public.clip_jobs
language plpgsql security definer set search_path = public as $$
declare j public.clip_jobs; v text;
begin
  if p_credits is null or p_credits < 0 then raise exception 'INVALID_CREDIT_AMOUNT'; end if;
  perform pg_advisory_xact_lock(hashtext('clip_start:' || p_user::text));
  if (select count(*) from public.clip_jobs where user_id = p_user and status in ('queued', 'running')) >= 6 then
    raise exception 'ONE_AT_A_TIME';
  end if;
  if p_free then
    perform pg_advisory_xact_lock(hashtext('clip_free_find'));
    v := public.clip_free_find_status(p_user, p_cap);
    if v <> 'ok' then raise exception 'FREE_%', v; end if;
    insert into public.clip_jobs (user_id, kind, params, credits_charged, watermark, free)
    values (p_user, 'find', coalesce(p_params, '{}'::jsonb), 0, true, true) returning * into j;
    return j;
  end if;
  if p_credits > 0 then perform public.deduct_credits(p_user, p_credits); end if;
  insert into public.clip_jobs (user_id, kind, params, credits_charged, watermark)
  values (p_user, 'find', coalesce(p_params, '{}'::jsonb), p_credits, coalesce(p_watermark, false)) returning * into j;
  return j;
end $$;

-- a search of a long VOD can run a while: running jobs are failed (and refunded) after 30 min WITHOUT AN UPDATE
-- (the worker updates progress after every step and every clip)
create or replace function public.clip_sweep() returns int
language sql security definer set search_path = public as $$
  with s as (
    update public.clip_jobs set status = 'failed', error = coalesce(error, 'TIMEOUT: the worker stopped'), updated_at = now()
     where status = 'running' and updated_at < now() - interval '30 minutes'
    returning 1)
  select count(*)::int from s;
$$;

revoke all on function public.clip_free_find_status(uuid, integer) from public, anon, authenticated;
revoke all on function public.clip_start_find(uuid, jsonb, integer, boolean, integer, boolean) from public, anon, authenticated;
grant execute on function public.clip_free_find_status(uuid, integer) to service_role;
grant execute on function public.clip_start_find(uuid, jsonb, integer, boolean, integer, boolean) to service_role;

-- prices: OWNER OK 2026-12-07 (2 / 3 / 4 / 5 for 15 / 30 / 60 / 90 s; exports use the same rows by output length);
-- the clip finder: 5 credits per STARTED 30 min of searched stream (clipping:moments = the per-30-min price)
insert into public.tool_prices (tool_key, credits_per_second, flat_credits, allowed_durations, notes) values
  ('clipping:15', null, 2, null, 'Clipping Studio 15 s video / export (owner OK 2026-12-07)'),
  ('clipping:30', null, 3, null, 'Clipping Studio 30 s video / export (owner OK 2026-12-07)'),
  ('clipping:60', null, 4, null, 'Clipping Studio 60 s video / export (owner OK 2026-12-07)'),
  ('clipping:90', null, 5, null, 'Clipping Studio 90 s video / export (owner OK 2026-12-07)'),
  ('clipping:moments', null, 5, null, 'Clipping Studio AI clip finder: credits per STARTED 30 min searched (owner OK 2026-12-07)')
on conflict (tool_key) do update set flat_credits = excluded.flat_credits, notes = excluded.notes, active = true;

-- media for the editor (logos, b-roll pictures) can be pictures
update storage.buckets set allowed_mime_types = null where id = 'clipping';
