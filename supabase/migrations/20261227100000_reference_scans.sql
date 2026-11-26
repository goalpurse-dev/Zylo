-- REFERENCE VIDEOS (owner 2026-11-26): one row per scan of a reference video. The scan runs on a render-app machine
-- (render-worker/src/scan) started by reference-api; the result is the breakdown JSON. A file already scanned (same
-- sha256) is never scanned again: its breakdown is reused. Uploaded / imported files and the shot thumbnails are
-- deleted after 72 hours (reference-api "cleanup", called by the cron below); the breakdown JSON stays.
-- NOT RUN BY CLAUDE: the owner runs it.

create table if not exists public.reference_scans (
  id               uuid primary key default gen_random_uuid(),
  user_id          uuid not null references auth.users (id) on delete cascade,
  hash             text,                                   -- sha256 of the video file (the cache key)
  source           jsonb not null default '{}'::jsonb,     -- { kind: upload | link, path?, url?, site? }
  status           text not null default 'queued' check (status in ('queued', 'scanning', 'done', 'failed')),
  step             text not null default 'queued',         -- the progress step (_shared/reference/job.js SCAN_STEPS)
  error            text,
  breakdown        jsonb,
  cost_usd         numeric(10, 4) not null default 0,      -- what the scan cost us (transcript + vision + machine)
  cached_from      uuid references public.reference_scans (id) on delete set null,
  files            jsonb not null default '[]'::jsonb,     -- storage paths to delete after 72 h (upload, thumbnails, sheet)
  files_deleted_at timestamptz,
  created_at       timestamptz not null default now(),
  started_at       timestamptz,
  finished_at      timestamptz
);
create index if not exists reference_scans_user_day on public.reference_scans (user_id, created_at desc);
create index if not exists reference_scans_hash_done on public.reference_scans (hash) where status = 'done';
create index if not exists reference_scans_files_due on public.reference_scans (created_at) where files_deleted_at is null;

alter table public.reference_scans enable row level security;
-- the page reads its own scans (the breakdown and the progress); every write goes through reference-api
drop policy if exists "reference_scans: read own" on public.reference_scans;
create policy "reference_scans: read own" on public.reference_scans for select to authenticated using (auth.uid() = user_id);
grant select on public.reference_scans to authenticated;

-- the thumbnails and the contact sheet (private: the page gets signed links from reference-api)
insert into storage.buckets (id, name, public) values ('reference-scans', 'reference-scans', false) on conflict (id) do nothing;

-- the 72-hour cleanup: every hour, reference-api deletes the files of scans older than 72 h
-- (the function URL and its secret come from the vault, like ops-health: reference_api_url, reference_cleanup_secret)
do $$
begin
  if exists (select 1 from pg_extension where extname = 'pg_cron') then
    perform cron.unschedule(jobid) from cron.job where jobname = 'reference-cleanup';
    perform cron.schedule('reference-cleanup', '17 * * * *', $cron$
      select net.http_post(
        url := (select decrypted_secret from vault.decrypted_secrets where name = 'reference_api_url'),
        headers := jsonb_build_object('content-type', 'application/json', 'x-cleanup-secret', (select decrypted_secret from vault.decrypted_secrets where name = 'reference_cleanup_secret')),
        body := '{"action":"cleanup"}'::jsonb
      );
    $cron$);
  end if;
end $$;
