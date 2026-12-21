-- 2026-12-21 (owner): remove the dated timers of finished email campaigns.
-- Each of these jobs was pinned to one calendar day ('* * D M *') and removes itself when it runs; any that
-- failed before that line would fire again on the same day next year. This removes whatever is left of:
--   town-* (early1, launch1/2, free1/2, update1), scary1-*, nw1-*, spin1-*, and the older checkin-root* and
--   blocky-niche* days (same kind, campaigns finished in November).
-- NOT touched: xmas1-* (the xmas deal runs to 24 Dec; see supabase/pending/20270107100000_xmas1_cleanup.sql),
-- email-campaign-sender (the live sender), and every other job.
--
-- Undo: nothing to restore; every removed job was a one-day job for a campaign that is over
-- (the cron lines are still in their own migrations if one is ever wanted again).

do $$
declare j record;
begin
  for j in select jobid, jobname from cron.job
           where jobname ~ '^(town-|scary1-|nw1-|spin1-|checkin-root|blocky-niche)'
  loop
    perform cron.unschedule(j.jobid);
    raise notice 'removed cron job %', j.jobname;
  end loop;
end $$;
