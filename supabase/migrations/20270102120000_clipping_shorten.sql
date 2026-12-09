-- CLIPPING STUDIO "Shorten to fit" (owner 2026-12-09): a story longer than its chosen length is never cut off; the page
-- offers a longer length or one cheap Haiku rewrite that fits. clip_writes logs those calls with mode 'shorten' so
-- clipping-api can cap them per account per day (SHORTEN_PER_DAY, owners unlimited), apart from "Write it for me".
alter table public.clip_writes drop constraint if exists clip_writes_mode_check;
alter table public.clip_writes add constraint clip_writes_mode_check check (mode in ('story', 'ask', 'doc', 'shorten'));
