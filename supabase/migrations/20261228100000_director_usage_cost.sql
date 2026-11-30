-- (owner 2026-11-30: "Log tokens and cost for every Director call") director_usage gets each call's tokens and dollar
-- cost (model already exists), and the spelling check before Generate is logged as its own kind ("spell": not counted
-- toward the daily plan / change limits). Safe to run more than once. Until it runs, director-api writes the numbers into
-- the model column ("claude-haiku-5-5 in=1203 out=1373 $0.0008") and the spelling check isn't logged.
ALTER TABLE public.director_usage ADD COLUMN IF NOT EXISTS input_tokens  integer;
ALTER TABLE public.director_usage ADD COLUMN IF NOT EXISTS output_tokens integer;
ALTER TABLE public.director_usage ADD COLUMN IF NOT EXISTS cost_usd      numeric(10, 6);

ALTER TABLE public.director_usage DROP CONSTRAINT IF EXISTS director_usage_kind_check;
ALTER TABLE public.director_usage ADD CONSTRAINT director_usage_kind_check CHECK (kind IN ('plan', 'revise', 'spell'));
