-- Supabase enables pg_safeupdate, which rejects UPDATE without WHERE.
create or replace function public.admin_update_attendance_settings(
  p_expected_start_time     time,
  p_work_minutes            integer,
  p_break_allowance_minutes integer,
  p_late_grace_minutes      integer,
  p_timezone                text
) returns jsonb
language plpgsql security definer set search_path = '' as $$
declare
  admin_id uuid := public.current_employee_id();
  s        public.attendance_settings;
begin
  if not public.is_admin() or admin_id is null then
    raise exception 'Only an active admin can do this.' using errcode = 'P0001', hint = 'forbidden';
  end if;
  if p_expected_start_time is null then
    raise exception 'Enter the expected arrival time.' using errcode = 'P0001', hint = 'invalid_settings';
  end if;
  if p_work_minutes is null or p_work_minutes not between 60 and 960 then
    raise exception 'Working hours must be between 1 and 16 hours.' using errcode = 'P0001', hint = 'invalid_settings';
  end if;
  if p_break_allowance_minutes is null or p_break_allowance_minutes not between 0 and 480 then
    raise exception 'Break allowance must be between 0 and 8 hours.' using errcode = 'P0001', hint = 'invalid_settings';
  end if;
  if p_late_grace_minutes is null or p_late_grace_minutes not between 0 and 120 then
    raise exception 'Grace period must be between 0 and 120 minutes.' using errcode = 'P0001', hint = 'invalid_settings';
  end if;
  if p_timezone is null or not exists (select 1 from pg_catalog.pg_timezone_names where name = p_timezone) then
    raise exception 'Unknown time zone.' using errcode = 'P0001', hint = 'invalid_settings';
  end if;

  update public.attendance_settings set
    expected_start_time = p_expected_start_time,
    work_minutes = p_work_minutes,
    break_allowance_minutes = p_break_allowance_minutes,
    late_grace_minutes = p_late_grace_minutes,
    timezone = p_timezone,
    updated_by = admin_id
  where id                      -- the table has exactly one row (id = true)
  returning * into s;
  return to_jsonb(s) - 'id' - 'updated_by';
end;
$$;