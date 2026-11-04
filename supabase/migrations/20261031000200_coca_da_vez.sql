begin;

-- Coca da Vez uses the same proof-of-face pipeline as the existing domain
-- operations. The tables are global to the group, never per browser/user.
create table if not exists public.coca_rotation_state (
  singleton boolean primary key default true check (singleton),
  current_position integer not null default 0 check (current_position >= 0),
  updated_at timestamptz not null default now()
);

create table if not exists public.coca_rotation_members (
  member_id uuid primary key references public.members(id) on delete restrict,
  position integer not null unique check (position >= 0),
  created_at timestamptz not null default now()
);

create table if not exists public.coca_payments (
  id uuid primary key default gen_random_uuid(),
  member_id uuid not null references public.members(id) on delete restrict,
  paid_at timestamptz not null,
  note text not null default '',
  recorded_by uuid not null references public.members(id) on delete restrict,
  created_at timestamptz not null default now(),
  constraint coca_payment_note_length check (char_length(note) <= 1000)
);

create index if not exists coca_payments_paid_at_idx
  on public.coca_payments (paid_at desc, created_at desc);

create table if not exists public.coca_schedule (
  id uuid primary key default gen_random_uuid(),
  scheduled_for date not null unique,
  note text not null default '',
  created_by uuid not null references public.members(id) on delete restrict,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  constraint coca_schedule_note_length check (char_length(note) <= 1000)
);

create index if not exists coca_schedule_date_idx
  on public.coca_schedule (scheduled_for);

create table if not exists private.coca_operation_requests (
  id uuid primary key default gen_random_uuid(),
  auth_user_id uuid not null references auth.users(id) on delete cascade,
  idempotency_key text not null,
  action text not null,
  payload_hash bytea not null,
  status text not null default 'pending',
  result jsonb,
  created_at timestamptz not null default now(),
  completed_at timestamptz,
  constraint coca_operation_status_check check (status in ('pending', 'completed')),
  unique (auth_user_id, idempotency_key)
);

insert into public.coca_rotation_state(singleton, current_position)
values (true, 0)
on conflict (singleton) do nothing;

insert into public.coca_rotation_members(member_id, position)
select id, row_number() over (order by created_at, id) - 1
from public.members
where is_active
on conflict (member_id) do nothing;

-- Extend the existing proof whitelist without changing the proof semantics.
create or replace function private.is_verified_action(p_action text)
returns boolean
language sql immutable strict
set search_path = pg_catalog
as $function$
  select p_action = any (array[
    'CREATE_UPDATE', 'UPDATE_UPDATE', 'DELETE_UPDATE', 'ADD_WARNING',
    'DELETE_WARNING', 'UPDATE_MEMBER_PHOTO', 'COCA_REGISTER_PAYMENT',
    'COCA_REORDER', 'COCA_ADD_PARTICIPANT', 'COCA_REMOVE_PARTICIPANT',
    'COCA_SCHEDULE_CREATE', 'COCA_SCHEDULE_DELETE'
  ]::text[]);
$function$;

alter table private.face_verification_proofs
  drop constraint if exists face_proofs_action_allowed;
alter table private.face_verification_proofs
  add constraint face_proofs_action_allowed check (
    action in (
      'CREATE_UPDATE', 'UPDATE_UPDATE', 'DELETE_UPDATE', 'ADD_WARNING',
      'DELETE_WARNING', 'UPDATE_MEMBER_PHOTO', 'COCA_REGISTER_PAYMENT',
      'COCA_REORDER', 'COCA_ADD_PARTICIPANT', 'COCA_REMOVE_PARTICIPANT',
      'COCA_SCHEDULE_CREATE', 'COCA_SCHEDULE_DELETE'
    )
  );

-- The proof issuer calls this validator before issuing a proof. Keep the
-- original payload rules and add strict rules for the Coca actions.
create or replace function private.assert_operation_payload(
  p_action text,
  p_payload jsonb
)
returns void
language plpgsql immutable
set search_path = pg_catalog, public, private
as $function$
declare
  v_tipo text;
  v_photo text;
  v_date text;
  v_value jsonb;
begin
  if not private.is_verified_action(p_action) then
    raise exception using errcode = '22023', message = 'unsupported_verified_action';
  end if;

  case p_action
    when 'CREATE_UPDATE' then
      perform private.assert_exact_json_keys(p_payload, array['tipo', 'aula', 'sala', 'local', 'descricao', 'dataHora']);
      v_tipo := private.require_json_string(p_payload, 'tipo', 80, false);
      perform private.require_json_string(p_payload, 'aula', 200, true);
      perform private.require_json_string(p_payload, 'sala', 120, true);
      perform private.require_json_string(p_payload, 'local', 200, true);
      perform private.require_json_string(p_payload, 'descricao', 4000, true);
      perform private.require_json_timestamp(p_payload, 'dataHora');
    when 'UPDATE_UPDATE' then
      perform private.assert_exact_json_keys(p_payload, array['id', 'tipo', 'aula', 'sala', 'local', 'descricao', 'dataHora']);
      perform private.require_json_uuid(p_payload, 'id');
      v_tipo := private.require_json_string(p_payload, 'tipo', 80, false);
      perform private.require_json_string(p_payload, 'aula', 200, true);
      perform private.require_json_string(p_payload, 'sala', 120, true);
      perform private.require_json_string(p_payload, 'local', 200, true);
      perform private.require_json_string(p_payload, 'descricao', 4000, true);
      perform private.require_json_timestamp(p_payload, 'dataHora');
    when 'DELETE_UPDATE' then
      perform private.assert_exact_json_keys(p_payload, array['id']);
      perform private.require_json_uuid(p_payload, 'id');
    when 'ADD_WARNING' then
      perform private.assert_exact_json_keys(p_payload, array['membroId', 'motivo', 'dataHora']);
      perform private.require_json_uuid(p_payload, 'membroId');
      perform private.require_json_string(p_payload, 'motivo', 2000, false);
      perform private.require_json_timestamp(p_payload, 'dataHora');
    when 'DELETE_WARNING' then
      perform private.assert_exact_json_keys(p_payload, array['id']);
      perform private.require_json_uuid(p_payload, 'id');
    when 'UPDATE_MEMBER_PHOTO' then
      perform private.assert_exact_json_keys(p_payload, array['foto']);
      if p_payload -> 'foto' <> 'null'::jsonb then
        if jsonb_typeof(p_payload -> 'foto') <> 'string' then
          raise exception using errcode = '22023', message = 'operation_payload_foto_must_be_a_string_or_null';
        end if;
        v_photo := p_payload ->> 'foto';
        if octet_length(v_photo) > 2500000 then
          raise exception using errcode = '22023', message = 'operation_payload_foto_is_too_large';
        end if;
        if v_photo !~ '^https://[^[:space:]]+$'
          and v_photo !~ '^data:image/(png|jpeg|webp);base64,[A-Za-z0-9+/=]+$' then
          raise exception using errcode = '22023', message = 'operation_payload_foto_has_invalid_format';
        end if;
      end if;
    when 'COCA_REGISTER_PAYMENT' then
      perform private.assert_exact_json_keys(p_payload, array['memberId', 'paidAt', 'note', 'allowOutOfTurn']);
      perform private.require_json_uuid(p_payload, 'memberId');
      perform private.require_json_timestamp(p_payload, 'paidAt');
      perform private.require_json_string(p_payload, 'note', 1000, true);
      if jsonb_typeof(p_payload -> 'allowOutOfTurn') <> 'boolean' then
        raise exception using errcode = '22023', message = 'operation_payload_allowOutOfTurn_must_be_boolean';
      end if;
    when 'COCA_REORDER' then
      perform private.assert_exact_json_keys(p_payload, array['orderedMemberIds']);
      if jsonb_typeof(p_payload -> 'orderedMemberIds') <> 'array' then
        raise exception using errcode = '22023', message = 'operation_payload_orderedMemberIds_must_be_an_array';
      end if;
      if jsonb_array_length(p_payload -> 'orderedMemberIds') = 0 then
        raise exception using errcode = '22023', message = 'operation_payload_orderedMemberIds_must_not_be_empty';
      end if;
      for v_value in select value from jsonb_array_elements(p_payload -> 'orderedMemberIds') loop
        if jsonb_typeof(v_value) <> 'string' then
          raise exception using errcode = '22023', message = 'operation_payload_orderedMemberIds_must_contain_uuids';
        end if;
        begin
          perform (v_value #>> '{}')::uuid;
        exception when invalid_text_representation then
          raise exception using errcode = '22023', message = 'operation_payload_orderedMemberIds_must_contain_uuids';
        end;
      end loop;
    when 'COCA_ADD_PARTICIPANT', 'COCA_REMOVE_PARTICIPANT' then
      perform private.assert_exact_json_keys(p_payload, array['memberId']);
      perform private.require_json_uuid(p_payload, 'memberId');
    when 'COCA_SCHEDULE_CREATE' then
      perform private.assert_exact_json_keys(p_payload, array['scheduledFor', 'note']);
      v_date := private.require_json_string(p_payload, 'scheduledFor', 10, false);
      perform private.require_json_string(p_payload, 'note', 1000, true);
      begin
        perform v_date::date;
      exception when invalid_text_representation or datetime_field_overflow then
        raise exception using errcode = '22007', message = 'operation_payload_scheduledFor_must_be_a_date';
      end;
    when 'COCA_SCHEDULE_DELETE' then
      perform private.assert_exact_json_keys(p_payload, array['id']);
      perform private.require_json_uuid(p_payload, 'id');
  end case;

  if v_tipo is not null and v_tipo <> all (array[
    'Aula', 'Sala', 'Localização', 'Lanchonete', 'Intervalo',
    'Aula cancelada', 'Indo embora', 'Aviso', 'Outro'
  ]::text[]) then
    raise exception using errcode = '22023', message = 'operation_payload_tipo_is_invalid';
  end if;
end;
$function$;

alter table public.coca_rotation_state enable row level security;
alter table public.coca_rotation_members enable row level security;
alter table public.coca_payments enable row level security;
alter table public.coca_schedule enable row level security;
alter table private.coca_operation_requests enable row level security;

revoke all on public.coca_rotation_state, public.coca_rotation_members, public.coca_payments, public.coca_schedule from public, anon, authenticated;
revoke all on private.coca_operation_requests from public, anon, authenticated;

create or replace function public.get_coca_dashboard()
returns jsonb
language plpgsql security definer
set search_path = pg_catalog, public, private, auth
as $function$
declare
  v_state public.coca_rotation_state%rowtype;
  v_count integer;
  v_current public.members%rowtype;
  v_next public.members%rowtype;
  v_order jsonb;
  v_payments jsonb;
  v_schedule jsonb;
  v_today date := (clock_timestamp() at time zone 'America/Sao_Paulo')::date;
begin
  if auth.uid() is null then
    raise exception using errcode = '28000', message = 'authentication_required';
  end if;

  select * into v_state from public.coca_rotation_state where singleton for update;
  select count(*)::integer into v_count from public.coca_rotation_members;
  if v_count = 0 then
    raise exception using errcode = 'P0002', message = 'coca_rotation_has_no_participants';
  end if;
  v_state.current_position := mod(v_state.current_position, v_count);

  select member.* into v_current
  from public.coca_rotation_members as rotation
  join public.members as member on member.id = rotation.member_id
  where rotation.position = v_state.current_position and member.is_active;
  select member.* into v_next
  from public.coca_rotation_members as rotation
  join public.members as member on member.id = rotation.member_id
  where rotation.position = mod(v_state.current_position + 1, v_count) and member.is_active;

  select coalesce(jsonb_agg(jsonb_build_object(
    'memberId', member.id, 'name', member.nome, 'photo', member.foto,
    'position', rotation.position, 'isCurrent', rotation.position = v_state.current_position
  ) order by rotation.position), '[]'::jsonb)
  into v_order
  from public.coca_rotation_members as rotation
  join public.members as member on member.id = rotation.member_id
  where member.is_active;

  select coalesce(jsonb_agg(jsonb_build_object(
    'id', payment.id, 'memberId', payment.member_id, 'memberName', paid_member.nome,
    'memberPhoto', paid_member.foto, 'paidAt', payment.paid_at, 'note', payment.note,
    'recordedBy', payment.recorded_by, 'recordedByName', actor.nome
  ) order by payment.paid_at desc, payment.created_at desc), '[]'::jsonb)
  into v_payments
  from public.coca_payments as payment
  join public.members as paid_member on paid_member.id = payment.member_id
  join public.members as actor on actor.id = payment.recorded_by;

  with future_dates as (
    select schedule.*, row_number() over (order by schedule.scheduled_for, schedule.id) - 1 as offset
    from public.coca_schedule as schedule
    where schedule.scheduled_for >= v_today - 31
  )
  select coalesce(jsonb_agg(jsonb_build_object(
    'id', dates.id, 'scheduledFor', dates.scheduled_for, 'note', dates.note,
    'memberId', assigned.id, 'memberName', assigned.nome, 'memberPhoto', assigned.foto,
    'past', dates.scheduled_for < v_today
  ) order by dates.scheduled_for, dates.id), '[]'::jsonb)
  into v_schedule
  from future_dates as dates
  join public.coca_rotation_members as rotation
    on rotation.position = mod(v_state.current_position + dates.offset, v_count)
  join public.members as assigned on assigned.id = rotation.member_id;

  return jsonb_build_object(
    'current', jsonb_build_object('memberId', v_current.id, 'name', v_current.nome, 'photo', v_current.foto),
    'next', jsonb_build_object('memberId', v_next.id, 'name', v_next.nome, 'photo', v_next.foto),
    'order', v_order, 'payments', v_payments, 'schedule', v_schedule,
    'today', v_today, 'currentPosition', v_state.current_position
  );
end;
$function$;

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
  on conflict (auth_user_id, idempotency_key) do nothing
  returning * into v_request;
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
      update public.coca_rotation_members set position = position + 10000;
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
      insert into public.coca_rotation_members(member_id, position) select v_member_id, coalesce(max(position) + 1, 0) from public.coca_rotation_members;
      v_result := jsonb_build_object('added', true);
    when 'COCA_REMOVE_PARTICIPANT' then
      v_member_id := private.require_json_uuid(p_payload, 'memberId');
      if v_count <= 1 then raise exception using errcode = '22023', message = 'coca_rotation_requires_one_participant'; end if;
      delete from public.coca_rotation_members where member_id = v_member_id;
      if not found then raise exception using errcode = 'P0002', message = 'coca_participant_not_found'; end if;
      v_index := 0;
      for v_member_id in select member_id from public.coca_rotation_members order by position loop
        update public.coca_rotation_members set position = v_index where member_id = v_member_id;
        v_index := v_index + 1;
      end loop;
      update public.coca_rotation_state set current_position = least(current_position, v_index - 1), updated_at = v_now where singleton;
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

grant execute on function public.get_coca_dashboard() to authenticated;
grant execute on function public.execute_coca_verified_operation(text, jsonb, text, text) to authenticated;

commit;
