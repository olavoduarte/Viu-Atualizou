begin;

create schema if not exists extensions;
create extension if not exists pgcrypto with schema extensions;
create schema if not exists private;

revoke all on schema private from public, anon, authenticated;

set local search_path = pg_catalog, public, private, extensions;

create table if not exists public.members (
  id uuid primary key default gen_random_uuid(),
  slug text not null unique,
  auth_user_id uuid unique references auth.users(id) on delete set null,
  nome text not null,
  email text,
  role text not null default 'member',
  foto text,
  facial_registered_at timestamptz,
  is_active boolean not null default true,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  constraint members_slug_format check (slug ~ '^[a-z0-9]+(?:-[a-z0-9]+)*$'),
  constraint members_nome_length check (char_length(btrim(nome)) between 1 and 160),
  constraint members_email_length check (email is null or char_length(email) between 3 and 320),
  constraint members_role_allowed check (role in ('admin', 'member')),
  constraint members_foto_size check (foto is null or octet_length(foto) <= 2500000)
);

create unique index if not exists members_email_lower_unique
  on public.members (lower(email))
  where email is not null;

create table if not exists public.updates (
  id uuid primary key default gen_random_uuid(),
  legacy_id text unique,
  legacy_checksum bytea,
  member_id uuid not null references public.members(id) on delete restrict,
  tipo text not null,
  aula text not null default '',
  sala text not null default '',
  local text not null default '',
  descricao text not null default '',
  data_hora timestamptz not null default now(),
  source text not null default 'verified_operation',
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  constraint updates_tipo_allowed check (
    tipo in (
      'Aula',
      'Sala',
      'Localização',
      'Lanchonete',
      'Intervalo',
      'Aula cancelada',
      'Indo embora',
      'Aviso',
      'Outro'
    )
  ),
  constraint updates_aula_length check (char_length(aula) <= 200),
  constraint updates_sala_length check (char_length(sala) <= 120),
  constraint updates_local_length check (char_length(local) <= 200),
  constraint updates_descricao_length check (char_length(descricao) <= 4000),
  constraint updates_source_allowed check (source in ('verified_operation', 'legacy_import'))
);

create index if not exists updates_member_data_hora_idx
  on public.updates (member_id, data_hora desc);
create index if not exists updates_data_hora_idx
  on public.updates (data_hora desc);

create table if not exists public.warnings (
  id uuid primary key default gen_random_uuid(),
  legacy_id text unique,
  legacy_checksum bytea,
  member_id uuid not null references public.members(id) on delete restrict,
  applied_by uuid not null references public.members(id) on delete restrict,
  motivo text not null,
  data_hora timestamptz not null default now(),
  source text not null default 'verified_operation',
  created_at timestamptz not null default now(),
  constraint warnings_motivo_length check (char_length(btrim(motivo)) between 1 and 2000),
  constraint warnings_source_allowed check (source in ('verified_operation', 'legacy_import'))
);

create index if not exists warnings_member_data_hora_idx
  on public.warnings (member_id, data_hora desc);
create index if not exists warnings_applied_by_idx
  on public.warnings (applied_by, data_hora desc);

create table if not exists public.audit_logs (
  id uuid primary key default gen_random_uuid(),
  user_id uuid references public.members(id) on delete set null,
  auth_user_id uuid references auth.users(id) on delete set null,
  action text not null,
  entity text not null,
  entity_id uuid,
  facial_verified boolean not null default false,
  verification_proof_id uuid,
  idempotency_key text,
  details jsonb not null default '{}'::jsonb,
  created_at timestamptz not null default now(),
  constraint audit_logs_action_length check (char_length(action) between 1 and 80),
  constraint audit_logs_entity_length check (char_length(entity) between 1 and 80),
  constraint audit_logs_details_object check (jsonb_typeof(details) = 'object')
);

create index if not exists audit_logs_user_created_idx
  on public.audit_logs (user_id, created_at desc);
create index if not exists audit_logs_entity_idx
  on public.audit_logs (entity, entity_id, created_at desc);

create table if not exists public.scheduled_messages (
  id uuid primary key default gen_random_uuid(),
  created_by uuid not null references public.members(id) on delete restrict,
  message text not null,
  scheduled_at timestamptz not null,
  status text not null default 'pending',
  sent_at timestamptz,
  cancelled_at timestamptz,
  failure_code text,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  constraint scheduled_messages_message_length check (char_length(btrim(message)) between 1 and 4000),
  constraint scheduled_messages_status_allowed check (status in ('pending', 'sent', 'cancelled', 'failed'))
);

create index if not exists scheduled_messages_pending_idx
  on public.scheduled_messages (scheduled_at)
  where status = 'pending';

create table if not exists private.face_enrollments (
  id uuid primary key default gen_random_uuid(),
  member_id uuid not null references public.members(id) on delete cascade,
  provider text not null,
  provider_person_id text not null,
  provider_persisted_face_id text not null,
  model_version text not null,
  provider_metadata jsonb not null default '{}'::jsonb,
  enrolled_at timestamptz not null default now(),
  revoked_at timestamptz,
  replaced_enrollment_id uuid references private.face_enrollments(id) on delete set null,
  created_at timestamptz not null default now(),
  constraint face_enrollments_provider_length check (char_length(provider) between 1 and 80),
  constraint face_enrollments_person_id_length check (char_length(provider_person_id) between 1 and 200),
  constraint face_enrollments_persisted_id_length check (char_length(provider_persisted_face_id) between 1 and 200),
  constraint face_enrollments_model_length check (char_length(model_version) between 1 and 100),
  constraint face_enrollments_metadata_object check (jsonb_typeof(provider_metadata) = 'object'),
  constraint face_enrollments_revocation_order check (revoked_at is null or revoked_at >= enrolled_at)
);

create unique index if not exists face_enrollments_one_active_per_member
  on private.face_enrollments (member_id)
  where revoked_at is null;
create unique index if not exists face_enrollments_active_provider_person
  on private.face_enrollments (provider, provider_person_id)
  where revoked_at is null;

create table if not exists private.face_verification_proofs (
  id uuid primary key default gen_random_uuid(),
  auth_user_id uuid not null references auth.users(id) on delete cascade,
  member_id uuid not null references public.members(id) on delete cascade,
  action text not null,
  payload_hash bytea not null,
  token_hash bytea not null unique,
  provider text not null,
  confidence numeric(8, 7),
  issued_at timestamptz not null default now(),
  expires_at timestamptz not null,
  used_at timestamptz,
  operation_request_id uuid,
  constraint face_proofs_action_allowed check (
    action in (
      'CREATE_UPDATE',
      'UPDATE_UPDATE',
      'DELETE_UPDATE',
      'ADD_WARNING',
      'DELETE_WARNING',
      'UPDATE_MEMBER_PHOTO'
    )
  ),
  constraint face_proofs_confidence_range check (confidence is null or confidence between 0 and 1),
  constraint face_proofs_expiry_order check (expires_at > issued_at),
  constraint face_proofs_use_order check (used_at is null or used_at >= issued_at)
);

create index if not exists face_proofs_member_expiry_idx
  on private.face_verification_proofs (member_id, expires_at desc);
create index if not exists face_proofs_unused_idx
  on private.face_verification_proofs (expires_at)
  where used_at is null;

create table if not exists private.operation_requests (
  id uuid primary key default gen_random_uuid(),
  auth_user_id uuid not null references auth.users(id) on delete cascade,
  member_id uuid not null references public.members(id) on delete cascade,
  idempotency_key text not null,
  action text not null,
  payload_hash bytea not null,
  verification_proof_id uuid references private.face_verification_proofs(id) on delete restrict,
  status text not null default 'pending',
  entity text,
  entity_id uuid,
  result jsonb,
  created_at timestamptz not null default now(),
  completed_at timestamptz,
  constraint operation_requests_idempotency_length check (char_length(idempotency_key) between 8 and 160),
  constraint operation_requests_action_allowed check (
    action in (
      'CREATE_UPDATE',
      'UPDATE_UPDATE',
      'DELETE_UPDATE',
      'ADD_WARNING',
      'DELETE_WARNING',
      'UPDATE_MEMBER_PHOTO'
    )
  ),
  constraint operation_requests_status_allowed check (status in ('pending', 'completed')),
  constraint operation_requests_result_state check (
    (status = 'pending' and result is null and completed_at is null)
    or (status = 'completed' and result is not null and completed_at is not null)
  ),
  unique (auth_user_id, idempotency_key)
);

alter table private.face_verification_proofs
  drop constraint if exists face_verification_proofs_operation_request_id_fkey;
alter table private.face_verification_proofs
  add constraint face_verification_proofs_operation_request_id_fkey
  foreign key (operation_request_id)
  references private.operation_requests(id)
  on delete set null;

create table if not exists private.migration_batches (
  id uuid primary key default gen_random_uuid(),
  source text not null,
  idempotency_key text not null,
  payload_checksum bytea not null,
  requested_by_auth_user_id uuid references auth.users(id) on delete set null,
  status text not null default 'pending',
  result jsonb,
  created_at timestamptz not null default now(),
  completed_at timestamptz,
  constraint migration_batches_source_length check (char_length(source) between 1 and 120),
  constraint migration_batches_key_length check (char_length(idempotency_key) between 8 and 200),
  constraint migration_batches_status_allowed check (status in ('pending', 'completed')),
  constraint migration_batches_result_state check (
    (status = 'pending' and result is null and completed_at is null)
    or (status = 'completed' and result is not null and completed_at is not null)
  ),
  unique (source, idempotency_key)
);

alter table private.face_enrollments enable row level security;
alter table private.face_verification_proofs enable row level security;
alter table private.operation_requests enable row level security;
alter table private.migration_batches enable row level security;

revoke all on all tables in schema private from public, anon, authenticated;
revoke all on all sequences in schema private from public, anon, authenticated;

create or replace function private.set_updated_at()
returns trigger
language plpgsql
set search_path = pg_catalog
as $function$
begin
  new.updated_at := now();
  return new;
end;
$function$;

drop trigger if exists members_set_updated_at on public.members;
create trigger members_set_updated_at
before update on public.members
for each row execute function private.set_updated_at();

drop trigger if exists updates_set_updated_at on public.updates;
create trigger updates_set_updated_at
before update on public.updates
for each row execute function private.set_updated_at();

drop trigger if exists scheduled_messages_set_updated_at on public.scheduled_messages;
create trigger scheduled_messages_set_updated_at
before update on public.scheduled_messages
for each row execute function private.set_updated_at();

create or replace function private.sync_member_auth_email()
returns trigger
language plpgsql
security definer
set search_path = pg_catalog, public
as $function$
begin
  if new.email is distinct from old.email and new.email is not null then
    update public.members
    set email = lower(btrim(new.email))
    where auth_user_id = new.id;
  end if;
  return new;
end;
$function$;

drop trigger if exists auth_user_email_sync_member on auth.users;
create trigger auth_user_email_sync_member
after update of email on auth.users
for each row execute function private.sync_member_auth_email();

create or replace function private.hash_payload(p_payload jsonb)
returns bytea
language sql
immutable
strict
set search_path = pg_catalog, extensions
as $function$
  select digest(convert_to(p_payload::text, 'UTF8'), 'sha256');
$function$;

create or replace function private.hash_token(p_token text)
returns bytea
language sql
immutable
strict
set search_path = pg_catalog, extensions
as $function$
  select digest(convert_to(p_token, 'UTF8'), 'sha256');
$function$;

create or replace function private.is_verified_action(p_action text)
returns boolean
language sql
immutable
strict
set search_path = pg_catalog
as $function$
  select p_action = any (array[
    'CREATE_UPDATE',
    'UPDATE_UPDATE',
    'DELETE_UPDATE',
    'ADD_WARNING',
    'DELETE_WARNING',
    'UPDATE_MEMBER_PHOTO'
  ]::text[]);
$function$;

create or replace function private.assert_exact_json_keys(
  p_payload jsonb,
  p_expected_keys text[]
)
returns void
language plpgsql
immutable
set search_path = pg_catalog
as $function$
declare
  v_actual text[];
  v_expected text[];
begin
  if p_payload is null or jsonb_typeof(p_payload) <> 'object' then
    raise exception using
      errcode = '22023',
      message = 'operation_payload_must_be_an_object';
  end if;

  select coalesce(array_agg(key order by key), array[]::text[])
    into v_actual
  from jsonb_object_keys(p_payload) as keys(key);

  select coalesce(array_agg(key order by key), array[]::text[])
    into v_expected
  from unnest(p_expected_keys) as keys(key);

  if v_actual is distinct from v_expected then
    raise exception using
      errcode = '22023',
      message = 'operation_payload_has_invalid_keys';
  end if;
end;
$function$;

create or replace function private.require_json_string(
  p_payload jsonb,
  p_key text,
  p_max_length integer,
  p_allow_empty boolean default true
)
returns text
language plpgsql
immutable
set search_path = pg_catalog
as $function$
declare
  v_value text;
begin
  if jsonb_typeof(p_payload -> p_key) <> 'string' then
    raise exception using
      errcode = '22023',
      message = format('operation_payload_%s_must_be_a_string', p_key);
  end if;

  v_value := btrim(p_payload ->> p_key);
  if not p_allow_empty and v_value = '' then
    raise exception using
      errcode = '22023',
      message = format('operation_payload_%s_is_required', p_key);
  end if;

  if char_length(v_value) > p_max_length then
    raise exception using
      errcode = '22023',
      message = format('operation_payload_%s_is_too_long', p_key);
  end if;

  return v_value;
end;
$function$;

create or replace function private.require_json_uuid(p_payload jsonb, p_key text)
returns uuid
language plpgsql
immutable
set search_path = pg_catalog
as $function$
declare
  v_value text;
begin
  v_value := private.require_json_string(p_payload, p_key, 64, false);
  begin
    return v_value::uuid;
  exception when invalid_text_representation then
    raise exception using
      errcode = '22023',
      message = format('operation_payload_%s_must_be_a_uuid', p_key);
  end;
end;
$function$;

create or replace function private.require_json_timestamp(p_payload jsonb, p_key text)
returns timestamptz
language plpgsql
immutable
set search_path = pg_catalog
as $function$
declare
  v_value text;
begin
  v_value := private.require_json_string(p_payload, p_key, 80, false);
  begin
    return v_value::timestamptz;
  exception when invalid_datetime_format or datetime_field_overflow then
    raise exception using
      errcode = '22007',
      message = format('operation_payload_%s_must_be_an_iso_timestamp', p_key);
  end;
end;
$function$;

create or replace function private.assert_operation_payload(
  p_action text,
  p_payload jsonb
)
returns void
language plpgsql
immutable
set search_path = pg_catalog, public, private
as $function$
declare
  v_tipo text;
  v_photo text;
begin
  if not private.is_verified_action(p_action) then
    raise exception using errcode = '22023', message = 'unsupported_verified_action';
  end if;

  case p_action
    when 'CREATE_UPDATE' then
      perform private.assert_exact_json_keys(
        p_payload,
        array['tipo', 'aula', 'sala', 'local', 'descricao', 'dataHora']
      );
      v_tipo := private.require_json_string(p_payload, 'tipo', 80, false);
      perform private.require_json_string(p_payload, 'aula', 200, true);
      perform private.require_json_string(p_payload, 'sala', 120, true);
      perform private.require_json_string(p_payload, 'local', 200, true);
      perform private.require_json_string(p_payload, 'descricao', 4000, true);
      perform private.require_json_timestamp(p_payload, 'dataHora');
    when 'UPDATE_UPDATE' then
      perform private.assert_exact_json_keys(
        p_payload,
        array['id', 'tipo', 'aula', 'sala', 'local', 'descricao', 'dataHora']
      );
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
  end case;

  if v_tipo is not null and v_tipo <> all (array[
    'Aula',
    'Sala',
    'Localização',
    'Lanchonete',
    'Intervalo',
    'Aula cancelada',
    'Indo embora',
    'Aviso',
    'Outro'
  ]::text[]) then
    raise exception using errcode = '22023', message = 'operation_payload_tipo_is_invalid';
  end if;
end;
$function$;

create or replace function private.assert_service_role()
returns void
language plpgsql
stable
security definer
set search_path = pg_catalog, auth
as $function$
begin
  if coalesce(auth.role(), '') <> 'service_role' then
    raise exception using errcode = '42501', message = 'service_role_required';
  end if;
end;
$function$;

insert into public.members (slug, nome, email, role)
values
  ('olavo-piloto-groto', 'Olavo Piloto Groto', 'olavo@viuliberou.com.br', 'admin'),
  ('enzo-movimento', 'Enzo Movimento', 'enzo@viuliberou.com.br', 'member'),
  ('julliano-autosom', 'Julliano AutoSom', 'julliano@viuliberou.com.br', 'member'),
  ('vinicim-minoria', 'Vinicim Minoria', 'vinicim@viuliberou.com.br', 'member')
on conflict (slug) do nothing;

create or replace function public.link_member_auth_user(
  p_slug text,
  p_auth_user_id uuid,
  p_email text,
  p_nome text default null
)
returns jsonb
language plpgsql
security definer
set search_path = pg_catalog, public, private, auth
as $function$
declare
  v_member public.members%rowtype;
  v_auth_email text;
begin
  perform private.assert_service_role();

  select email into v_auth_email
  from auth.users
  where id = p_auth_user_id;

  if not found then
    raise exception using errcode = '23503', message = 'auth_user_not_found';
  end if;

  if lower(coalesce(v_auth_email, '')) <> lower(btrim(coalesce(p_email, ''))) then
    raise exception using errcode = '22023', message = 'auth_user_email_mismatch';
  end if;

  select * into v_member
  from public.members
  where slug = p_slug
  for update;

  if not found then
    raise exception using errcode = 'P0002', message = 'member_slug_not_found';
  end if;

  if v_member.auth_user_id is not null and v_member.auth_user_id <> p_auth_user_id then
    raise exception using errcode = '23505', message = 'member_already_linked_to_another_auth_user';
  end if;

  update public.members
  set
    auth_user_id = p_auth_user_id,
    email = lower(btrim(p_email)),
    nome = coalesce(nullif(btrim(p_nome), ''), nome)
  where id = v_member.id
  returning * into v_member;

  return jsonb_build_object(
    'id', v_member.id,
    'slug', v_member.slug,
    'auth_user_id', v_member.auth_user_id,
    'nome', v_member.nome,
    'email', v_member.email
  );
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

create or replace function public.update_my_member_name(p_nome text)
returns jsonb
language plpgsql
security definer
set search_path = pg_catalog, public, private, auth
as $function$
declare
  v_auth_user_id uuid := auth.uid();
  v_member public.members%rowtype;
  v_nome text := btrim(coalesce(p_nome, ''));
  v_audit_id uuid;
begin
  if v_auth_user_id is null then
    raise exception using errcode = '28000', message = 'authentication_required';
  end if;
  if char_length(v_nome) not between 1 and 160 then
    raise exception using errcode = '22023', message = 'invalid_member_name';
  end if;

  update public.members
  set nome = v_nome
  where auth_user_id = v_auth_user_id
    and is_active
  returning * into v_member;

  if not found then
    raise exception using errcode = 'P0002', message = 'active_member_for_session_not_found';
  end if;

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
    v_auth_user_id,
    'UPDATE_MEMBER_NAME',
    'member',
    v_member.id,
    false,
    jsonb_build_object('changed_fields', jsonb_build_array('nome'))
  )
  returning id into v_audit_id;

  return jsonb_build_object(
    'entity', jsonb_build_object(
      'id', v_member.id,
      'slug', v_member.slug,
      'nome', v_member.nome,
      'email', v_member.email,
      'foto', v_member.foto,
      'facial_registered_at', v_member.facial_registered_at,
      'created_at', v_member.created_at,
      'updated_at', v_member.updated_at
    ),
    'auditLogId', v_audit_id
  );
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

create or replace function public.issue_face_verification_proof(
  p_auth_user_id uuid,
  p_action text,
  p_payload jsonb,
  p_token_hash text,
  p_provider text,
  p_confidence numeric,
  p_expires_at timestamptz
)
returns jsonb
language plpgsql
security definer
set search_path = pg_catalog, public, private, auth, extensions
as $function$
declare
  v_member_id uuid;
  v_enrollment_provider text;
  v_proof_id uuid;
  v_now timestamptz := clock_timestamp();
begin
  perform private.assert_service_role();
  perform private.assert_operation_payload(p_action, p_payload);

  if p_token_hash is null or p_token_hash !~ '^[0-9a-f]{64}$' then
    raise exception using errcode = '22023', message = 'invalid_verification_token_hash';
  end if;
  if p_expires_at <= v_now or p_expires_at > v_now + interval '90 seconds' then
    raise exception using errcode = '22023', message = 'invalid_verification_expiration';
  end if;
  if p_confidence is null or p_confidence < 0 or p_confidence > 1 then
    raise exception using errcode = '22023', message = 'invalid_face_confidence';
  end if;

  select member.id, enrollment.provider
    into v_member_id, v_enrollment_provider
  from public.members as member
  join private.face_enrollments as enrollment
    on enrollment.member_id = member.id
   and enrollment.revoked_at is null
  where member.auth_user_id = p_auth_user_id
    and member.is_active;

  if v_member_id is null then
    raise exception using errcode = 'P0002', message = 'active_face_enrollment_not_found';
  end if;
  if v_enrollment_provider <> p_provider then
    raise exception using errcode = '22023', message = 'face_provider_mismatch';
  end if;

  insert into private.face_verification_proofs (
    auth_user_id,
    member_id,
    action,
    payload_hash,
    token_hash,
    provider,
    confidence,
    issued_at,
    expires_at
  ) values (
    p_auth_user_id,
    v_member_id,
    p_action,
    private.hash_payload(p_payload),
    decode(p_token_hash, 'hex'),
    p_provider,
    p_confidence,
    v_now,
    p_expires_at
  )
  returning id into v_proof_id;

  return jsonb_build_object(
    'proof_id', v_proof_id,
    'expires_at', p_expires_at
  );
exception when unique_violation then
  raise exception using errcode = '23505', message = 'verification_token_hash_already_exists';
end;
$function$;

create or replace function public.execute_verified_operation(
  p_action text,
  p_payload jsonb,
  p_verification_token text,
  p_idempotency_key text
)
returns jsonb
language plpgsql
security definer
set search_path = pg_catalog, public, private, auth, extensions
as $function$
declare
  v_auth_user_id uuid := auth.uid();
  v_actor public.members%rowtype;
  v_payload_hash bytea;
  v_operation private.operation_requests%rowtype;
  v_proof private.face_verification_proofs%rowtype;
  v_is_new_request boolean := false;
  v_entity jsonb;
  v_entity_id uuid;
  v_entity_type text;
  v_audit_id uuid;
  v_result jsonb;
  v_now timestamptz := clock_timestamp();
  v_target_member_id uuid;
  v_photo text;
begin
  if v_auth_user_id is null then
    raise exception using errcode = '28000', message = 'authentication_required';
  end if;

  perform private.assert_operation_payload(p_action, p_payload);

  if p_idempotency_key is null
    or char_length(btrim(p_idempotency_key)) not between 8 and 160 then
    raise exception using errcode = '22023', message = 'invalid_idempotency_key';
  end if;

  select * into v_actor
  from public.members
  where auth_user_id = v_auth_user_id
    and is_active
  for share;

  if not found then
    raise exception using errcode = '42501', message = 'active_member_for_session_not_found';
  end if;

  v_payload_hash := private.hash_payload(p_payload);

  insert into private.operation_requests (
    auth_user_id,
    member_id,
    idempotency_key,
    action,
    payload_hash
  ) values (
    v_auth_user_id,
    v_actor.id,
    btrim(p_idempotency_key),
    p_action,
    v_payload_hash
  )
  on conflict (auth_user_id, idempotency_key) do nothing
  returning * into v_operation;

  if found then
    v_is_new_request := true;
  else
    select * into v_operation
    from private.operation_requests
    where auth_user_id = v_auth_user_id
      and idempotency_key = btrim(p_idempotency_key)
    for update;

    if v_operation.action <> p_action
      or v_operation.payload_hash <> v_payload_hash then
      raise exception using errcode = '22023', message = 'idempotency_key_payload_mismatch';
    end if;

    if v_operation.status = 'completed' then
      return jsonb_set(v_operation.result, '{replayed}', 'true'::jsonb, true);
    end if;

    raise exception using errcode = '40001', message = 'operation_request_is_already_pending';
  end if;

  if not v_is_new_request then
    raise exception using errcode = 'XX000', message = 'operation_request_state_error';
  end if;

  if p_verification_token is null
    or char_length(p_verification_token) not between 32 and 512 then
    raise exception using errcode = '42501', message = 'invalid_or_expired_face_verification';
  end if;

  select * into v_proof
  from private.face_verification_proofs
  where token_hash = private.hash_token(p_verification_token)
  for update;

  if not found
    or v_proof.auth_user_id <> v_auth_user_id
    or v_proof.member_id <> v_actor.id
    or v_proof.action <> p_action
    or v_proof.payload_hash <> v_payload_hash
    or v_proof.used_at is not null
    or v_proof.expires_at <= v_now then
    raise exception using errcode = '42501', message = 'invalid_or_expired_face_verification';
  end if;

  update private.face_verification_proofs
  set
    used_at = v_now,
    operation_request_id = v_operation.id
  where id = v_proof.id;

  case p_action
    when 'CREATE_UPDATE' then
      insert into public.updates (
        member_id,
        tipo,
        aula,
        sala,
        local,
        descricao,
        data_hora,
        source
      ) values (
        v_actor.id,
        btrim(p_payload ->> 'tipo'),
        btrim(p_payload ->> 'aula'),
        btrim(p_payload ->> 'sala'),
        btrim(p_payload ->> 'local'),
        btrim(p_payload ->> 'descricao'),
        (p_payload ->> 'dataHora')::timestamptz,
        'verified_operation'
      )
      returning id,
        jsonb_build_object(
          'id', id,
          'member_id', member_id,
          'tipo', tipo,
          'aula', aula,
          'sala', sala,
          'local', local,
          'descricao', descricao,
          'data_hora', data_hora,
          'created_at', created_at,
          'updated_at', updated_at
        )
      into v_entity_id, v_entity;
      v_entity_type := 'update';

    when 'UPDATE_UPDATE' then
      v_entity_id := private.require_json_uuid(p_payload, 'id');
      update public.updates
      set
        tipo = btrim(p_payload ->> 'tipo'),
        aula = btrim(p_payload ->> 'aula'),
        sala = btrim(p_payload ->> 'sala'),
        local = btrim(p_payload ->> 'local'),
        descricao = btrim(p_payload ->> 'descricao'),
        data_hora = (p_payload ->> 'dataHora')::timestamptz
      where id = v_entity_id
      returning jsonb_build_object(
        'id', id,
        'member_id', member_id,
        'tipo', tipo,
        'aula', aula,
        'sala', sala,
        'local', local,
        'descricao', descricao,
        'data_hora', data_hora,
        'created_at', created_at,
        'updated_at', updated_at
      ) into v_entity;
      if not found then
        raise exception using errcode = 'P0002', message = 'update_not_found';
      end if;
      v_entity_type := 'update';

    when 'DELETE_UPDATE' then
      v_entity_id := private.require_json_uuid(p_payload, 'id');
      delete from public.updates
      where id = v_entity_id
      returning jsonb_build_object(
        'id', id,
        'member_id', member_id,
        'tipo', tipo,
        'aula', aula,
        'sala', sala,
        'local', local,
        'descricao', descricao,
        'data_hora', data_hora,
        'created_at', created_at,
        'updated_at', updated_at
      ) into v_entity;
      if not found then
        raise exception using errcode = 'P0002', message = 'update_not_found';
      end if;
      v_entity_type := 'update';

    when 'ADD_WARNING' then
      v_target_member_id := private.require_json_uuid(p_payload, 'membroId');
      if not exists (
        select 1 from public.members
        where id = v_target_member_id and is_active
      ) then
        raise exception using errcode = 'P0002', message = 'warning_target_member_not_found';
      end if;

      insert into public.warnings (
        member_id,
        applied_by,
        motivo,
        data_hora,
        source
      ) values (
        v_target_member_id,
        v_actor.id,
        btrim(p_payload ->> 'motivo'),
        (p_payload ->> 'dataHora')::timestamptz,
        'verified_operation'
      )
      returning id,
        jsonb_build_object(
          'id', id,
          'member_id', member_id,
          'applied_by', applied_by,
          'motivo', motivo,
          'data_hora', data_hora,
          'created_at', created_at
        )
      into v_entity_id, v_entity;
      v_entity_type := 'warning';

    when 'DELETE_WARNING' then
      v_entity_id := private.require_json_uuid(p_payload, 'id');
      delete from public.warnings
      where id = v_entity_id
      returning jsonb_build_object(
        'id', id,
        'member_id', member_id,
        'applied_by', applied_by,
        'motivo', motivo,
        'data_hora', data_hora,
        'created_at', created_at
      ) into v_entity;
      if not found then
        raise exception using errcode = 'P0002', message = 'warning_not_found';
      end if;
      v_entity_type := 'warning';

    when 'UPDATE_MEMBER_PHOTO' then
      v_entity_id := v_actor.id;
      v_photo := case
        when p_payload -> 'foto' = 'null'::jsonb then null
        else p_payload ->> 'foto'
      end;
      update public.members
      set foto = v_photo
      where id = v_actor.id
      returning jsonb_build_object(
        'id', id,
        'slug', slug,
        'nome', nome,
        'email', email,
        'foto', foto,
        'facial_registered_at', facial_registered_at,
        'created_at', created_at,
        'updated_at', updated_at
      ) into v_entity;
      v_entity_type := 'member';
  end case;

  insert into public.audit_logs (
    user_id,
    auth_user_id,
    action,
    entity,
    entity_id,
    facial_verified,
    verification_proof_id,
    idempotency_key,
    details
  ) values (
    v_actor.id,
    v_auth_user_id,
    p_action,
    v_entity_type,
    v_entity_id,
    true,
    v_proof.id,
    btrim(p_idempotency_key),
    jsonb_build_object(
      'payload_sha256', encode(v_payload_hash, 'hex'),
      'face_provider', v_proof.provider,
      'face_confidence', v_proof.confidence
    )
  )
  returning id into v_audit_id;

  v_result := jsonb_build_object(
    'action', p_action,
    'entityType', v_entity_type,
    'entity', v_entity,
    'auditLogId', v_audit_id,
    'operationRequestId', v_operation.id,
    'replayed', false
  );

  update private.operation_requests
  set
    verification_proof_id = v_proof.id,
    status = 'completed',
    entity = v_entity_type,
    entity_id = v_entity_id,
    result = v_result,
    completed_at = v_now
  where id = v_operation.id;

  return v_result;
end;
$function$;

create or replace function public.import_legacy_state(
  p_source text,
  p_idempotency_key text,
  p_payload jsonb,
  p_requested_by uuid default null
)
returns jsonb
language plpgsql
security definer
set search_path = pg_catalog, public, private, auth, extensions
as $function$
declare
  v_payload_checksum bytea;
  v_batch private.migration_batches%rowtype;
  v_data jsonb;
  v_item jsonb;
  v_photo_payload jsonb;
  v_update_payload jsonb;
  v_warning_payload jsonb;
  v_legacy_id text;
  v_member_slug text;
  v_applied_by_slug text;
  v_member_id uuid;
  v_applied_by uuid;
  v_existing_id uuid;
  v_existing_checksum bytea;
  v_created_at timestamptz;
  v_updated_at timestamptz;
  v_members_seen integer := 0;
  v_updates_inserted integer := 0;
  v_updates_skipped integer := 0;
  v_warnings_inserted integer := 0;
  v_warnings_skipped integer := 0;
  v_actor_member_id uuid;
  v_audit_id uuid;
  v_result jsonb;
begin
  perform private.assert_service_role();

  if char_length(btrim(coalesce(p_source, ''))) not between 1 and 120 then
    raise exception using errcode = '22023', message = 'invalid_migration_source';
  end if;
  if char_length(btrim(coalesce(p_idempotency_key, ''))) not between 8 and 200 then
    raise exception using errcode = '22023', message = 'invalid_migration_idempotency_key';
  end if;
  if p_payload is null or jsonb_typeof(p_payload) <> 'object' then
    raise exception using errcode = '22023', message = 'legacy_payload_must_be_an_object';
  end if;
  if octet_length(p_payload::text) > 20000000 then
    raise exception using errcode = '22023', message = 'legacy_payload_is_too_large';
  end if;
  if p_requested_by is not null
    and not exists (select 1 from auth.users where id = p_requested_by) then
    raise exception using errcode = '23503', message = 'legacy_import_requester_not_found';
  end if;

  v_payload_checksum := private.hash_payload(p_payload);

  insert into private.migration_batches (
    source,
    idempotency_key,
    payload_checksum,
    requested_by_auth_user_id
  ) values (
    btrim(p_source),
    btrim(p_idempotency_key),
    v_payload_checksum,
    p_requested_by
  )
  on conflict (source, idempotency_key) do nothing
  returning * into v_batch;

  if not found then
    select * into v_batch
    from private.migration_batches
    where source = btrim(p_source)
      and idempotency_key = btrim(p_idempotency_key)
    for update;

    if v_batch.payload_checksum <> v_payload_checksum then
      raise exception using errcode = '23505', message = 'migration_idempotency_key_payload_mismatch';
    end if;
    if v_batch.status = 'completed' then
      return jsonb_set(v_batch.result, '{replayed}', 'true'::jsonb, true);
    end if;
    raise exception using errcode = '40001', message = 'migration_batch_is_already_pending';
  end if;

  v_data := case
    when jsonb_typeof(p_payload -> 'data') = 'object' then p_payload -> 'data'
    when jsonb_typeof(p_payload -> 'state') = 'object' then p_payload -> 'state'
    else p_payload
  end;

  if jsonb_typeof(v_data) <> 'object' then
    raise exception using errcode = '22023', message = 'legacy_state_must_be_an_object';
  end if;
  if v_data ? 'members' and jsonb_typeof(v_data -> 'members') <> 'array' then
    raise exception using errcode = '22023', message = 'legacy_members_must_be_an_array';
  end if;
  if v_data ? 'updates' and jsonb_typeof(v_data -> 'updates') <> 'array' then
    raise exception using errcode = '22023', message = 'legacy_updates_must_be_an_array';
  end if;
  if v_data ? 'warnings' and jsonb_typeof(v_data -> 'warnings') <> 'array' then
    raise exception using errcode = '22023', message = 'legacy_warnings_must_be_an_array';
  end if;
  if jsonb_array_length(coalesce(v_data -> 'members', '[]'::jsonb)) > 100
    or jsonb_array_length(coalesce(v_data -> 'updates', '[]'::jsonb)) > 10000
    or jsonb_array_length(coalesce(v_data -> 'warnings', '[]'::jsonb)) > 10000 then
    raise exception using errcode = '22023', message = 'legacy_state_contains_too_many_records';
  end if;

  for v_item in
    select value from jsonb_array_elements(coalesce(v_data -> 'members', '[]'::jsonb))
  loop
    if jsonb_typeof(v_item) <> 'object' then
      raise exception using errcode = '22023', message = 'legacy_member_must_be_an_object';
    end if;
    v_member_slug := lower(btrim(coalesce(v_item ->> 'id', v_item ->> 'slug', '')));
    if v_member_slug = '' then
      raise exception using errcode = '22023', message = 'legacy_member_id_is_required';
    end if;

    select id into v_member_id
    from public.members
    where slug = v_member_slug
    for update;
    if not found then
      raise exception using errcode = '23503', message = 'legacy_member_slug_is_unknown';
    end if;

    if v_item ? 'foto' or v_item ? 'photo' then
      v_photo_payload := jsonb_build_object(
        'foto', coalesce(v_item -> 'foto', v_item -> 'photo', 'null'::jsonb)
      );
      perform private.assert_operation_payload('UPDATE_MEMBER_PHOTO', v_photo_payload);
      update public.members
      set foto = case
        when foto is not null then foto
        when v_photo_payload -> 'foto' = 'null'::jsonb then null
        else v_photo_payload ->> 'foto'
      end
      where id = v_member_id;
    end if;
    v_members_seen := v_members_seen + 1;
  end loop;

  for v_item in
    select value from jsonb_array_elements(coalesce(v_data -> 'updates', '[]'::jsonb))
  loop
    if jsonb_typeof(v_item) <> 'object' then
      raise exception using errcode = '22023', message = 'legacy_update_must_be_an_object';
    end if;
    v_legacy_id := btrim(coalesce(v_item ->> 'id', ''));
    if char_length(v_legacy_id) not between 1 and 240 then
      raise exception using errcode = '22023', message = 'legacy_update_id_is_invalid';
    end if;

    v_member_slug := lower(btrim(coalesce(v_item ->> 'membroId', v_item ->> 'memberId', '')));
    select id into v_member_id from public.members where slug = v_member_slug and is_active;
    if not found then
      raise exception using errcode = '23503', message = 'legacy_update_member_is_unknown';
    end if;

    v_update_payload := jsonb_build_object(
      'tipo', case coalesce(v_item ->> 'tipo', v_item ->> 'type', 'Outro')
        when 'Localizacao' then 'Localização'
        else coalesce(v_item ->> 'tipo', v_item ->> 'type', 'Outro')
      end,
      'aula', coalesce(v_item ->> 'aula', v_item ->> 'className', ''),
      'sala', coalesce(v_item ->> 'sala', v_item ->> 'room', ''),
      'local', coalesce(v_item ->> 'local', v_item ->> 'location', ''),
      'descricao', coalesce(v_item ->> 'descricao', v_item ->> 'description', ''),
      'dataHora', coalesce(v_item ->> 'dataHora', v_item ->> 'dateTime', v_item ->> 'createdAt', '')
    );
    perform private.assert_operation_payload('CREATE_UPDATE', v_update_payload);

    select id, legacy_checksum into v_existing_id, v_existing_checksum
    from public.updates
    where legacy_id = v_legacy_id;
    if found then
      if v_existing_checksum is distinct from private.hash_payload(v_item) then
        raise exception using errcode = '23505', message = 'legacy_update_conflict';
      end if;
      v_updates_skipped := v_updates_skipped + 1;
      continue;
    end if;

    v_created_at := coalesce(
      nullif(v_item ->> 'createdAt', ''),
      v_update_payload ->> 'dataHora'
    )::timestamptz;
    v_updated_at := coalesce(
      nullif(v_item ->> 'updatedAt', ''),
      nullif(v_item ->> 'createdAt', ''),
      v_update_payload ->> 'dataHora'
    )::timestamptz;

    insert into public.updates (
      legacy_id,
      legacy_checksum,
      member_id,
      tipo,
      aula,
      sala,
      local,
      descricao,
      data_hora,
      source,
      created_at,
      updated_at
    ) values (
      v_legacy_id,
      private.hash_payload(v_item),
      v_member_id,
      btrim(v_update_payload ->> 'tipo'),
      btrim(v_update_payload ->> 'aula'),
      btrim(v_update_payload ->> 'sala'),
      btrim(v_update_payload ->> 'local'),
      btrim(v_update_payload ->> 'descricao'),
      (v_update_payload ->> 'dataHora')::timestamptz,
      'legacy_import',
      v_created_at,
      greatest(v_created_at, v_updated_at)
    );
    v_updates_inserted := v_updates_inserted + 1;
  end loop;

  for v_item in
    select value from jsonb_array_elements(coalesce(v_data -> 'warnings', '[]'::jsonb))
  loop
    if jsonb_typeof(v_item) <> 'object' then
      raise exception using errcode = '22023', message = 'legacy_warning_must_be_an_object';
    end if;
    v_legacy_id := btrim(coalesce(v_item ->> 'id', ''));
    if char_length(v_legacy_id) not between 1 and 240 then
      raise exception using errcode = '22023', message = 'legacy_warning_id_is_invalid';
    end if;

    v_member_slug := lower(btrim(coalesce(v_item ->> 'membroId', v_item ->> 'memberId', '')));
    v_applied_by_slug := lower(btrim(coalesce(v_item ->> 'aplicadoPor', v_item ->> 'appliedBy', '')));
    select id into v_member_id from public.members where slug = v_member_slug and is_active;
    if not found then
      raise exception using errcode = '23503', message = 'legacy_warning_member_is_unknown';
    end if;
    select id into v_applied_by from public.members where slug = v_applied_by_slug and is_active;
    if not found then
      raise exception using errcode = '23503', message = 'legacy_warning_actor_is_unknown';
    end if;

    v_warning_payload := jsonb_build_object(
      'membroId', v_member_id,
      'motivo', coalesce(v_item ->> 'motivo', v_item ->> 'reason', ''),
      'dataHora', coalesce(v_item ->> 'dataHora', v_item ->> 'dateTime', v_item ->> 'createdAt', '')
    );
    perform private.assert_operation_payload('ADD_WARNING', v_warning_payload);

    select id, legacy_checksum into v_existing_id, v_existing_checksum
    from public.warnings
    where legacy_id = v_legacy_id;
    if found then
      if v_existing_checksum is distinct from private.hash_payload(v_item) then
        raise exception using errcode = '23505', message = 'legacy_warning_conflict';
      end if;
      v_warnings_skipped := v_warnings_skipped + 1;
      continue;
    end if;

    v_created_at := coalesce(
      nullif(v_item ->> 'createdAt', ''),
      v_warning_payload ->> 'dataHora'
    )::timestamptz;

    insert into public.warnings (
      legacy_id,
      legacy_checksum,
      member_id,
      applied_by,
      motivo,
      data_hora,
      source,
      created_at
    ) values (
      v_legacy_id,
      private.hash_payload(v_item),
      v_member_id,
      v_applied_by,
      btrim(v_warning_payload ->> 'motivo'),
      (v_warning_payload ->> 'dataHora')::timestamptz,
      'legacy_import',
      v_created_at
    );
    v_warnings_inserted := v_warnings_inserted + 1;
  end loop;

  if p_requested_by is not null then
    select id into v_actor_member_id
    from public.members
    where auth_user_id = p_requested_by;
  end if;

  v_result := jsonb_build_object(
    'batchId', v_batch.id,
    'source', btrim(p_source),
    'membersSeen', v_members_seen,
    'updatesInserted', v_updates_inserted,
    'updatesSkipped', v_updates_skipped,
    'warningsInserted', v_warnings_inserted,
    'warningsSkipped', v_warnings_skipped,
    'replayed', false
  );

  insert into public.audit_logs (
    user_id,
    auth_user_id,
    action,
    entity,
    entity_id,
    facial_verified,
    idempotency_key,
    details
  ) values (
    v_actor_member_id,
    p_requested_by,
    'LEGACY_IMPORT',
    'migration_batch',
    v_batch.id,
    false,
    btrim(p_idempotency_key),
    jsonb_build_object(
      'source', btrim(p_source),
      'payload_sha256', encode(v_payload_checksum, 'hex'),
      'members_seen', v_members_seen,
      'updates_inserted', v_updates_inserted,
      'warnings_inserted', v_warnings_inserted
    )
  )
  returning id into v_audit_id;

  v_result := v_result || jsonb_build_object('auditLogId', v_audit_id);

  update private.migration_batches
  set
    status = 'completed',
    result = v_result,
    completed_at = clock_timestamp()
  where id = v_batch.id;

  return v_result;
end;
$function$;

alter table public.members enable row level security;
alter table public.updates enable row level security;
alter table public.warnings enable row level security;
alter table public.audit_logs enable row level security;
alter table public.scheduled_messages enable row level security;

drop policy if exists members_authenticated_read on public.members;
create policy members_authenticated_read
  on public.members for select to authenticated
  using (auth.uid() is not null);

drop policy if exists updates_authenticated_read on public.updates;
create policy updates_authenticated_read
  on public.updates for select to authenticated
  using (auth.uid() is not null);

drop policy if exists warnings_authenticated_read on public.warnings;
create policy warnings_authenticated_read
  on public.warnings for select to authenticated
  using (auth.uid() is not null);

drop policy if exists audit_logs_authenticated_read on public.audit_logs;
create policy audit_logs_authenticated_read
  on public.audit_logs for select to authenticated
  using (auth.uid() is not null);

drop policy if exists scheduled_messages_authenticated_read on public.scheduled_messages;
create policy scheduled_messages_authenticated_read
  on public.scheduled_messages for select to authenticated
  using (auth.uid() is not null);

do $publication$
declare
  v_table text;
begin
  if exists (select 1 from pg_publication where pubname = 'supabase_realtime') then
    foreach v_table in array array['members', 'updates', 'warnings'] loop
      if not exists (
        select 1
        from pg_publication_tables
        where pubname = 'supabase_realtime'
          and schemaname = 'public'
          and tablename = v_table
      ) then
        execute format(
          'alter publication supabase_realtime add table public.%I',
          v_table
        );
      end if;
    end loop;
  end if;
end;
$publication$;

revoke all on public.members from public, anon, authenticated;
revoke all on public.updates from public, anon, authenticated;
revoke all on public.warnings from public, anon, authenticated;
revoke all on public.audit_logs from public, anon, authenticated;
revoke all on public.scheduled_messages from public, anon, authenticated;

grant select on public.members to authenticated;
grant select on public.updates to authenticated;
grant select on public.warnings to authenticated;
grant select on public.audit_logs to authenticated;
grant select on public.scheduled_messages to authenticated;

revoke all on function public.link_member_auth_user(text, uuid, text, text) from public, anon, authenticated;
revoke all on function public.get_face_enrollment_for_auth_user(uuid) from public, anon, authenticated;
revoke all on function public.update_my_member_name(text) from public, anon;
revoke all on function public.commit_face_registration(uuid, text, text, text, jsonb, timestamptz) from public, anon, authenticated;
revoke all on function public.find_face_descriptor_match(uuid, jsonb, boolean) from public, anon, authenticated;
revoke all on function public.issue_face_verification_proof(uuid, text, jsonb, text, text, numeric, timestamptz) from public, anon, authenticated;
revoke all on function public.execute_verified_operation(text, jsonb, text, text) from public, anon;
revoke all on function public.import_legacy_state(text, text, jsonb, uuid) from public, anon, authenticated;

grant execute on function public.link_member_auth_user(text, uuid, text, text) to service_role;
grant execute on function public.get_face_enrollment_for_auth_user(uuid) to service_role;
grant execute on function public.update_my_member_name(text) to authenticated;
grant execute on function public.commit_face_registration(uuid, text, text, text, jsonb, timestamptz) to service_role;
grant execute on function public.find_face_descriptor_match(uuid, jsonb, boolean) to service_role;
grant execute on function public.issue_face_verification_proof(uuid, text, jsonb, text, text, numeric, timestamptz) to service_role;
grant execute on function public.execute_verified_operation(text, jsonb, text, text) to authenticated;
grant execute on function public.import_legacy_state(text, text, jsonb, uuid) to service_role;

commit;
