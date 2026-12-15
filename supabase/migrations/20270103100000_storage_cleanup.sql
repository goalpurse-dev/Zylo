-- STORAGE CLEANUP (owner 2026-12-16). Run by the owner. Safe to run twice.
--  1. "files expired" marks on the rows the site shows (Creations, Clipping): the page shows "Expired" instead of a broken player
--  2. backfill: rows whose files are already gone (the one-off cleanup of 2026-12-16) get marked now
--  3. a log table of each daily run
--  4. the daily cron job: 03:30 UTC -> the storage-cleanup function (same vault secrets as ops-health / scary-followup)
-- Deleting itself happens ONLY in the function, through the Storage API (never by deleting storage.objects rows).

-- 1. marks (nullable, no default: instant on big tables)
alter table public.jobs add column if not exists files_expired_at timestamptz;
alter table public.clip_jobs add column if not exists files_expired_at timestamptz;
alter table public.clip_jobs add column if not exists source_expired_at timestamptz;
alter table public.long_form_render_jobs add column if not exists files_expired_at timestamptz;
alter table public.blocky_worlds_runs add column if not exists files_expired_at timestamptz;

-- 2. backfill (only rows old enough for the rules, and only when the file is really gone)
update public.jobs j set files_expired_at = now()
where j.files_expired_at is null
  and j.created_at < now() - interval '30 days'
  and j.result_url ~ '/generated/runware/(images|videos)/'
  and not exists (select 1 from storage.objects o where o.bucket_id = 'generated' and o.name = substring(j.result_url from '/generated/(runware/(?:images|videos)/[^?#]+)'));

update public.long_form_render_jobs r set files_expired_at = now()
where r.files_expired_at is null and r.output_path is not null
  and not exists (select 1 from storage.objects o where o.bucket_id = 'long-form-renders' and o.name = r.output_path);

update public.blocky_worlds_runs w set files_expired_at = now()
where w.files_expired_at is null and w.status = 'done' and coalesce(w.files->>'final', '') <> ''
  and not exists (select 1 from storage.objects o where o.bucket_id = 'blocky-worlds-renders' and o.name = w.files->>'final');

update public.clip_jobs c set files_expired_at = now()
where c.files_expired_at is null and c.video_path is not null and c.video_path not like 'r2:%'
  and not exists (select 1 from storage.objects o where o.bucket_id = 'clipping' and o.name = c.video_path);

-- 3. one row per run (the function writes it; service role only)
create table if not exists public.storage_cleanup_runs (
  id bigserial primary key,
  at timestamptz not null default now(),
  dry boolean not null,
  files integer not null default 0,
  gb numeric(10, 2) not null default 0,
  marked integer not null default 0,
  by_rule jsonb,
  kept jsonb,
  errors jsonb,
  stopped_early boolean not null default false
);
alter table public.storage_cleanup_runs enable row level security;
revoke all on public.storage_cleanup_runs from anon, authenticated;

-- 4. the daily job
create or replace function private.trigger_storage_cleanup()
returns void
language plpgsql
security definer
set search_path to ''
as $$
declare secret text; fn_url text;
begin
  select decrypted_secret into secret from vault.decrypted_secrets where name = 'ops_health_secret' limit 1;
  select decrypted_secret into fn_url from vault.decrypted_secrets where name = 'ops_health_url' limit 1;
  if secret is null or fn_url is null or fn_url !~ '/ops-health$' then
    return;
  end if;
  perform net.http_post(
    url := regexp_replace(fn_url, '/ops-health$', '/storage-cleanup'),
    headers := jsonb_build_object('Content-Type', 'application/json', 'x-ops-secret', secret),
    body := jsonb_build_object('action', 'run', 'background', true),
    timeout_milliseconds := 30000
  );
end;
$$;
revoke all on function private.trigger_storage_cleanup() from public, anon, authenticated;

select cron.unschedule('storage-cleanup') where exists (select 1 from cron.job where jobname = 'storage-cleanup');
select cron.schedule('storage-cleanup', '30 3 * * *', 'select private.trigger_storage_cleanup();');
