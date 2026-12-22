-- /admin/feedback (owner, 2026-12-22): any signed-in user could read the like/dislike totals per tool. From here on only
-- the server can; the page gets them from campaigns-dashboard, which checks that it is the owner asking.
-- RUN ONLY AFTER campaigns-dashboard is deployed and the new page is on the live site: the old page stops working at once.
-- Rollback: supabase/rollbacks/20270110110000_feedback_stats_owner_only_rollback.sql
revoke execute on function public.generation_feedback_stats() from public, anon, authenticated;
grant execute on function public.generation_feedback_stats() to service_role;
