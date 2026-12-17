-- scary1 pace headroom (2026-12-02): the pick filled 7,500 (groups 1-4 1,104, group 5 6,396). Group 5 is spread over
-- ~5 h 40 min, one every ~3.2 s; a 3 s tick had no slack. The tick is every 2 seconds for the day (12:59-20:10 Finnish)
-- and scary1 may claim one per second, so a missed tick catches up. The spread (send_after) still sets the real pace.
CREATE OR REPLACE FUNCTION public.claim_campaign_email(p_campaign text)
 RETURNS SETOF email_campaign_queue
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'public'
AS $function$
begin
  perform pg_advisory_xact_lock(hashtextextended('campaign:' || p_campaign, 0));
  if not exists (select 1 from email_campaigns where id = p_campaign and status in ('approved', 'sending') and starts_at <= now() and ends_at > now()) then
    return;
  end if;
  -- At most one per 8 seconds per campaign (scary1: a 1 s gap with the 2 s tick of 3 Dec), however often this is called.
  if exists (select 1 from email_campaign_queue where campaign = p_campaign
               and claimed_at > now() - (case when p_campaign = 'scary1' then interval '1 second' else interval '8 seconds' end)) then
    return;
  end if;
  return query
    update email_campaign_queue q set status = 'sending', claimed_at = now()
     where q.id = (select id from email_campaign_queue
                    where campaign = p_campaign and status = 'queued' and send_after <= now()
                    order by send_after, id limit 1 for update skip locked)
    returning q.*;
end;
$function$;

select cron.alter_job(jobid, command := replace(command, '''3 seconds''', '''2 seconds''')) from cron.job where jobname = 'scary1-pace-on';
