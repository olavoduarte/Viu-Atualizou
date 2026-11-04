begin;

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

  select * into v_state from public.coca_rotation_state where singleton;
  select count(*)::integer into v_count from public.coca_rotation_members;
  if v_count = 0 then
    raise exception using errcode = 'P0002', message = 'coca_rotation_has_no_participants';
  end if;

  select member.* into v_current
  from public.coca_rotation_members as rotation
  join public.members as member on member.id = rotation.member_id
  where rotation.position = mod(v_state.current_position, v_count) and member.is_active;
  select member.* into v_next
  from public.coca_rotation_members as rotation
  join public.members as member on member.id = rotation.member_id
  where rotation.position = mod(v_state.current_position + 1, v_count) and member.is_active;

  select coalesce(jsonb_agg(jsonb_build_object(
    'memberId', member.id, 'name', member.nome, 'photo', member.foto,
    'position', rotation.position, 'isCurrent', rotation.position = mod(v_state.current_position, v_count)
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
    'today', v_today, 'currentPosition', mod(v_state.current_position, v_count)
  );
end;
$function$;

grant execute on function public.get_coca_dashboard() to authenticated;

commit;
