-- CLIPPING STUDIO story prices (owner 2026-12-09): Reddit Story + Document Story get their own price rows.
-- 30 s = 8, 60 s = 16, 2 min = 24, 3 min = 27, 5 min = 30 credits. The streamer templates keep clipping:<length>.
-- An export after editing a story video: the first one free, then the price of the video's length (clipping-api).
-- NOT RUN: the owner runs it. Until then clipping-api uses the same numbers from config.js (CLIP_STORY_PRICES).
-- Only inserts / updates these 5 new rows; nothing else changes.
insert into public.tool_prices (tool_key, credits_per_second, flat_credits, allowed_durations, notes) values
  ('clipping-story:30',  null,  8, null, 'Clipping Studio Reddit / Document Story 30 s (owner 2026-12-09)'),
  ('clipping-story:60',  null, 16, null, 'Clipping Studio Reddit / Document Story 60 s (owner 2026-12-09)'),
  ('clipping-story:120', null, 24, null, 'Clipping Studio Reddit / Document Story 2 min (owner 2026-12-09)'),
  ('clipping-story:180', null, 27, null, 'Clipping Studio Reddit / Document Story 3 min (owner 2026-12-09)'),
  ('clipping-story:300', null, 30, null, 'Clipping Studio Reddit / Document Story 5 min (owner 2026-12-09)')
on conflict (tool_key) do update set flat_credits = excluded.flat_credits, notes = excluded.notes, active = true;
