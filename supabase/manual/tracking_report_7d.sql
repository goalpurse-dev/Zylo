-- The last 7 days, in one result (owner 2026-12-22): paste into the SQL editor and save it as a snippet.
-- Part "1 funnel": pricing visits -> visits with a plan click -> checkouts opened -> checkouts paid (+ left unpaid).
-- Part "2 what stopped you": each answer of the box (and its payment follow-up) by country; "shown" = times asked.
-- Reads only funnel_events. Signed-out visits count too (pricing_viewed has a visit id either way).
with w as (select * from public.funnel_events where created_at > now() - interval '7 days')
select '1 funnel' as part, ord, step, null::text as country, n from (
  select 1 as ord, 'pricing visits' as step, count(distinct props->>'visit') as n from w where event = 'pricing_viewed'
  union all
  select 2, 'visits with a plan click', count(distinct props->>'visit') from w where event = 'pricing_plan_click'
  union all
  select 3, 'checkouts opened', count(*) from w where event = 'checkout_opened' and props ? 'ref'
  union all
  select 4, 'checkouts paid', count(*) from w where event = 'checkout_paid'
  union all
  select 5, 'checkouts left unpaid (expired)', count(*) from w where event = 'checkout_expired'
) f
union all
select '2 what stopped you', ord, step, country, n from (
  select 10 as ord,
         case when event = 'checkout_exit_shown' then 'shown'
              else (props->>'answer') || coalesce(' / ' || (props->>'detail'), '') end as step,
         coalesce(props->>'country', '?') as country,
         count(*) as n
    from w where event in ('checkout_exit_shown', 'checkout_exit_answer')
   group by 1, 2, 3
) a
order by part, ord, n desc;
