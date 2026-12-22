-- Undo of 20270110100000_campaign_report.sql: /admin/campaigns stops working, nothing else reads any of this.
drop function if exists public.campaign_report(timestamptz, timestamptz, text[]);
alter table public.email_campaigns drop column if exists subject;
alter table public.email_campaigns drop column if exists audience;
alter table public.email_campaigns drop column if exists click_tracked;
