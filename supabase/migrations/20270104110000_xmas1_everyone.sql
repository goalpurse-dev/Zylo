-- xmas1, owner 2026-12-17 (morning): "include the 3+ emails never opened as well, take everyone and skip the 11 check".
-- Everyone in the pick goes, warmest first, group 5 (3+ marketing emails, no open) last but with NO brake: all groups are
-- spread over the whole window 12:00–16:45 Finnish. The group 5 brake crons are removed; the campaign is approved now
-- (no 11:00 go check). Still on: consent/OFF, block list, emailed in 24 h, nobody twice, and the sender's own stop on a
-- spam complaint or 2+ real bounces over 2%. The unengaged-rule exception for campaign:xmas1 in the gate stays.
create or replace function public.fill_xmas1(p_campaign text, p_count int)
returns int
language plpgsql
security definer
set search_path to 'public'
as $function$
declare
  c email_campaigns%rowtype;
  v_n int;
begin
  select * into c from email_campaigns where id = p_campaign;
  if c.id is null or c.status not in ('waiting', 'approved') then
    return 0;
  end if;
  if exists (select 1 from email_campaign_queue where campaign = p_campaign and status <> 'queued') then
    return 0;  -- something already went out: never re-pick
  end if;
  delete from email_campaign_queue where campaign = p_campaign and status = 'queued';
  delete from xmas1_pick;
  with pick as (
    select * from public.xmas1_candidates(p_campaign, c.starts_at, c.ends_at) t
     order by t.grp, t.last_seen desc nulls last, t.email
     limit p_count
  ), ordered as (
    select *, row_number() over (order by grp, last_seen desc nulls last, email) rn, count(*) over () total, count(*) filter (where grp <= 4) over () total4 from pick
  ), kept as (
    insert into xmas1_pick (profile_id, grp, rn) select profile_id, grp, rn from ordered returning 1
  ), ins as (
    insert into email_campaign_queue (campaign, profile_id, email, send_after, status)
    select p_campaign, profile_id, email,
           c.starts_at + ((c.ends_at - interval '15 minutes') - c.starts_at) * ((rn - 1)::numeric / greatest(total, 1)),
           'queued'
      from ordered
    on conflict (campaign, profile_id) do nothing
    returning 1
  )
  select count(*) into v_n from ins;
  update email_campaigns set planned = (select count(*) from email_campaign_queue where campaign = p_campaign) where id = p_campaign;
  return v_n;
end;
$function$;

select cron.unschedule(jobid) from cron.job where jobname in ('xmas1-group5', 'xmas1-group5-off');
update public.email_campaigns set status = 'approved' where id = 'xmas1' and status = 'waiting';
set statement_timeout = '10min';
select public.fill_xmas1('xmas1', 30000);
