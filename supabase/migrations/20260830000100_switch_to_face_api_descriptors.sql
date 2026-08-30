begin;

create or replace function private.face_descriptor_distance(
  p_left jsonb,
  p_right jsonb
)
returns numeric
language plpgsql
immutable
strict
set search_path = pg_catalog
as $function$
declare
  v_distance double precision;
begin
  if jsonb_typeof(p_left) <> 'array'
    or jsonb_typeof(p_right) <> 'array'
    or jsonb_array_length(p_left) <> 128
    or jsonb_array_length(p_right) <> 128 then
    raise exception using errcode = '22023', message = 'invalid_face_descriptor';
  end if;

  select sqrt(sum(power((left_item.value #>> '{}')::double precision - (right_item.value #>> '{}')::double precision, 2)))
  into v_distance
  from jsonb_array_elements(p_left) with ordinality as left_item(value, index)
  join jsonb_array_elements(p_right) with ordinality as right_item(value, index)
    on right_item.index = left_item.index;

  return coalesce(v_distance, 999)::numeric;
end;
$function$;

create or replace function public.get_face_enrollment_for_auth_user(
  p_auth_user_id uuid
)
returns jsonb
language plpgsql
security definer
set search_path = pg_catalog, public, private, auth
as $function$
declare
  v_result jsonb;
begin
  perform private.assert_service_role();

  select jsonb_build_object(
    'member_id', member.id,
    'nome', member.nome,
    'email', member.email,
    'facial_registered_at', member.facial_registered_at,
    'last_sign_in_at', auth_user.last_sign_in_at,
    'has_enrollment', enrollment.id is not null,
    'enrollment_id', enrollment.id,
    'provider', enrollment.provider,
    'provider_person_id', enrollment.provider_person_id,
    'provider_persisted_face_id', enrollment.provider_persisted_face_id,
    'model_version', enrollment.model_version,
    'provider_metadata', enrollment.provider_metadata
  )
  into v_result
  from public.members as member
  join auth.users as auth_user on auth_user.id = member.auth_user_id
  left join private.face_enrollments as enrollment
    on enrollment.member_id = member.id
   and enrollment.revoked_at is null
  where member.auth_user_id = p_auth_user_id
    and member.is_active;

  if v_result is null then
    raise exception using errcode = 'P0002', message = 'active_member_for_auth_user_not_found';
  end if;

  return v_result;
end;
$function$;

create or replace function public.find_face_descriptor_match(
  p_auth_user_id uuid,
  p_descriptor jsonb,
  p_include_self boolean default false
)
returns jsonb
language plpgsql
security definer
set search_path = pg_catalog, public, private, auth
as $function$
declare
  v_result jsonb;
begin
  perform private.assert_service_role();

  select jsonb_build_object(
    'member_id', member.id,
    'provider_person_id', enrollment.provider_person_id,
    'distance', match.distance
  )
  into v_result
  from private.face_enrollments as enrollment
  join public.members as member on member.id = enrollment.member_id
  cross join lateral (
    select private.face_descriptor_distance(
      p_descriptor,
      enrollment.provider_metadata -> 'descriptor'
    ) as distance
  ) as match
  where enrollment.revoked_at is null
    and enrollment.provider = 'face-api-descriptor'
    and jsonb_typeof(enrollment.provider_metadata -> 'descriptor') = 'array'
    and (p_include_self or member.auth_user_id is distinct from p_auth_user_id)
  order by match.distance asc
  limit 1;

  return v_result;
end;
$function$;

create or replace function public.commit_face_registration(
  p_auth_user_id uuid,
  p_provider text,
  p_provider_person_id text,
  p_provider_persisted_face_id text,
  p_provider_metadata jsonb,
  p_reauthenticated_at timestamptz
)
returns jsonb
language plpgsql
security definer
set search_path = pg_catalog, public, private, auth
as $function$
declare
  v_member public.members%rowtype;
  v_previous private.face_enrollments%rowtype;
  v_enrollment private.face_enrollments%rowtype;
  v_last_sign_in_at timestamptz;
  v_is_reenrollment boolean := false;
  v_now timestamptz := clock_timestamp();
  v_audit_id uuid;
begin
  perform private.assert_service_role();

  if p_provider is null or p_provider !~ '^[a-z0-9_-]{1,80}$' then
    raise exception using errcode = '22023', message = 'invalid_face_provider';
  end if;
  if char_length(btrim(coalesce(p_provider_person_id, ''))) not between 1 and 200 then
    raise exception using errcode = '22023', message = 'invalid_provider_person_id';
  end if;
  if char_length(btrim(coalesce(p_provider_persisted_face_id, ''))) not between 1 and 200 then
    raise exception using errcode = '22023', message = 'invalid_provider_persisted_face_id';
  end if;
  if jsonb_typeof(coalesce(p_provider_metadata, '{}'::jsonb)) <> 'object' then
    raise exception using errcode = '22023', message = 'invalid_provider_metadata';
  end if;

  select member.* into v_member
  from public.members as member
  where member.auth_user_id = p_auth_user_id
    and member.is_active
  for update;

  if not found then
    raise exception using errcode = 'P0002', message = 'active_member_for_auth_user_not_found';
  end if;

  select auth_user.last_sign_in_at into v_last_sign_in_at
  from auth.users as auth_user
  where auth_user.id = p_auth_user_id;

  select * into v_previous
  from private.face_enrollments
  where member_id = v_member.id
    and revoked_at is null
  for update;

  if found then
    v_is_reenrollment := true;
    if v_last_sign_in_at is null
      or v_last_sign_in_at < v_now - interval '10 minutes'
      or p_reauthenticated_at is null
      or p_reauthenticated_at < v_now - interval '10 minutes'
      or p_reauthenticated_at > v_now + interval '30 seconds' then
      raise exception using errcode = '42501', message = 'recent_reauthentication_required_for_face_reenrollment';
    end if;

    update private.face_enrollments
    set revoked_at = v_now
    where id = v_previous.id;
  end if;

  insert into private.face_enrollments (
    member_id,
    provider,
    provider_person_id,
    provider_persisted_face_id,
    model_version,
    provider_metadata,
    enrolled_at,
    replaced_enrollment_id
  ) values (
    v_member.id,
    p_provider,
    btrim(p_provider_person_id),
    btrim(p_provider_persisted_face_id),
    coalesce(nullif(btrim(p_provider_metadata ->> 'modelVersion'), ''), 'face-api.js@0.22.2'),
    p_provider_metadata,
    v_now,
    case when v_is_reenrollment then v_previous.id else null end
  )
  returning * into v_enrollment;

  update public.members
  set facial_registered_at = v_now
  where id = v_member.id;

  insert into public.audit_logs (
    user_id,
    auth_user_id,
    action,
    entity,
    entity_id,
    facial_verified,
    details
  ) values (
    v_member.id,
    p_auth_user_id,
    case when v_is_reenrollment then 'REENROLL_FACE' else 'REGISTER_FACE' end,
    'face_enrollment',
    v_enrollment.id,
    false,
    jsonb_build_object(
      'provider', p_provider,
      'model_version', coalesce(nullif(btrim(p_provider_metadata ->> 'modelVersion'), ''), 'face-api.js@0.22.2'),
      'replaced_enrollment_id', case when v_is_reenrollment then v_previous.id else null end,
      'recent_sign_in_checked', v_is_reenrollment
    )
  )
  returning id into v_audit_id;

  return jsonb_build_object(
    'member_id', v_member.id,
    'enrollment_id', v_enrollment.id,
    'facial_registered_at', v_now,
    'reenrollment', v_is_reenrollment,
    'audit_log_id', v_audit_id
  );
end;
$function$;

revoke all on function public.get_face_enrollment_for_auth_user(uuid) from public, anon, authenticated;
revoke all on function public.find_face_descriptor_match(uuid, jsonb, boolean) from public, anon, authenticated;
revoke all on function public.commit_face_registration(uuid, text, text, text, jsonb, timestamptz) from public, anon, authenticated;

grant execute on function public.get_face_enrollment_for_auth_user(uuid) to service_role;
grant execute on function public.find_face_descriptor_match(uuid, jsonb, boolean) to service_role;
grant execute on function public.commit_face_registration(uuid, text, text, text, jsonb, timestamptz) to service_role;

commit;
