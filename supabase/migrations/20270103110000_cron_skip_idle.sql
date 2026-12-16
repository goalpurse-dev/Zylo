-- CRONS: NO CALL WHEN THERE IS NOTHING TO DO (owner 2026-12-16: Edge Function calls over the plan's 2M/month).
-- Not run yet: the owner runs it. Safe to run twice.
--
-- long-form-script-advance and long-form-research-advance run every minute and called their Edge Function every
-- minute (~1,440 calls a day each) even when no script or research was being made. Those functions only claim a row
-- that is 'drafting' / 'researching' (claim_long_form_script_stage / claim_long_form_research_stage); with none, the
-- call answers {claimed:false} and does nothing else. So the trigger now asks the table first and skips the call
-- when no row is in that state (the same "nothing running: no call at all" pattern as the Fruit / Blocky reconcile
-- and the Blocky Worlds sweeper). A row that appears is picked up within a minute, as before.
--
-- The rest of the trigger is byte-for-byte the live definition (pg_get_functiondef, 2026-12-16).

CREATE OR REPLACE FUNCTION private.trigger_long_form_script_advance()
 RETURNS bigint
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'private', 'public', 'vault'
AS $function$
declare
  v_url text;
  v_secret text;
  v_request_id bigint;
begin
  -- nothing being drafted: no call at all
  if not exists (select 1 from public.long_form_script_versions where status = 'drafting') then
    return null;
  end if;

  select decrypted_secret into v_url from vault.decrypted_secrets
    where name = 'long_form_script_advance_url' order by created_at desc limit 1;
  select decrypted_secret into v_secret from vault.decrypted_secrets
    where name = 'long_form_script_advance_secret' order by created_at desc limit 1;

  if nullif(v_url, '') is null or nullif(v_secret, '') is null then
    raise exception 'LONG_FORM_SCRIPT_ADVANCE_VAULT_SECRETS_MISSING';
  end if;

  select net.http_post(
    url     => v_url,
    headers => jsonb_build_object(
      'content-type', 'application/json',
      'x-cron-secret', v_secret
    ),
    body    => '{}'::jsonb
  ) into v_request_id;

  return v_request_id;
end;
$function$;

CREATE OR REPLACE FUNCTION private.trigger_long_form_research_advance()
 RETURNS bigint
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'private', 'public', 'vault'
AS $function$
declare
  v_url text;
  v_secret text;
  v_request_id bigint;
begin
  -- nothing being researched: no call at all
  if not exists (select 1 from public.long_form_research_versions where status = 'researching') then
    return null;
  end if;

  select decrypted_secret into v_url from vault.decrypted_secrets
    where name = 'long_form_research_advance_url' order by created_at desc limit 1;
  select decrypted_secret into v_secret from vault.decrypted_secrets
    where name = 'long_form_research_advance_secret' order by created_at desc limit 1;

  if nullif(v_url, '') is null or nullif(v_secret, '') is null then
    raise exception 'LONG_FORM_RESEARCH_ADVANCE_VAULT_SECRETS_MISSING';
  end if;

  select net.http_post(
    url     => v_url,
    headers => jsonb_build_object(
      'content-type', 'application/json',
      'x-cron-secret', v_secret
    ),
    body    => '{}'::jsonb
  ) into v_request_id;

  return v_request_id;
end;
$function$;
