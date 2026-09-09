begin;

alter table public.members add column if not exists theme_preference text not null default 'light';
alter table public.members drop constraint if exists members_theme_preference_allowed;
alter table public.members add constraint members_theme_preference_allowed check (theme_preference in ('light', 'dark'));

create table if not exists private.session_activity (
  auth_user_id uuid primary key references auth.users(id) on delete cascade,
  last_activity_at timestamptz not null default now()
);
alter table private.session_activity enable row level security;
revoke all on private.session_activity from public, anon, authenticated;

create or replace function private.has_active_session()
returns boolean language sql stable security definer
set search_path = pg_catalog, private, auth as $$
  select auth.uid() is not null and exists (
    select 1 from private.session_activity
    where auth_user_id = auth.uid()
      and last_activity_at > clock_timestamp() - interval '15 minutes'
  );
$$;

create or replace function public.touch_session_activity()
returns boolean language plpgsql security definer
set search_path = pg_catalog, private, auth as $$
declare v_user uuid := auth.uid(); v_last timestamptz;
begin
  if v_user is null then return false; end if;
  select last_activity_at into v_last from private.session_activity where auth_user_id = v_user for update;
  if v_last is not null and v_last <= clock_timestamp() - interval '15 minutes' then return false; end if;
  insert into private.session_activity(auth_user_id, last_activity_at) values (v_user, clock_timestamp())
    on conflict (auth_user_id) do update set last_activity_at = excluded.last_activity_at;
  return true;
end; $$;

create or replace function public.check_session_activity()
returns boolean language sql stable security definer
set search_path = pg_catalog, private, auth as $$ select private.has_active_session(); $$;

create or replace function public.update_my_theme_preference(p_theme text)
returns jsonb language plpgsql security definer
set search_path = pg_catalog, public, auth as $$
begin
  if p_theme not in ('light', 'dark') then raise exception using message = 'invalid_theme'; end if;
  update public.members set theme_preference = p_theme where auth_user_id = auth.uid() and is_active;
  if not found then raise exception using message = 'member_not_found'; end if;
  return jsonb_build_object('theme', p_theme);
end; $$;

-- Reads fail closed after the inactivity window, even if a stale JWT is replayed.
drop policy if exists members_authenticated_read on public.members;
create policy members_authenticated_read on public.members for select to authenticated using (private.has_active_session());
drop policy if exists updates_authenticated_read on public.updates;
create policy updates_authenticated_read on public.updates for select to authenticated using (private.has_active_session());
drop policy if exists warnings_authenticated_read on public.warnings;
create policy warnings_authenticated_read on public.warnings for select to authenticated using (private.has_active_session());
drop policy if exists audit_logs_authenticated_read on public.audit_logs;
create policy audit_logs_authenticated_read on public.audit_logs for select to authenticated using (private.has_active_session());
drop policy if exists scheduled_messages_authenticated_read on public.scheduled_messages;
create policy scheduled_messages_authenticated_read on public.scheduled_messages for select to authenticated using (private.has_active_session());

grant execute on function public.touch_session_activity() to authenticated;
grant execute on function public.check_session_activity() to authenticated;
grant execute on function public.update_my_theme_preference(text) to authenticated;

create or replace function public.admin_update_member_photo(
  p_target_member_id uuid,
  p_foto text,
  p_verification_token text,
  p_idempotency_key text
)
returns jsonb language plpgsql security definer
set search_path = pg_catalog, public, private, auth, extensions as $$
declare v_actor public.members%rowtype; v_proof private.face_verification_proofs%rowtype; v_hash bytea; v_target public.members%rowtype;
begin
  select * into v_actor from public.members where auth_user_id = auth.uid() and is_active for share;
  if not found or v_actor.role <> 'admin' then raise exception using errcode = '42501', message = 'admin_required'; end if;
  if p_foto is not null and (octet_length(p_foto) > 2500000 or p_foto !~ '^data:image/(png|jpeg|webp);base64,[A-Za-z0-9+/=]+$') then raise exception using errcode = '22023', message = 'invalid_photo'; end if;
  v_hash := private.hash_payload(jsonb_build_object('foto', p_foto));
  select * into v_proof from private.face_verification_proofs where token_hash = private.hash_token(p_verification_token) for update;
  if not found or v_proof.auth_user_id <> auth.uid() or v_proof.member_id <> v_actor.id or v_proof.action <> 'UPDATE_MEMBER_PHOTO' or v_proof.payload_hash <> v_hash or v_proof.used_at is not null or v_proof.expires_at <= clock_timestamp() then raise exception using errcode = '42501', message = 'invalid_or_expired_face_verification'; end if;
  select * into v_target from public.members where id = p_target_member_id and is_active for update;
  if not found then raise exception using errcode = 'P0002', message = 'member_not_found'; end if;
  update private.face_verification_proofs set used_at = clock_timestamp() where id = v_proof.id;
  update public.members set foto = p_foto where id = p_target_member_id returning * into v_target;
  insert into public.audit_logs(user_id,auth_user_id,action,entity,entity_id,facial_verified,verification_proof_id,idempotency_key,details)
    values(v_actor.id,auth.uid(),'UPDATE_MEMBER_PHOTO','member',v_target.id,true,v_proof.id,p_idempotency_key,jsonb_build_object('target_member_id',v_target.id));
  return jsonb_build_object('id',v_target.id,'foto',v_target.foto);
end; $$;
grant execute on function public.admin_update_member_photo(uuid,text,text,text) to authenticated;

-- Profile photos are an administrative profile operation, not a facially
-- protected update. Authorization still comes exclusively from auth.uid()+role.
create or replace function public.admin_update_member_photo(
  p_target_member_id uuid,
  p_foto text
)
returns jsonb language plpgsql security definer
set search_path = pg_catalog, public, auth as $$
declare v_actor public.members%rowtype; v_target public.members%rowtype;
begin
  select * into v_actor from public.members where auth_user_id = auth.uid() and is_active;
  if not found or v_actor.role <> 'admin' then raise exception using errcode = '42501', message = 'admin_required'; end if;
  if p_foto is not null and (octet_length(p_foto) > 2500000 or p_foto !~ '^data:image/(png|jpeg|webp);base64,[A-Za-z0-9+/=]+$') then raise exception using errcode = '22023', message = 'invalid_photo'; end if;
  update public.members set foto = p_foto where id = p_target_member_id and is_active returning * into v_target;
  if not found then raise exception using errcode = 'P0002', message = 'member_not_found'; end if;
  insert into public.audit_logs(user_id,auth_user_id,action,entity,entity_id,facial_verified,details)
    values(v_actor.id,auth.uid(),'UPDATE_MEMBER_PHOTO','member',v_target.id,false,jsonb_build_object('target_member_id',v_target.id));
  return jsonb_build_object('id',v_target.id,'foto',v_target.foto);
end; $$;
grant execute on function public.admin_update_member_photo(uuid,text) to authenticated;

commit;
