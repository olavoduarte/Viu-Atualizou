begin;

-- The database requires every UPDATE to include a WHERE clause. During reorder,
-- first move all current positions out of the destination range, then assign
-- the requested positions one member at a time.
create or replace function public.execute_coca_verified_operation(
  p_action text,
  p_payload jsonb,
  p_verification_token text,
  p_idempotency_key text
)
returns jsonb
language plpgsql security definer
set search_path = pg_catalog, public, private, auth, extensions
as $function$
declare
  v_auth uuid := auth.uid();
  v_actor public.members%rowtype;
  v_proof private.face_verification_proofs%rowtype;
  v_request private.coca_operation_requests%rowtype;
  v_state public.coca_rotation_state%rowtype;
  v_count integer;
  v_payload_hash bytea;
  v_entity_id uuid;
  v_result jsonb;
  v_current_member uuid;
  v_member_id uuid;
  v_position integer;
  v_index integer;
  v_item jsonb;
  v_now timestamptz := clock_timestamp();
begin
  if v_auth is null then raise exception using errcode = '28000', message = 'authentication_required'; end if;
  perform private.assert_operation_payload(p_action, p_payload);
  if p_idempotency_key is null or char_length(btrim(p_idempotency_key)) not between 8 and 160 then
    raise exception using errcode = '22023', message = 'invalid_idempotency_key';
  end if;
  select * into v_actor from public.members where auth_user_id = v_auth and is_active for share;
  if not found then raise exception using errcode = '42501', message = 'active_member_for_session_not_found'; end if;
  v_payload_hash := private.hash_payload(p_payload);

  insert into private.coca_operation_requests(auth_user_id, idempotency_key, action, payload_hash)
  values (v_auth, btrim(p_idempotency_key), p_action, v_payload_hash)
  on conflict (auth_user_id, idempotency_key) do nothing returning * into v_request;
  if not found then
    select * into v_request from private.coca_operation_requests
    where auth_user_id = v_auth and idempotency_key = btrim(p_idempotency_key) for update;
    if v_request.action <> p_action or v_request.payload_hash <> v_payload_hash then
      raise exception using errcode = '22023', message = 'idempotency_key_payload_mismatch';
    end if;
    if v_request.status = 'completed' then return jsonb_set(v_request.result, '{replayed}', 'true'::jsonb, true); end if;
    raise exception using errcode = '40001', message = 'operation_request_is_already_pending';
  end if;

  select * into v_proof from private.face_verification_proofs
  where token_hash = private.hash_token(p_verification_token) for update;
  if not found or v_proof.auth_user_id <> v_auth or v_proof.member_id <> v_actor.id
     or v_proof.action <> p_action or v_proof.payload_hash <> v_payload_hash
     or v_proof.used_at is not null or v_proof.expires_at <= v_now then
    raise exception using errcode = '42501', message = 'invalid_or_expired_face_verification';
  end if;
  update private.face_verification_proofs set used_at = v_now where id = v_proof.id;

  select * into v_state from public.coca_rotation_state where singleton for update;
  select count(*)::integer into v_count from public.coca_rotation_members;
  if v_count = 0 then raise exception using errcode = 'P0002', message = 'coca_rotation_has_no_participants'; end if;

  case p_action
    when 'COCA_REGISTER_PAYMENT' then
      v_member_id := private.require_json_uuid(p_payload, 'memberId');
      select position into v_position from public.coca_rotation_members where member_id = v_member_id;
      if not found then raise exception using errcode = 'P0002', message = 'coca_payment_member_not_found'; end if;
      v_current_member := (select member_id from public.coca_rotation_members where position = mod(v_state.current_position, v_count));
      if v_member_id <> v_current_member and coalesce((p_payload ->> 'allowOutOfTurn')::boolean, false) = false then
        raise exception using errcode = '22023', message = 'coca_payment_is_out_of_turn';
      end if;
      insert into public.coca_payments(member_id, paid_at, note, recorded_by)
      values (v_member_id, (p_payload ->> 'paidAt')::timestamptz, btrim(p_payload ->> 'note'), v_actor.id)
      returning id into v_entity_id;
      update public.coca_rotation_state set current_position = mod(v_position + 1, v_count), updated_at = v_now where singleton;
      v_result := jsonb_build_object('paymentId', v_entity_id, 'nextPosition', mod(v_position + 1, v_count));
    when 'COCA_REORDER' then
      v_current_member := (select member_id from public.coca_rotation_members where position = mod(v_state.current_position, v_count));
      update public.coca_rotation_members set position = position + 10000 where position < 10000;
      v_index := 0;
      for v_item in select value from jsonb_array_elements(p_payload -> 'orderedMemberIds') loop
        v_member_id := (v_item #>> '{}')::uuid;
        if not exists (select 1 from public.coca_rotation_members where member_id = v_member_id) then
          raise exception using errcode = 'P0002', message = 'coca_reorder_member_not_found';
        end if;
        update public.coca_rotation_members set position = v_index where member_id = v_member_id;
        v_index := v_index + 1;
      end loop;
      if v_index <> v_count or (select count(*) from public.coca_rotation_members where position < 10000) <> v_count then
        raise exception using errcode = '22023', message = 'coca_reorder_must_include_all_members_once';
      end if;
      select position into v_position from public.coca_rotation_members where member_id = v_current_member;
      update public.coca_rotation_state set current_position = v_position, updated_at = v_now where singleton;
      v_result := jsonb_build_object('reordered', true);
    when 'COCA_ADD_PARTICIPANT' then
      v_member_id := private.require_json_uuid(p_payload, 'memberId');
      if not exists (select 1 from public.members where id = v_member_id and is_active) then raise exception using errcode = 'P0002', message = 'coca_participant_not_found'; end if;
      if exists (select 1 from public.coca_rotation_members where member_id = v_member_id) then raise exception using errcode = '23505', message = 'coca_participant_already_exists'; end if;
      insert into public.coca_rotation_members(member_id, position)
      select v_member_id, coalesce(max(position) + 1, 0) from public.coca_rotation_members;
      v_result := jsonb_build_object('added', true);
    when 'COCA_REMOVE_PARTICIPANT' then
      v_member_id := private.require_json_uuid(p_payload, 'memberId');
      if v_count <= 1 then raise exception using errcode = '22023', message = 'coca_rotation_requires_one_participant'; end if;
      select position into v_position from public.coca_rotation_members where member_id = v_member_id;
      if not found then raise exception using errcode = 'P0002', message = 'coca_participant_not_found'; end if;
      delete from public.coca_rotation_members where member_id = v_member_id;
      update public.coca_rotation_members set position = position - 1 where position > v_position;
      update public.coca_rotation_state set current_position = least(current_position, v_count - 2), updated_at = v_now where singleton;
      v_result := jsonb_build_object('removed', true);
    when 'COCA_SCHEDULE_CREATE' then
      insert into public.coca_schedule(scheduled_for, note, created_by)
      values ((p_payload ->> 'scheduledFor')::date, btrim(p_payload ->> 'note'), v_actor.id)
      returning id into v_entity_id;
      v_result := jsonb_build_object('scheduleId', v_entity_id);
    when 'COCA_SCHEDULE_DELETE' then
      v_entity_id := private.require_json_uuid(p_payload, 'id');
      delete from public.coca_schedule where id = v_entity_id;
      if not found then raise exception using errcode = 'P0002', message = 'coca_schedule_not_found'; end if;
      v_result := jsonb_build_object('deleted', true);
  end case;

  insert into public.audit_logs(user_id, auth_user_id, action, entity, entity_id, facial_verified, verification_proof_id, idempotency_key, details)
  values (v_actor.id, v_auth, p_action, 'coca', v_entity_id, true, v_proof.id, btrim(p_idempotency_key), jsonb_build_object('payload_sha256', encode(v_payload_hash, 'hex')))
  returning id into v_entity_id;
  v_result := v_result || jsonb_build_object('auditLogId', v_entity_id, 'replayed', false);
  update private.coca_operation_requests set status = 'completed', result = v_result, completed_at = v_now where id = v_request.id;
  return v_result;
end;
$function$;

grant execute on function public.execute_coca_verified_operation(text, jsonb, text, text) to authenticated;

commit;
