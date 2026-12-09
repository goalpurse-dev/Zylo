-- REWARDS WHEEL: the owner's test setup on production (2026-12-09). Run in the Supabase SQL editor.
-- Change v_email at the top of a block to use it for another account. Only touches the wheel tables
-- (wheel_spins, wheel_levels, wheel_prizes) for that one account; never credits or profiles.

-- 1. SET UP: one unclaimed spin + hidden credits spent 290 of the 300 Level 2 line
--    (the next video of 10+ credits reaches Level 2 and gives the Level 2 spin; a 30 s Reddit Story is 8)
do $$
declare
  v_email text := 'upwardlift6@gmail.com';
  v_user uuid;
begin
  select id into v_user from auth.users where lower(email) = lower(v_email);
  if v_user is null then raise exception 'no account for %', v_email; end if;
  -- a new unclaimed spin every run (its own source, so it never collides with the onboarding or level spins)
  insert into public.wheel_spins (user_id, source) values (v_user, 'test:' || to_char(clock_timestamp(), 'YYYYMMDD-HH24MISS'));
  -- the level bar: 290 spent, Level 1 already awarded (so reaching Level 2 gives its spin)
  insert into public.wheel_levels (user_id, spent, refundable, window_start, awarded_level, updated_at)
  values (v_user, 290, 0, null, 1, now())
  on conflict (user_id) do update set spent = 290, refundable = 0, window_start = null, awarded_level = 1, updated_at = now();
end $$;

-- 2. LOOK: what the account has now
-- select source, prize, spun_at from public.wheel_spins where user_id = (select id from auth.users where lower(email) = lower('upwardlift6@gmail.com')) order by created_at;
-- select prize, template, status, job_table from public.wheel_prizes where user_id = (select id from auth.users where lower(email) = lower('upwardlift6@gmail.com')) order by created_at;
-- select spent, awarded_level from public.wheel_levels where user_id = (select id from auth.users where lower(email) = lower('upwardlift6@gmail.com'));

-- 3. RESET: the account back to "never touched the wheel" (spins, prizes and the level bar removed;
--    a prize in use by a running video is removed too, the video itself keeps going)
do $$
declare
  v_email text := 'upwardlift6@gmail.com';
  v_user uuid;
begin
  select id into v_user from auth.users where lower(email) = lower(v_email);
  if v_user is null then raise exception 'no account for %', v_email; end if;
  delete from public.wheel_prizes where user_id = v_user;
  delete from public.wheel_spins where user_id = v_user;
  delete from public.wheel_levels where user_id = v_user;
end $$;
