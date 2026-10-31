begin;

-- A login must be able to start a fresh inactivity window. The previous
-- touch_session_activity function intentionally rejected stale rows, which
-- left users unable to sign in again after the 15-minute window expired.
create or replace function public.start_session_activity()
returns boolean language plpgsql security definer
set search_path = pg_catalog, private, auth as $$
declare
  v_user uuid := auth.uid();
begin
  if v_user is null then return false; end if;

  insert into private.session_activity(auth_user_id, last_activity_at)
  values (v_user, clock_timestamp())
  on conflict (auth_user_id) do update
    set last_activity_at = excluded.last_activity_at;

  return true;
end; $$;

grant execute on function public.start_session_activity() to authenticated;

commit;
