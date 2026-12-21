# SQL waiting for the owner's go

Files here are written and reviewed but NOT applied to the real database. They
are kept out of `supabase/migrations/` on purpose, so `supabase db push` can
never apply one by accident. When the owner approves a file, it is applied,
checked, and only then moved to `supabase/migrations/` (same name).

Waiting:
- `20270107100000_xmas1_cleanup.sql` (owner 2026-12-21): not before 26 December. Removes any xmas1-* timer, the five
  campaign pick tables and their fill/group-5 functions, and the xmas1 exceptions in claim_email_send and
  claim_campaign_email. Check first that no campaign is approved or sending.

Applied and moved out:
- `20270107110000_abandoned_checkout_tables.sql` (drops the three old abandoned-checkout tables): moved to
  migrations 2026-12-21 after the owner deleted the Stripe "Vercel" endpoint; the owner runs it.
- `20261028100000_blocky_script_share.sql` (Blocky Stories: the script share of the picture step, 15 credits;
  one new price row with a Blocky key, two columns on `blocky_charges`, the two Blocky functions that charge
  and refund): 2026-10-08, on the owner go.
- `20261027100000_blocky_story_options.sql` (Blocky Stories: the three versions a user chooses from, and
  the vetted story plans; two Blocky tables and one function): 2026-10-08, on the owner's go.
- `20261026100000_blocky_stories_backend.sql` (Blocky Stories' own backend): 2026-10-07.
- `20261026090000_story_niches_undo.sql` (AI Fruit Story's tables back to what they were before the
  template seam): 2026-10-07, 19:49 UTC.
