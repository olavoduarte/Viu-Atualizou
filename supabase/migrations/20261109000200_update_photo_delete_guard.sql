begin;

-- A exclusão da atualização remove imediatamente o acesso ao arquivo; a
-- limpeza física é executada separadamente e pode ser repetida com segurança.
create or replace function private.inactivate_update_photo()
returns trigger language plpgsql security definer
set search_path = pg_catalog, public, private
as $function$
begin
  update public.update_photos
     set status = 'deletion_pending', deleted_at = clock_timestamp()
   where update_id = old.id and status = 'active';
  return old;
end;
$function$;

create trigger inactivate_update_photo_before_delete
before delete on public.updates
for each row execute function private.inactivate_update_photo();

commit;
