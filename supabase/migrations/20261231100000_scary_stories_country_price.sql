-- Scary Stories, owner 2026-12-03:
-- 1) the price goes to 15 credits per episode (70-80 s episodes; measured cost ~$0.10, see scaryPricing.js)
-- 2) each series has a country (picked in the story picker, default US): flag, clock, emergency number, words
ALTER TABLE public.scary_series ADD COLUMN IF NOT EXISTS country text NOT NULL DEFAULT 'US';

INSERT INTO public.tool_prices (tool_key, credits_per_second, flat_credits, allowed_durations, notes) VALUES
  ('scary-stories:episode', NULL, 15, NULL, 'Scary Stories, one 70-80 s episode: 15 credits (owner 2026-12-03)')
ON CONFLICT (tool_key) DO UPDATE SET flat_credits = EXCLUDED.flat_credits, notes = EXCLUDED.notes, active = true;
