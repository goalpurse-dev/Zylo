-- Undo of 20270110110000_feedback_stats_owner_only.sql: every signed-in user can read the totals again.
grant execute on function public.generation_feedback_stats() to authenticated;
