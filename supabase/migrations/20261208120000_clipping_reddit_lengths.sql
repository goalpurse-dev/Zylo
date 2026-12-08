-- CLIPPING STUDIO round 4 (owner 2026-12-08): Reddit Story gets longer videos (2, 3 and 5 min; 30 s and 60 s keep the
-- shared clipping:30 / clipping:60 prices). NOT RUN: the owner runs it with the other Clipping migrations.
-- Prices from our rule (docs/clipping-studio.md "Prices"): measured laptop render time x 1.5 (Fly) x $0.0000496/s +
-- 2 min boot, 3x, rounded up = 3 / 4 / 6 credits; raised to 5 / 6 / 7 so a longer video never costs less than a
-- shorter one (60 s is already 4).
insert into public.tool_prices (tool_key, credits_per_second, flat_credits, allowed_durations, notes) values
  ('clipping:120', null, 5, null, 'Clipping Studio Reddit Story 2 min (proposal 2026-12-08)'),
  ('clipping:180', null, 6, null, 'Clipping Studio Reddit Story 3 min (proposal 2026-12-08)'),
  ('clipping:300', null, 7, null, 'Clipping Studio Reddit Story 5 min (proposal 2026-12-08)')
on conflict (tool_key) do update set flat_credits = excluded.flat_credits, notes = excluded.notes, active = true;
