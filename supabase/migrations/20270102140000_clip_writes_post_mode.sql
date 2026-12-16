-- READY TO POST (owner 2026-12-11): clipping-api's post_texts logs its one Haiku call per video in clip_writes with
-- mode 'post' (counted for the 25-per-day cap, like the other free writing helpers). Only the allowed modes change.
BEGIN;
SET LOCAL lock_timeout = '10s';
ALTER TABLE public.clip_writes DROP CONSTRAINT IF EXISTS clip_writes_mode_check;
ALTER TABLE public.clip_writes ADD CONSTRAINT clip_writes_mode_check CHECK (mode = ANY (ARRAY['story'::text, 'ask'::text, 'doc'::text, 'shorten'::text, 'post'::text]));
COMMIT;
