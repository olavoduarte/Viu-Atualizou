begin;

-- Payment records can be entered from the calendar, including past dates,
-- and removed only through the existing facially verified operation.
create or replace function private.is_verified_action(p_action text)
returns boolean language sql immutable strict set search_path = pg_catalog
as $function$
  select p_action = any (array[
    'CREATE_UPDATE','UPDATE_UPDATE','DELETE_UPDATE','ADD_WARNING','DELETE_WARNING',
    'UPDATE_MEMBER_PHOTO','COCA_REGISTER_PAYMENT','COCA_DELETE_PAYMENT','COCA_REORDER',
    'COCA_ADD_PARTICIPANT','COCA_REMOVE_PARTICIPANT','COCA_SCHEDULE_CREATE','COCA_SCHEDULE_DELETE'
  ]::text[]);
$function$;

alter table private.face_verification_proofs drop constraint if exists face_proofs_action_allowed;
alter table private.face_verification_proofs add constraint face_proofs_action_allowed check (action in (
  'CREATE_UPDATE','UPDATE_UPDATE','DELETE_UPDATE','ADD_WARNING','DELETE_WARNING',
  'UPDATE_MEMBER_PHOTO','COCA_REGISTER_PAYMENT','COCA_DELETE_PAYMENT','COCA_REORDER',
  'COCA_ADD_PARTICIPANT','COCA_REMOVE_PARTICIPANT','COCA_SCHEDULE_CREATE','COCA_SCHEDULE_DELETE'
));

do $migration$
declare
  v_definition text;
begin
  select pg_get_functiondef('private.assert_operation_payload(text,jsonb)'::regprocedure) into v_definition;
  if strpos(v_definition, 'COCA_DELETE_PAYMENT') = 0 then
    v_definition := replace(v_definition,
      'when ''COCA_REORDER'' then',
      'when ''COCA_DELETE_PAYMENT'' then
        perform private.assert_exact_json_keys(p_payload,array[''id'']);
        perform private.require_json_uuid(p_payload,''id'');
      when ''COCA_REORDER'' then');
    execute v_definition;
  end if;
end;
$migration$;

do $migration$
declare
  v_definition text;
begin
  select pg_get_functiondef('public.execute_coca_verified_operation(text,jsonb,text,text)'::regprocedure) into v_definition;
  if strpos(v_definition, 'COCA_DELETE_PAYMENT') = 0 then
    v_definition := replace(v_definition,
      'update public.coca_rotation_state set current_position=mod(v_position+1,v_count),updated_at=v_now where singleton;',
      'if (p_payload->>''paidAt'')::timestamptz >= ((clock_timestamp() at time zone ''America/Sao_Paulo'')::date)::timestamptz then
        update public.coca_rotation_state set current_position=mod(v_position+1,v_count),updated_at=v_now where singleton;
      end if;');
    v_definition := replace(v_definition,
      'when ''COCA_REORDER'' then',
      'when ''COCA_DELETE_PAYMENT'' then
        v_entity_id:=private.require_json_uuid(p_payload,''id'');
        delete from public.coca_payments where id=v_entity_id;
        if not found then raise exception using errcode=''P0002'',message=''coca_payment_not_found''; end if;
        v_result:=jsonb_build_object(''deleted'',true);
      when ''COCA_REORDER'' then');
    execute v_definition;
  end if;
end;
$migration$;

commit;
