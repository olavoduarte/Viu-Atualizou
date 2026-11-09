begin;

-- Idempotent for local databases that received the initial draft of the foundation.
alter table public.update_photos add column if not exists sha256 text;
alter table public.update_photos drop constraint if exists update_photos_sha256_check;
alter table public.update_photos add constraint update_photos_sha256_check check (sha256 ~ '^[0-9a-f]{64}$');

-- O identificador preparado passa a fazer parte do hash assinado pela facial.
-- Preserva exatamente o payload antigo para publicações sem fotografia.
do $migration$
declare
  v_definition text;
  v_old text := 'perform private.assert_exact_json_keys(p_payload, array[''tipo'',''aula'',''sala'',''local'',''descricao'',''dataHora'']);';
  v_new text := 'if p_payload ? ''photoId'' then
        perform private.assert_exact_json_keys(p_payload, array[''tipo'',''aula'',''sala'',''local'',''descricao'',''dataHora'',''photoId'']);
        perform private.require_json_uuid(p_payload, ''photoId'');
      else
        perform private.assert_exact_json_keys(p_payload, array[''tipo'',''aula'',''sala'',''local'',''descricao'',''dataHora'']);
      end if;';
begin
  select pg_get_functiondef('private.assert_operation_payload(text,jsonb)'::regprocedure) into v_definition;
  if strpos(v_definition, v_old) = 0 then
    if strpos(v_definition, 'if p_payload ? ''photoId'' then') = 0 then
      raise exception 'Unrecognized payload validator. Stop migration rather than weakening validation.';
    end if;
  else
    execute replace(v_definition, v_old, v_new);
  end if;
end;
$migration$;

do $migration$
declare
  v_definition text;
  v_old text := 'v_entity_type := ''update'';';
  v_new text := 'if p_payload ? ''photoId'' then
        update public.update_photos
           set update_id = v_entity_id, status = ''active''
         where id = private.require_json_uuid(p_payload, ''photoId'')
           and member_id = v_actor.id and status = ''pending'' and update_id is null
           and created_at > clock_timestamp() - interval ''1 hour'';
        if not found then
          raise exception using errcode = ''42501'', message = ''prepared_photo_not_owned_or_already_used'';
        end if;
      end if;
      v_entity_type := ''update'';';
begin
  select pg_get_functiondef('public.execute_verified_operation(text,jsonb,text,text)'::regprocedure) into v_definition;
  if strpos(v_definition, v_old) = 0 then
    raise exception 'Unrecognized verified operation. Stop migration.';
  end if;
  if strpos(v_definition, 'created_at > clock_timestamp() - interval ''1 hour''') = 0 then
    if strpos(v_definition, 'prepared_photo_not_owned_or_already_used') > 0 then
      v_definition := replace(v_definition,
        'and member_id = v_actor.id and status = ''pending'' and update_id is null;',
        'and member_id = v_actor.id and status = ''pending'' and update_id is null and created_at > clock_timestamp() - interval ''1 hour'';');
      execute v_definition;
    else
      -- Only the first occurrence is CREATE_UPDATE. Other actions stay unchanged.
      execute overlay(v_definition placing v_new from strpos(v_definition, v_old) for length(v_old));
    end if;
  end if;
end;
$migration$;

commit;
