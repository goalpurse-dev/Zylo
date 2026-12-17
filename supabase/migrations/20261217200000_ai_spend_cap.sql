-- AI SPEND CAP for Maestro and the Director together (owner 2026-12-17). Counted from the cost logging that already
-- exists (maestro_usage.cost_usd, director_usage.cost_usd), per Finnish calendar day:
--   free_daily_usd   what free accounts may spend in total today; then they see "Maestro is taking a break, back
--                    tomorrow" with the upgrade button, and paying accounts keep working
--   total_daily_usd  a hard stop for everyone (a clear outage message)
--   alert_pct        the owner gets an email when either reaches this share
-- Change the numbers here, no code change:  update ai_spend_settings set free_daily_usd = 5, total_daily_usd = 20 where id = 1;
-- Read by _shared/aiSpendCap.ts through ai_spend_today(). Service role only.

create table if not exists public.ai_spend_settings (
  id int primary key default 1 check (id = 1),
  free_daily_usd numeric(10,2) not null default 5,
  total_daily_usd numeric(10,2) not null default 20,
  alert_pct int not null default 80 check (alert_pct between 1 and 100),
  updated_at timestamptz not null default now()
);
insert into public.ai_spend_settings (id) values (1) on conflict (id) do nothing;
alter table public.ai_spend_settings enable row level security;
revoke all on public.ai_spend_settings from anon, authenticated;
comment on table public.ai_spend_settings is 'Maestro + Director daily AI spend cap in USD (free accounts in total, and everyone). One row. Owner 2026-12-17.';

-- who the call was for, stored when it is logged (free = not on a paying plan); older rows count toward the total only
alter table public.maestro_usage add column if not exists free boolean;
alter table public.director_usage add column if not exists free boolean;
create index if not exists maestro_usage_created_idx on public.maestro_usage (created_at);
create index if not exists director_usage_created_idx on public.director_usage (created_at);

-- today's spend (since midnight in Finland) and the settings, in one call
create or replace function public.ai_spend_today()
returns jsonb
language sql
stable
security definer
set search_path = public
as $$
  with day as (select (date_trunc('day', now() at time zone 'Europe/Helsinki') at time zone 'Europe/Helsinki') as since),
  rows as (
    select cost_usd, free from public.maestro_usage, day where created_at >= day.since and cost_usd is not null
    union all
    select cost_usd, free from public.director_usage, day where created_at >= day.since and cost_usd is not null
  )
  select jsonb_build_object(
    'day', to_char(now() at time zone 'Europe/Helsinki', 'YYYY-MM-DD'),
    'free_usd', coalesce((select sum(cost_usd) from rows where free is true), 0),
    'total_usd', coalesce((select sum(cost_usd) from rows), 0),
    'free_cap', s.free_daily_usd,
    'total_cap', s.total_daily_usd,
    'alert_pct', s.alert_pct
  )
  from public.ai_spend_settings s where s.id = 1;
$$;
revoke all on function public.ai_spend_today() from public, anon, authenticated;
grant execute on function public.ai_spend_today() to service_role;
