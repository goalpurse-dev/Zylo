-- The unfinished-checkout emails, one row per email (owner 2026-12-22): paste into the SQL editor and save it as a snippet.
-- sent, opened, clicked (opened our checkout page from the button), paid after it (a plan bought within 30 days of the
-- email, counted for the LAST email they got before paying), 15% used (paid at a checkout with their personal 15% on it).
-- "series" = the automatic emails, "win-back" = the one-time email of 25 Dec 2026. Opens include some mail software.
with mails as (
  select 'series' as part, case s.version when 'reminder' then '1 h: reminder' when 'payment_failed' then '1 h: payment didn''t work'
           when 'value' then '24 h: what the plan gives (marketing yes)' when 'plain' then '24 h: plain reminder (marketing no)'
           when 'offer' then '72 h: 15% off (marketing yes)' else s.version end as email,
         r.user_id, s.resend_id, s.sent_at, s.clicked_at, case when s.version = 'offer' then r.id end as offer_source
    from public.checkout_reminder_sends s join public.checkout_reminders r on r.id = s.reminder_id
   where s.resend_id is not null
  union all
  select 'win-back', '15% off, 25 Dec', q.profile_id, q.resend_id, q.sent_at, w.clicked_at, w.id
    from public.email_campaign_queue q left join public.checkout_winback w on w.user_id = q.profile_id
   where q.campaign = 'checkout_winback1' and q.status = 'sent'
), paid as (
  select p.user_id, p.created_at, p.props->>'ref' as ref, o.props->>'offer' as offer
    from public.funnel_events p left join public.funnel_events o on o.event = 'checkout_opened' and o.props->>'ref' = p.props->>'ref'
   where p.event = 'checkout_paid' and coalesce(p.props->>'kind', 'subscription') = 'subscription'
), credited as ( -- each payment belongs to the last email before it
  select distinct on (p.ref) p.ref, m.resend_id
    from paid p join mails m on m.user_id = p.user_id and m.sent_at < p.created_at and m.sent_at > p.created_at - interval '30 days'
   order by p.ref, m.sent_at desc
)
select m.part, m.email,
       count(*) as sent,
       count(*) filter (where exists (select 1 from public.email_events e where e.resend_id = m.resend_id and e.type = 'email.opened')) as opened,
       count(m.clicked_at) as clicked,
       count(*) filter (where exists (select 1 from credited c where c.resend_id = m.resend_id)) as paid_after,
       count(*) filter (where exists (select 1 from public.checkout_offers f join paid p on p.offer = f.id::text where f.source_id = m.offer_source)) as discount_used
  from mails m
 group by 1, 2
 order by 1, 2;
