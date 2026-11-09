begin;

-- A transação de DELETE_UPDATE já inativa a foto antes de apagar o registro.
-- Um lease impede que duas Edge Functions limpem o mesmo arquivo em paralelo.
alter table public.update_photos
  add column cleanup_token uuid,
  add column cleanup_locked_until timestamptz not null default 'epoch',
  add column cleanup_next_attempt_at timestamptz not null default 'epoch',
  add column cleanup_attempts integer not null default 0 check (cleanup_attempts >= 0);

create index update_photos_cleanup_ready
  on public.update_photos(cleanup_next_attempt_at, cleanup_locked_until)
  where status = 'deletion_pending';

-- The job is harmless until the project URL and server key exist in Vault.
-- Never put either secret in this migration or in frontend variables.
create extension if not exists pg_cron with schema pg_catalog;
create extension if not exists pg_net with schema extensions;

create or replace function private.dispatch_update_photo_cleanup()
returns void language plpgsql security definer
set search_path = pg_catalog, public, private, vault, net
as $function$
declare
  v_url text;
  v_key text;
begin
  select decrypted_secret into v_url from vault.decrypted_secrets where name = 'update_photo_cleanup_project_url' limit 1;
  select decrypted_secret into v_key from vault.decrypted_secrets where name = 'update_photo_cleanup_service_key' limit 1;
  if nullif(v_url, '') is null or nullif(v_key, '') is null then return; end if;
  perform net.http_post(
    url := rtrim(v_url, '/') || '/functions/v1/update-photo-cleanup',
    headers := jsonb_build_object('Content-Type','application/json','apikey',v_key,'Authorization','Bearer ' || v_key),
    body := '{}'::jsonb
  );
end;
$function$;

revoke all on function private.dispatch_update_photo_cleanup() from public, anon, authenticated;

select cron.schedule(
  'viu-update-photo-cleanup', '*/5 * * * *',
  'select private.dispatch_update_photo_cleanup()'
);

commit;
