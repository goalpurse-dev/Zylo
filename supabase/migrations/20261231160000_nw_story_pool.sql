-- NIGHTMARE WHEEL story pool for FREE shorts (owner, 2026-12-07): a free short gets no writer call of its own. 40 premade
-- 60 s stories (scripts/nightmare-wheel/pool.mjs, written once, each passed the writer's validator); a free user gets the
-- one that fits their picks and idea best (same nightmare / savior, words of their situation), the least used first, else
-- a random one. Paid shorts keep the normal writer.
create table if not exists public.nw_story_pool (
  id text primary key,
  nightmare text not null,
  savior text not null,
  room text not null,
  situation text not null,
  script jsonb not null,
  active boolean not null default true,
  used int not null default 0,
  created_at timestamptz not null default now()
);
alter table public.nw_story_pool enable row level security;
revoke all on table public.nw_story_pool from public, anon, authenticated;

-- the best story for these picks (null = spin) and this idea; null when the pool is empty
create or replace function public.nw_pool_pick(p_nightmare text, p_savior text, p_situation text, p_hidden text[] default '{}')
returns table (id text, nightmare text, savior text, room text, situation text)
language plpgsql
security definer
set search_path to 'public'
as $function$
declare v_words text[];
begin
  v_words := array(select distinct w from regexp_split_to_table(lower(coalesce(p_situation, '')), '[^a-z]+') w where length(w) >= 4
                    and w not in ('with', 'that', 'this', 'have', 'from', 'your', 'they', 'them', 'there', 'their', 'when', 'what', 'were', 'been', 'into', 'just', 'like', 'some', 'then', 'only', 'very'));
  return query
    select s.id, s.nightmare, s.savior, s.room, s.situation
      from nw_story_pool s
     where s.active and not (s.nightmare = any(coalesce(p_hidden, '{}'))) and not (s.savior = any(coalesce(p_hidden, '{}')))
     order by (case when s.nightmare = p_nightmare then 4 else 0 end)
            + (case when s.savior = p_savior then 3 else 0 end)
            + (select count(*) from unnest(v_words) w where lower(s.situation) like '%' || w || '%') desc,
              s.used, random()
     limit 1;
end $function$;
revoke all on function public.nw_pool_pick(text, text, text, text[]) from public, anon, authenticated;

-- count a use (the least used come first next time)
create or replace function public.nw_pool_used(p_id text)
returns void language sql security definer set search_path to 'public'
as $$ update nw_story_pool set used = used + 1 where id = p_id $$;
revoke all on function public.nw_pool_used(text) from public, anon, authenticated;
