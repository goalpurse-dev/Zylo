-- The creator hub for new sign-ups (owner, 2026-12-24, step 13): hub -> template -> settings -> preview and pay.
-- Changes nothing by itself: the switch is OFF, and today's flow (the wheel) stays exactly as it is until
--   select public.hub_switch(true);      the hub, for accounts made from that moment on
--   select public.hub_switch(false);     today's flow again, for everyone, at once
--   select public.hub_set_daily_usd(10); the most all previews together may cost in a day (starts at 5 dollars)
--   select public.hub_tester('you@example.com');   the hub for one of your own accounts while the switch is off
--   select public.hub_reset('you@example.com');    that tester account may start over (testers only)
--   select * from public.hub_report();   every step per template, next to the 3 weeks before the switch
-- What is kept: hub_settings (the switch), hub_videos (one row per person and template: the settings, the preview, the
-- finished video), hub_preview_costs (one row per preview attempt: what it cost). Everything goes through the hub-api
-- function and the three render workers. A video someone paid for is finished also while the switch is off.
-- Rollback: supabase/rollbacks/20270112100000_creator_hub_rollback.sql

-- ---------- 1. tables ----------
create table if not exists public.hub_settings (
  id int primary key default 1 check (id = 1),
  "on" boolean not null default false,
  starts_at timestamptz,                         -- accounts made from here on (set by every "on")
  daily_usd numeric not null default 5 check (daily_usd between 0 and 100),
  alerted_on date,                               -- the day the 80% email was asked for
  testers uuid[] not null default '{}',
  updated_at timestamptz not null default now()
);
insert into public.hub_settings (id) values (1) on conflict (id) do nothing;
alter table public.hub_settings enable row level security; -- no policies: the service role only
revoke all on table public.hub_settings from public, anon, authenticated;

create table if not exists public.hub_videos (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references auth.users(id) on delete cascade,
  template text not null check (template in ('scary-stories', 'nightmare-wheel', 'clipping-reddit', 'in-this-town')),
  settings jsonb not null default '{}',          -- what the page shows
  job jsonb not null default '{}',               -- the checked settings the video is made with (_shared/hub/settings.js)
  price_key text not null,                       -- the tool_prices row of the full video
  -- the free 5 seconds
  preview text not null default 'none' check (preview in ('none', 'queued', 'working', 'ready', 'failed')),
  attempts smallint not null default 0 check (attempts between 0 and 2),
  preview_path text,
  saved jsonb not null default '{}',             -- what the full video must start with: the opening / the two picks / the gameplay clip
  preview_error text,
  preview_at timestamptz,
  worker text,
  -- the full video
  wanted_at timestamptz,                         -- pressed "Pay and finish my video": finish it as soon as the payment is in
  wanted_plan text,
  finish text not null default 'none' check (finish in ('none', 'starting', 'making', 'done', 'failed')),
  finish_table text check (finish_table is null or finish_table in ('scary_runs', 'nw_jobs', 'clip_jobs', 'blocky_worlds_runs')),
  finish_id uuid,
  price int,                                     -- the credits it took
  step jsonb not null default '{}',              -- In This Town: how far the writing is (the idea, the script)
  next_try_at timestamptz,
  tries smallint not null default 0,
  finish_error text,
  finished_at timestamptz,
  told_at timestamptz,                           -- the "it failed, your credits are back" email
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  unique (user_id, template)
);
-- ONE free preview per account, whatever two tabs do: only one row of an account can ever have an attempt
create unique index if not exists hub_one_preview on public.hub_videos (user_id) where attempts > 0;
create index if not exists hub_videos_queue on public.hub_videos (template, preview_at) where preview in ('queued', 'working');
create index if not exists hub_videos_wanted on public.hub_videos (wanted_at) where wanted_at is not null and finish in ('none', 'starting', 'making');
create unique index if not exists hub_videos_finish on public.hub_videos (finish_table, finish_id) where finish_id is not null;
alter table public.hub_videos enable row level security;
revoke all on table public.hub_videos from public, anon, authenticated;

create table if not exists public.hub_preview_costs (
  id bigserial primary key,
  video_id uuid references public.hub_videos(id) on delete set null, -- the money stays counted
  template text not null,
  attempt smallint not null,
  reserved_usd numeric not null,
  usd numeric,                                   -- what it really cost, when it is done
  ok boolean,
  seconds numeric,                               -- from the button to the finished preview
  started_at timestamptz not null default now(),
  done_at timestamptz
);
create index if not exists hub_preview_costs_day on public.hub_preview_costs (started_at);
alter table public.hub_preview_costs enable row level security;
revoke all on table public.hub_preview_costs from public, anon, authenticated;
grant all on table public.hub_settings, public.hub_videos, public.hub_preview_costs to service_role;
grant usage, select on sequence public.hub_preview_costs_id_seq to service_role;

-- the previews' files: private, hub-api hands out short-lived links
insert into storage.buckets (id, name, public) values ('creator-hub', 'creator-hub', false) on conflict (id) do nothing;

-- ---------- 2. the switch, and who ----------
create or replace function public.hub_switch(p_on boolean)
returns text language plpgsql security definer set search_path to 'public' as $$
declare s hub_settings%rowtype;
begin
  update hub_settings
     set starts_at = case when p_on and not "on" then now() else starts_at end, "on" = p_on, updated_at = now()
   where id = 1 returning * into s;
  return case when s."on" then 'ON: accounts made after ' || to_char(s.starts_at at time zone 'Europe/Helsinki', 'DD Mon YYYY HH24:MI') || ' (Helsinki) get the creator hub'
              else 'OFF: everyone gets today''s flow. Videos already paid for are still finished' end;
end $$;

create or replace function public.hub_set_daily_usd(p_usd numeric)
returns text language plpgsql security definer set search_path to 'public' as $$
begin
  update hub_settings set daily_usd = p_usd, alerted_on = null, updated_at = now() where id = 1;
  return 'All previews together may cost $' || p_usd || ' a day';
end $$;

create or replace function public.hub_tester(p_email text, p_on boolean default true)
returns text language plpgsql security definer set search_path to 'public' as $$
declare v uuid;
begin
  select id into v from profiles where lower(email) = lower(btrim(p_email)) limit 1;
  if v is null then return 'No account has that address'; end if;
  update hub_settings set testers = case when p_on then array_append(array_remove(testers, v), v) else array_remove(testers, v) end, updated_at = now() where id = 1;
  return case when p_on then 'That account sees the hub, also while the switch is off' else 'That account is no tester any more' end;
end $$;

create or replace function public.hub_reset(p_email text)
returns text language plpgsql security definer set search_path to 'public' as $$
declare v uuid;
begin
  select id into v from profiles where lower(email) = lower(btrim(p_email)) limit 1;
  if v is null or not exists (select 1 from hub_settings where id = 1 and v = any (testers)) then return 'Not a tester: nothing changed'; end if;
  delete from hub_videos where user_id = v;
  delete from wheel_spins where user_id = v and source = 'hub';
  return 'That tester can start over';
end $$;

/* is the hub this account's first page? */
create or replace function public.hub_for(p_user uuid)
returns boolean language sql stable security definer set search_path to 'public' as $$
  select coalesce((select p_user = any (s.testers)
      or (s."on" and s.starts_at is not null and exists (select 1 from profiles p where p.id = p_user and p.created_at >= s.starts_at))
    from hub_settings s where s.id = 1), false);
$$;

-- What the site asks after the onboarding questions. has: this account has a hub video (its page stays open, whatever the switch says).
create or replace function public.hub_status()
returns jsonb language sql stable security definer set search_path to 'public' as $$
  select jsonb_build_object('open', auth.uid() is not null and hub_for(auth.uid()),
                            'has', exists (select 1 from hub_videos where user_id = auth.uid() and (attempts > 0 or wanted_at is not null)));
$$;
revoke all on function public.hub_status() from public, anon;
grant execute on function public.hub_status() to authenticated, service_role;

-- The hub replaces the welcome spin: an account that has the hub (or used its preview) can't also earn that spin. Every
-- other spin (levels, gifts) and everyone else's spins and prizes are untouched.
create or replace function public.hub_no_welcome_spin()
returns trigger language plpgsql security definer set search_path to 'public' as $$
begin
  if hub_for(new.user_id) or exists (select 1 from hub_videos where user_id = new.user_id and attempts > 0) then raise exception 'HUB_ACCOUNT'; end if;
  return new;
end $$;
drop trigger if exists hub_no_welcome_spin on public.wheel_spins;
create trigger hub_no_welcome_spin before insert on public.wheel_spins
  for each row when (new.source = 'onboarding') execute function public.hub_no_welcome_spin();

-- ---------- 3. the free preview ----------
create or replace function public.hub_day() returns timestamptz language sql stable set search_path to 'public' as $$
  select date_trunc('day', now() at time zone 'Europe/Helsinki') at time zone 'Europe/Helsinki';
$$;
create or replace function public.hub_spent_today() returns numeric language sql stable security definer set search_path to 'public' as $$
  select coalesce(sum(coalesce(usd, reserved_usd)), 0) from hub_preview_costs where started_at >= hub_day();
$$;

-- one row in the event log, written by the server; the same ref never counts twice
create or replace function public.hub_event(p_user uuid, p_event text, p_ref text, p_props jsonb)
returns void language sql security definer set search_path to 'public' as $$
  insert into funnel_events (user_id, event, props) values (p_user, p_event, p_props || jsonb_build_object('ref', p_ref)) on conflict do nothing;
$$;

-- Keeps the settings of a template (before a preview, or for a video without one). Once a preview is being made or is
-- there, its settings are fixed: the row comes back as it is.
create or replace function public.hub_save(p_user uuid, p_template text, p_settings jsonb, p_job jsonb, p_price_key text)
returns public.hub_videos language plpgsql security definer set search_path to 'public' as $$
declare v hub_videos;
begin
  insert into hub_videos (user_id, template, settings, job, price_key) values (p_user, p_template, p_settings, p_job, p_price_key)
    on conflict (user_id, template) do update set settings = excluded.settings, job = excluded.job, price_key = excluded.price_key, updated_at = now()
      where hub_videos.preview in ('none', 'failed') and hub_videos.finish = 'none';
  select * into v from hub_videos where user_id = p_user and template = p_template;
  return v;
end $$;

-- Starts the preview. Every rule is checked here, in one transaction, before anything costs money:
--   result: started | same (already being made or ready: a second tab, a refresh) | used (this account had its preview) |
--           limit (today's money is used up)
--   alert:  true once a day, when 80% of the day's money is used
create or replace function public.hub_start_preview(p_user uuid, p_template text, p_settings jsonb, p_job jsonb, p_price_key text, p_reserve numeric)
returns jsonb language plpgsql security definer set search_path to 'public' as $$
declare s hub_settings%rowtype; v hub_videos; v_other hub_videos; v_spent numeric; v_alert boolean := false;
begin
  if p_template = 'in-this-town' then raise exception 'NO_PREVIEW'; end if;
  if not hub_for(p_user) then raise exception 'HUB_CLOSED'; end if;
  if not (p_reserve > 0) then raise exception 'BAD_RESERVE'; end if;
  perform pg_advisory_xact_lock(hashtextextended('hub:' || p_user::text, 0));
  select * into v_other from hub_videos where user_id = p_user and attempts > 0;
  if found then
    if v_other.template = p_template and v_other.preview in ('queued', 'working', 'ready') then return jsonb_build_object('result', 'same', 'video', to_jsonb(v_other)); end if;
    -- a failed preview may be made once more, also with another template: the attempt moves along
    if v_other.preview <> 'failed' or v_other.attempts >= 2 or v_other.finish <> 'none' then return jsonb_build_object('result', 'used', 'video', to_jsonb(v_other)); end if;
  end if;
  if exists (select 1 from wheel_spins where user_id = p_user and source = 'hub') then return jsonb_build_object('result', 'used', 'gift', true); end if;

  perform pg_advisory_xact_lock(hashtextextended('hub_day', 0));
  select * into s from hub_settings where id = 1;
  v_spent := hub_spent_today();
  if v_spent + p_reserve > s.daily_usd then return jsonb_build_object('result', 'limit', 'spent', v_spent, 'daily', s.daily_usd); end if;

  v := hub_save(p_user, p_template, p_settings, p_job, p_price_key);
  if v.finish <> 'none' then return jsonb_build_object('result', 'used', 'video', to_jsonb(v)); end if;
  if v_other.id is not null and v_other.id <> v.id then update hub_videos set attempts = 0, preview = 'none', updated_at = now() where id = v_other.id; end if;
  update hub_videos set preview = 'queued', attempts = coalesce(v_other.attempts, 0) + 1, preview_error = null, preview_at = now(), worker = null, updated_at = now()
   where id = v.id returning * into v;
  insert into hub_preview_costs (video_id, template, attempt, reserved_usd) values (v.id, v.template, v.attempts, p_reserve);
  perform hub_event(p_user, 'hub_preview_started', v.id || ':' || v.attempts, jsonb_build_object('template', v.template, 'attempt', v.attempts));
  if v_spent + p_reserve >= 0.8 * s.daily_usd and s.alerted_on is distinct from (now() at time zone 'Europe/Helsinki')::date then
    update hub_settings set alerted_on = (now() at time zone 'Europe/Helsinki')::date where id = 1;
    v_alert := true;
  end if;
  return jsonb_build_object('result', 'started', 'video', to_jsonb(v), 'spent', v_spent + p_reserve, 'daily', s.daily_usd, 'alert', v_alert);
end $$;

-- A render worker takes the next preview of its template.
create or replace function public.hub_claim(p_worker text, p_template text)
returns public.hub_videos language plpgsql security definer set search_path to 'public' as $$
declare v hub_videos;
begin
  select * into v from hub_videos where template = p_template and preview = 'queued' order by preview_at for update skip locked limit 1;
  if v.id is null then return null; end if;
  update hub_videos set preview = 'working', worker = p_worker, updated_at = now() where id = v.id returning * into v;
  return v;
end $$;

-- ...and says how it went. attempt: an answer for an attempt that was given up on is only counted as cost.
create or replace function public.hub_preview_done(p_video uuid, p_attempt int, p_ok boolean, p_path text, p_saved jsonb, p_usd numeric, p_error text)
returns boolean language plpgsql security definer set search_path to 'public' as $$
declare v hub_videos;
begin
  update hub_preview_costs set usd = p_usd, ok = p_ok, done_at = now(), seconds = round(extract(epoch from now() - started_at)::numeric, 1)
   where video_id = p_video and attempt = p_attempt;
  update hub_videos set preview = case when p_ok then 'ready' else 'failed' end, preview_path = case when p_ok then p_path end,
         saved = case when p_ok then coalesce(p_saved, '{}'::jsonb) else '{}'::jsonb end, preview_error = case when p_ok then null else left(coalesce(p_error, 'failed'), 300) end, updated_at = now()
   where id = p_video and attempts = p_attempt and preview = 'working' returning * into v;
  if not found then return false; end if;
  perform hub_event(v.user_id, case when p_ok then 'hub_preview_ready' else 'hub_preview_failed' end, v.id || ':' || v.attempts, jsonb_build_object('template', v.template, 'attempt', v.attempts));
  return true;
end $$;

-- A preview nobody finished (a machine that stopped) is said to have failed: nobody waits forever.
create or replace function public.hub_sweep()
returns int language plpgsql security definer set search_path to 'public' as $$
declare r record; n int := 0;
begin
  for r in update hub_videos set preview = 'failed', preview_error = 'TIMEOUT', updated_at = now()
            where (preview = 'working' and updated_at < now() - interval '5 minutes') or (preview = 'queued' and preview_at < now() - interval '10 minutes')
           returning id, user_id, template, attempts loop
    update hub_preview_costs set ok = false, done_at = now() where video_id = r.id and attempt = r.attempts and done_at is null;
    perform hub_event(r.user_id, 'hub_preview_failed', r.id || ':' || r.attempts, jsonb_build_object('template', r.template, 'attempt', r.attempts, 'why', 'timeout'));
    n := n + 1;
  end loop;
  return n;
end $$;

-- Today's previews are used up: one free Reddit Story instead, as a normal prize in the inbox. Only while the limit is
-- really reached, once per account, and in place of the preview.
create or replace function public.hub_gift_reddit(p_user uuid, p_reserve numeric)
returns public.wheel_prizes language plpgsql security definer set search_path to 'public' as $$
declare sp wheel_spins; pr wheel_prizes;
begin
  if not hub_for(p_user) then raise exception 'HUB_CLOSED'; end if;
  perform pg_advisory_xact_lock(hashtextextended('hub:' || p_user::text, 0));
  select p.* into pr from wheel_spins x join wheel_prizes p on p.spin_id = x.id where x.user_id = p_user and x.source = 'hub';
  if found then return pr; end if;
  if exists (select 1 from hub_videos where user_id = p_user and attempts > 0) then raise exception 'PREVIEW_USED'; end if;
  if hub_spent_today() + p_reserve <= (select daily_usd from hub_settings where id = 1) then raise exception 'NOT_FULL'; end if;
  insert into wheel_spins (user_id, source, prize, spun_at) values (p_user, 'hub', 'reddit', now()) returning * into sp;
  insert into wheel_prizes (user_id, spin_id, prize, template, length_sec) values (p_user, sp.id, 'reddit', 'clipping-reddit', 60) returning * into pr;
  return pr;
end $$;

-- ---------- 4. the full video, after the payment ----------
create or replace function public.hub_price(p_key text)
returns int language sql stable security definer set search_path to 'public' as $$
  select flat_credits::int from tool_prices where tool_key = p_key and active and flat_credits > 0;
$$;

-- "Pay and finish my video" (p_plan), or "Not now" (p_template null): only the last video asked for is finished by itself.
create or replace function public.hub_want(p_user uuid, p_template text, p_plan text)
returns void language plpgsql security definer set search_path to 'public' as $$
begin
  perform pg_advisory_xact_lock(hashtextextended('hub:' || p_user::text, 0));
  update hub_videos set wanted_at = null, wanted_plan = null, updated_at = now()
   where user_id = p_user and finish = 'none' and wanted_at is not null and template is distinct from p_template;
  update hub_videos set wanted_at = now(), wanted_plan = p_plan, updated_at = now() where user_id = p_user and template = p_template and finish = 'none';
end $$;

-- May this video be finished now? Paid (a plan for In This Town, as on its own page) and enough credits.
create or replace function public.hub_can_finish(v public.hub_videos)
returns boolean language sql stable security definer set search_path to 'public' as $$
  select coalesce(p.credit_balance, 0) >= coalesce(hub_price(v.price_key), 2147483647)
     and case when v.template = 'in-this-town' then lower(btrim(coalesce(p.plan_code, 'free'))) not in ('free', '') else not clip_never_paid(v.user_id) end
    from profiles p where p.id = v.user_id;
$$;

-- Everything the minute timer has to finish now.
create or replace function public.hub_due(p_user uuid default null)
returns setof public.hub_videos language sql stable security definer set search_path to 'public' as $$
  select v.* from hub_videos v
   where v.wanted_at > now() - interval '30 days' and v.finish in ('none', 'starting') and (p_user is null or v.user_id = p_user)
     and (v.next_try_at is null or v.next_try_at <= now()) and v.preview not in ('queued', 'working')
     and (v.finish = 'starting' or hub_can_finish(v))
   order by v.wanted_at limit 20;
$$;

-- The full video of Scary Stories, Nightmare Wheel and Reddit Story: the charge, the job and the note that it is made are
-- ONE transaction, and the row is locked first. However often and from wherever this is called, there is one video and one charge.
create or replace function public.hub_finish(p_video uuid, p_env text default 'prod')
returns public.hub_videos language plpgsql security definer set search_path to 'public' as $$
declare v hub_videos; v_price int; v_id uuid; v_series uuid; v_table text;
begin
  select * into v from hub_videos where id = p_video for update;
  if not found then raise exception 'NOT_FOUND'; end if;
  if v.finish <> 'none' or v.template = 'in-this-town' then return v; end if;
  if v.preview in ('queued', 'working') then raise exception 'PREVIEW_RUNNING'; end if;
  if not hub_can_finish(v) then raise exception 'NOT_PAID'; end if;
  v_price := hub_price(v.price_key);
  if v.template = 'scary-stories' then
    insert into scary_series (user_id, scenario, twist, idea, episodes, title, country, memory)
      values (v.user_id, v.job->>'scenario', v.job->>'twist', v.job->>'idea', (v.job->>'episodes')::int, v.job->>'title', v.job->>'country',
              case when v.saved ? 'opening' then jsonb_build_object('episodes', '[]'::jsonb, 'opening', v.saved->'opening') else '{}'::jsonb end)
      returning id into v_series;
    select id into v_id from scary_start(v.user_id, v_series, 1, v_price, p_env);
    v_table := 'scary_runs';
  elsif v.template = 'nightmare-wheel' then
    -- auto: no stop for the script review, the video is made in one go
    select id into v_id from nw_start(v.user_id, v.job || coalesce(v.saved->'pick', '{}'::jsonb) || '{"auto": true}'::jsonb, v_price);
    v_table := 'nw_jobs';
  else
    select id into v_id from clip_start(v.user_id, 'render', v.job || case when v.saved ? 'gameplayPick' then jsonb_build_object('gameplayPick', v.saved->'gameplayPick') else '{}'::jsonb end, v_price, false);
    v_table := 'clip_jobs';
  end if;
  update hub_videos set finish = 'making', finish_table = v_table, finish_id = v_id, price = v_price, wanted_at = coalesce(wanted_at, now()), updated_at = now()
   where id = v.id returning * into v;
  return v;
end $$;

-- In This Town is written and started by its own function, in steps: one caller at a time holds the row for 8 minutes.
create or replace function public.hub_town_take(p_video uuid)
returns public.hub_videos language plpgsql security definer set search_path to 'public' as $$
declare v hub_videos;
begin
  select * into v from hub_videos where id = p_video and template = 'in-this-town' for update;
  if not found or v.finish not in ('none', 'starting') or (v.next_try_at is not null and v.next_try_at > now()) then return null; end if;
  if v.finish = 'none' and not hub_can_finish(v) then return null; end if;
  update hub_videos set finish = 'starting', next_try_at = now() + interval '8 minutes', tries = tries + 1, updated_at = now() where id = v.id returning * into v;
  return v;
end $$;
create or replace function public.hub_town_started(p_video uuid, p_run uuid, p_price int)
returns void language sql security definer set search_path to 'public' as $$
  update hub_videos set finish = 'making', finish_table = 'blocky_worlds_runs', finish_id = p_run, price = p_price, next_try_at = null, updated_at = now()
   where id = p_video and finish = 'starting';
$$;

-- Follows the videos being made: done, or failed (each template's own refund gives the credits back). Every change is written once.
create or replace function public.hub_follow()
returns int language plpgsql security definer set search_path to 'public' as $$
declare v hub_videos; st text; n int := 0;
begin
  -- each template's own clean-up of a machine that died: failed, and the credits back
  if exists (select 1 from hub_videos where finish = 'making' and finish_table = 'scary_runs') then perform scary_sweep(); end if;
  if exists (select 1 from hub_videos where finish = 'making' and finish_table = 'nw_jobs') then perform nw_sweep(); end if;
  if exists (select 1 from hub_videos where finish = 'making' and finish_table = 'clip_jobs') then perform clip_sweep(); end if;
  for v in select * from hub_videos where finish = 'making' for update skip locked loop
    st := null;
    execute format('select status::text from public.%I where id = $1', v.finish_table) into st using v.finish_id;
    if st is null or st = 'failed' then
      update hub_videos set finish = 'failed', finish_error = 'RENDER', finished_at = now(), updated_at = now() where id = v.id;
      perform hub_event(v.user_id, 'hub_video_failed', v.id::text, jsonb_build_object('template', v.template));
      n := n + 1;
    elsif st = 'done' then
      update hub_videos set finish = 'done', finished_at = now(), updated_at = now() where id = v.id;
      perform hub_event(v.user_id, 'hub_video_finished', v.id::text, jsonb_build_object('template', v.template));
      n := n + 1;
    end if;
  end loop;
  return n;
end $$;

-- ---------- 5. the timer: every minute, and only when there is something to do ----------
create or replace function public.hub_has_work()
returns boolean language sql stable security definer set search_path to 'public' as $$
  select exists (select 1 from hub_videos where finish = 'making' or (finish = 'failed' and told_at is null and finished_at > now() - interval '3 days')
                   or (preview = 'working' and updated_at < now() - interval '5 minutes') or (preview = 'queued' and preview_at < now() - interval '1 minute'))
      or exists (select 1 from hub_due());
$$;
create or replace function private.trigger_hub()
returns void language plpgsql security definer set search_path to '' as $$
declare secret text; fn_url text;
begin
  if not public.hub_has_work() then return; end if;
  select decrypted_secret into secret from vault.decrypted_secrets where name = 'ops_health_secret' limit 1;
  select decrypted_secret into fn_url from vault.decrypted_secrets where name = 'ops_health_url' limit 1;
  if secret is null or fn_url is null or fn_url !~ '/ops-health$' then return; end if;
  perform net.http_post(
    url := regexp_replace(fn_url, '/ops-health$', '/hub-api'),
    headers := jsonb_build_object('Content-Type', 'application/json', 'x-ops-secret', secret),
    body := '{"action":"tick"}'::jsonb,
    timeout_milliseconds := 60000);
end $$;
revoke all on function private.trigger_hub() from public, anon, authenticated;
select cron.unschedule('creator-hub') where exists (select 1 from cron.job where jobname = 'creator-hub');
select cron.schedule('creator-hub', '* * * * *', 'select private.trigger_hub();');

-- ---------- 6. tracking: the existing event log, five more names the page may report ----------
-- The same function as 20270108100000, word for word, plus 'hub_opened', 'hub_template_chosen', 'hub_pay_seen',
-- 'hub_plan_chosen' and 'hub_not_now'. (hub_preview_started / _ready / _failed and hub_video_finished / _failed come from the server.)
CREATE OR REPLACE FUNCTION public.track_funnel_event(p_event text, p_props jsonb DEFAULT '{}'::jsonb, p_anon_id uuid DEFAULT NULL)
RETURNS void LANGUAGE plpgsql SECURITY DEFINER SET search_path = public AS $$
DECLARE
  v_user uuid := auth.uid();
  v_props jsonb := COALESCE(p_props, '{}'::jsonb) - 'ref';  -- a ref is only ever set by the server
  v_needed int;
  v_balance int;
BEGIN
  IF v_user IS NULL AND p_anon_id IS NULL THEN RETURN; END IF;
  IF p_event NOT IN ('signed_up', 'survey_started', 'survey_answer', 'survey_completed', 'survey_skipped', 'plan_screen_shown', 'plan_screen_finished', 'tutorial_started', 'tutorial_step_completed', 'preview_watched_to_end', 'tutorial_skipped', 'upgrade_screen_shown', 'upgrade_click', 'compare_plan_click', 'checkout_opened', 'welcome_email_clicked', 'spam_note_shown', 'spam_note_found',
                     'pricing_viewed', 'pricing_interval', 'pricing_plan_click', 'pricing_compare_open', 'pricing_faq_open', 'pricing_visit_summary', 'credits_ran_out',
                     'hub_opened', 'hub_template_chosen', 'hub_pay_seen', 'hub_plan_chosen', 'hub_not_now') THEN
    RAISE EXCEPTION 'UNKNOWN_EVENT' USING ERRCODE = '22023';
  END IF;
  -- signed out: only the pricing page
  IF v_user IS NULL AND p_event NOT LIKE 'pricing\_%' THEN RETURN; END IF;

  -- keep it light: a flood is dropped quietly
  IF v_user IS NOT NULL THEN
    IF (SELECT count(*) FROM public.funnel_events WHERE user_id = v_user AND created_at > now() - interval '10 minutes') >= 120 THEN RETURN; END IF;
  ELSE
    IF (SELECT count(*) FROM public.funnel_events WHERE anon_id = p_anon_id AND created_at > now() - interval '10 minutes') >= 60 THEN RETURN; END IF;
    IF (SELECT count(*) FROM public.funnel_events WHERE user_id IS NULL AND created_at > now() - interval '1 minute') >= 600 THEN RETURN; END IF;
  END IF;

  -- signed_up counts only for an account made in the last day: an old account can't enter the new funnel
  IF p_event = 'signed_up' AND NOT EXISTS (SELECT 1 FROM public.profiles WHERE id = v_user AND created_at > now() - interval '1 day') THEN RETURN; END IF;

  -- credits ran out: the page says which template and what it needed; the balance is read here
  IF p_event = 'credits_ran_out' THEN
    v_needed := CASE WHEN (v_props->>'needed') ~ '^[0-9]{1,7}$' THEN (v_props->>'needed')::int END;
    SELECT credit_balance INTO v_balance FROM public.profiles WHERE id = v_user;
    v_props := jsonb_build_object('template', left(COALESCE(v_props->>'template', 'unknown'), 40), 'needed', v_needed, 'balance', v_balance,
                                  'short', CASE WHEN v_needed IS NOT NULL THEN greatest(v_needed - COALESCE(v_balance, 0), 0) END);
  END IF;

  INSERT INTO public.funnel_events (user_id, anon_id, event, props) VALUES (v_user, p_anon_id, p_event, v_props) ON CONFLICT DO NOTHING;
END $$;

-- ---------- 7. the saved query ----------
-- select * from public.hub_report();             since the last switch-on
-- select * from public.hub_report('2026-12-27'); since a day you choose
-- People per step, counted once each, and only what they did in their first 7 days, on both sides. "before" = accounts
-- made in the 3 weeks before the switch, on the old flow: what_before says which old step stands next to the new one.
-- A person's template: the one they asked to finish, else the one with the preview, else the last one they chose
-- (before: the template of their first video). Your testers are left out.
create or replace function public.hub_report(p_from timestamptz default null)
returns table (step_no int, step text, hub_all bigint, hub_scary bigint, hub_nightmare bigint, hub_town bigint, hub_reddit bigint,
               before_all bigint, before_scary bigint, before_nightmare bigint, before_town bigint, before_reddit bigint, what_before text)
language sql stable security definer set search_path to 'public' as $$
  with s as (select coalesce(p_from, starts_at) as t0, testers from hub_settings where id = 1),
  people as (
    select p.id, p.created_at as born, p.created_at >= s.t0 as hub from profiles p, s
     where s.t0 is not null and p.created_at >= s.t0 - interval '21 days' and not (p.id = any (s.testers))
  ), jobs as (
    select x.user_id, x.created_at as at, 'scary-stories' as template, x.status = 'done' as done, x.status = 'failed' as failed, x.credits_charged > 0 as paid from scary_runs x
    union all select x.user_id, x.created_at, 'nightmare-wheel', x.status = 'done', x.status = 'failed', x.credits_charged > 0 from nw_jobs x
    union all select x.user_id, x.created_at, 'clipping-reddit', x.status = 'done', x.status = 'failed', x.credits_charged > 0 from clip_jobs x where x.kind = 'render' and x.params->>'template' = 'clipping-reddit'
    union all select x.user_id, x.created_at, 'in-this-town', x.status = 'done', x.status = 'failed', x.credits_charged > 0 from blocky_worlds_runs x
  ), old_jobs as (
    select distinct on (j.user_id) j.user_id, j.template, j.done, j.failed from jobs j join people p on p.id = j.user_id and not p.hub and j.at < p.born + interval '7 days' order by j.user_id, j.at
  ), ev as (
    select e.user_id, e.event, e.props, e.created_at as at from funnel_events e join people p on p.id = e.user_id and e.created_at < p.born + interval '7 days'
     where e.event like 'hub\_%' or e.event in ('checkout_opened', 'checkout_paid', 'pricing_viewed', 'pricing_plan_click', 'upgrade_screen_shown', 'upgrade_click')
  ), theirs as (
    select p.id, p.hub, case when p.hub then coalesce(
        (select v.template from hub_videos v where v.user_id = p.id and (v.wanted_at is not null or v.attempts > 0) order by v.wanted_at desc nulls last, v.attempts desc limit 1),
        (select e.props->>'template' from ev e where e.user_id = p.id and e.event = 'hub_template_chosen' order by e.at desc limit 1))
      else (select o.template from old_jobs o where o.user_id = p.id) end as template
    from people p
  ), hits as (
    select id as user_id, 1 as n from people
    union select user_id, 2 from ev where event = 'hub_opened'
    union select user_id, 3 from ev where event = 'hub_template_chosen'
    union select user_id, 4 from ev where event = 'hub_preview_started'
    union select user_id, 5 from ev where event = 'hub_preview_ready'
    union select user_id, 6 from ev where event = 'hub_preview_failed'
    union select user_id, 7 from ev where event = 'hub_pay_seen'
    union select user_id, 8 from ev where event = 'hub_plan_chosen'
    union select user_id, 11 from ev where event = 'hub_video_finished'
    -- the old flow
    union select o.user_id, 2 from user_onboarding o join people p on p.id = o.user_id and not p.hub where o.survey_done_at is not null or o.survey_skipped_at is not null
    union select user_id, 3 from old_jobs
    union select user_id, 4 from old_jobs
    union select user_id, 5 from old_jobs where done
    union select user_id, 6 from old_jobs where failed
    union select e.user_id, 7 from ev e join people p on p.id = e.user_id and not p.hub where e.event in ('pricing_viewed', 'upgrade_screen_shown')
    union select e.user_id, 8 from ev e join people p on p.id = e.user_id and not p.hub where e.event in ('pricing_plan_click', 'upgrade_click')
    union select j.user_id, 11 from jobs j join people p on p.id = j.user_id and not p.hub where j.done and j.paid and j.at < p.born + interval '7 days'
    -- both
    union select user_id, 9 from ev where event = 'checkout_opened'
    union select user_id, 10 from ev where event = 'checkout_paid'
  ), names (n, name, before_is) as (values
    (1, 'signed up', 'signed up'), (2, 'hub opened', 'finished the questions (then the wheel)'), (3, 'template chosen', 'started a first video of these four'),
    (4, 'preview started', 'the same first video'), (5, 'preview ready', 'first video ready'), (6, 'preview failed', 'first video failed'),
    (7, 'preview page seen', 'saw prices (counted since 22 Dec 2026)'), (8, 'plan chosen', 'pressed a plan (counted since 22 Dec 2026)'),
    (9, 'checkout opened', 'checkout opened'), (10, 'paid', 'paid'), (11, 'video finished', 'a video paid with credits finished'))
  select m.n, m.name,
    count(t.id) filter (where t.hub), count(t.id) filter (where t.hub and t.template = 'scary-stories'), count(t.id) filter (where t.hub and t.template = 'nightmare-wheel'),
    count(t.id) filter (where t.hub and t.template = 'in-this-town'), count(t.id) filter (where t.hub and t.template = 'clipping-reddit'),
    count(t.id) filter (where not t.hub), count(t.id) filter (where not t.hub and t.template = 'scary-stories'), count(t.id) filter (where not t.hub and t.template = 'nightmare-wheel'),
    count(t.id) filter (where not t.hub and t.template = 'in-this-town'), count(t.id) filter (where not t.hub and t.template = 'clipping-reddit'), m.before_is
  from names m left join hits h on h.n = m.n left join theirs t on t.id = h.user_id
  group by m.n, m.name, m.before_is order by m.n;
$$;

-- ---------- 8. nobody but the server calls these ----------
do $$
declare f text;
begin
  foreach f in array array['hub_switch(boolean)', 'hub_set_daily_usd(numeric)', 'hub_tester(text, boolean)', 'hub_reset(text)', 'hub_for(uuid)', 'hub_no_welcome_spin()', 'hub_day()', 'hub_spent_today()',
    'hub_event(uuid, text, text, jsonb)', 'hub_save(uuid, text, jsonb, jsonb, text)', 'hub_start_preview(uuid, text, jsonb, jsonb, text, numeric)', 'hub_claim(text, text)',
    'hub_preview_done(uuid, int, boolean, text, jsonb, numeric, text)', 'hub_sweep()', 'hub_gift_reddit(uuid, numeric)', 'hub_price(text)', 'hub_want(uuid, text, text)', 'hub_can_finish(public.hub_videos)',
    'hub_due(uuid)', 'hub_finish(uuid, text)', 'hub_town_take(uuid)', 'hub_town_started(uuid, uuid, int)', 'hub_follow()', 'hub_has_work()', 'hub_report(timestamptz)'] loop
    execute format('revoke all on function public.%s from public, anon, authenticated', f);
    execute format('grant execute on function public.%s to service_role', f);
  end loop;
end $$;

notify pgrst, 'reload schema';
