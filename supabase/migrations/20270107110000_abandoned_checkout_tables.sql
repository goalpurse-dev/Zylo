-- Owner 2026-12-21: Stripe endpoint "Vercel" deleted; route files removed. Was: only after the owner confirmed no endpoint at the old
-- Vercel route https://www.tryzyvo.com/api/stripe-webhook (owner 2026-12-21). Step B of removing the old
-- abandoned-checkout emails; step A (20270106100000) removed the processor and its SQL helpers.
-- The rows were exported on 2026-12-21 to C:\Users\Public\Zylo-backups\abandoned_checkouts_export_2026-12-21.json
-- (1,037 + 35 + 0 rows; holds email addresses, never in git).
-- Undo: re-run supabase/migrations/20260823010000_abandoned_checkouts_security_and_schema.sql (creates the
-- tables again, empty; abandoned_checkout_sessions was never in a migration, its columns are the keys of its
-- rows in the export) and load the rows back from that export.

drop table if exists public.abandoned_checkout_events;
drop table if exists public.abandoned_checkout_sessions;
drop table if exists public.abandoned_checkouts;
