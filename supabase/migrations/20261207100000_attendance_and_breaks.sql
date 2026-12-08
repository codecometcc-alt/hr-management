-- Attendance + break management.
--
-- Design notes
--  * Every row points at public.employees(id). There is no second employee table.
--  * The browser can only READ (row-level security). Every change goes through
--    the SECURITY DEFINER functions below, which take the caller from the JWT
--    (auth.uid()), never from a parameter, and run each action atomically.
--  * Time is decided by the database (public.app_now()), never by the browser.
--  * Rules (start time, grace, allowance...) are snapshotted onto each
--    attendance row at check-in, so changing settings never rewrites history.
--  * Nothing is ever deleted: breaks are sessions made of segments, and a pause
--    simply closes the running segment. Duration = sum of segments.
--  * Errors are raised as P0001 with the machine-readable code in HINT.

-- ---------------------------------------------------------------- helpers ---

create function public.app_now() returns timestamptz
language sql volatile set search_path = '' as $$ select clock_timestamp() $$;

create function public.prevent_delete() returns trigger
language plpgsql set search_path = '' as $$
begin
  raise exception 'Attendance history cannot be deleted.' using errcode = 'P0001', hint = 'immutable';
end;
$$;

-- --------------------------------------------------------------- settings ---

create table public.attendance_settings (
  id                      boolean primary key default true check (id), -- exactly one row
  expected_start_time     time    not null default '09:00',
  work_minutes            integer not null default 480 check (work_minutes between 60 and 960),
  break_allowance_minutes integer not null default 60  check (break_allowance_minutes between 0 and 480),
  late_grace_minutes      integer not null default 10  check (late_grace_minutes between 0 and 120),
  timezone                text    not null default 'Asia/Kolkata',
  updated_by              uuid references public.employees (id) on delete set null,
  updated_at              timestamptz not null default now()
);
insert into public.attendance_settings default values;

create trigger attendance_settings_set_updated_at
  before update on public.attendance_settings
  for each row execute function public.set_updated_at();

-- ----------------------------------------------------------------- tables ---

create table public.attendance_records (
  id                      uuid primary key default gen_random_uuid(),
  employee_id             uuid not null references public.employees (id) on delete restrict,
  work_date               date not null,           -- local date in the company time zone
  check_in_at             timestamptz not null,
  check_out_at            timestamptz,
  -- rules in force at check-in
  expected_start_at       timestamptz not null,
  expected_end_at         timestamptz not null,
  grace_minutes           integer not null,
  break_allowance_seconds integer not null,
  -- results
  is_late                 boolean not null default false,
  late_minutes            integer not null default 0,
  early_departure_minutes integer not null default 0,
  is_corrected            boolean not null default false,
  created_at              timestamptz not null default now(),
  updated_at              timestamptz not null default now(),
  constraint attendance_one_per_day unique (employee_id, work_date),
  constraint attendance_times_ordered check (check_out_at is null or check_out_at > check_in_at)
);
-- An employee can never have two open sessions.
create unique index attendance_one_open on public.attendance_records (employee_id)
  where check_out_at is null;
create index attendance_work_date_idx on public.attendance_records (work_date desc);

create trigger attendance_records_set_updated_at
  before update on public.attendance_records
  for each row execute function public.set_updated_at();

create type public.break_status as enum ('running', 'paused', 'ended');

create table public.break_sessions (
  id            uuid primary key default gen_random_uuid(),
  attendance_id uuid not null references public.attendance_records (id) on delete restrict,
  employee_id   uuid not null references public.employees (id) on delete restrict,
  status        public.break_status not null default 'running',
  started_at    timestamptz not null,
  ended_at      timestamptz,
  auto_closed   boolean not null default false, -- closed by an admin correction
  created_at    timestamptz not null default now(),
  constraint break_end_matches_status check ((status = 'ended') = (ended_at is not null))
);
-- One live (running or paused) break per day.
create unique index break_one_active on public.break_sessions (attendance_id)
  where status <> 'ended';
create index break_sessions_attendance_idx on public.break_sessions (attendance_id);

-- A segment is one stretch of time that counted as break time.
create table public.break_segments (
  id         uuid primary key default gen_random_uuid(),
  break_id   uuid not null references public.break_sessions (id) on delete restrict,
  started_at timestamptz not null,
  ended_at   timestamptz,
  constraint segment_ordered check (ended_at is null or ended_at >= started_at)
);
create unique index segment_one_open on public.break_segments (break_id) where ended_at is null;
create index break_segments_break_idx on public.break_segments (break_id);

create table public.attendance_corrections (
  id               uuid primary key default gen_random_uuid(),
  attendance_id    uuid not null references public.attendance_records (id) on delete restrict,
  corrected_by     uuid not null references public.employees (id) on delete restrict,
  reason           text not null check (char_length(btrim(reason)) between 5 and 500),
  old_check_in_at  timestamptz not null,
  old_check_out_at timestamptz,
  new_check_in_at  timestamptz not null,
  new_check_out_at timestamptz,
  created_at       timestamptz not null default now()
);
create index attendance_corrections_attendance_idx on public.attendance_corrections (attendance_id);

create trigger attendance_records_no_delete before delete on public.attendance_records
  for each row execute function public.prevent_delete();
create trigger break_sessions_no_delete before delete on public.break_sessions
  for each row execute function public.prevent_delete();
create trigger break_segments_no_delete before delete on public.break_segments
  for each row execute function public.prevent_delete();
create trigger attendance_corrections_no_delete before delete on public.attendance_corrections
  for each row execute function public.prevent_delete();

-- ------------------------------------------------------------------ views ---
-- security_invoker: the caller's row-level security applies to the view too.

create view public.break_overview with (security_invoker = true) as
select
  b.id, b.attendance_id, b.employee_id, b.status, b.started_at, b.ended_at, b.auto_closed,
  coalesce((
    select floor(sum(extract(epoch from coalesce(s.ended_at, public.app_now()) - s.started_at)))::integer
    from public.break_segments s where s.break_id = b.id
  ), 0) as duration_seconds,
  (select count(*)::integer from public.break_segments s where s.break_id = b.id)
    - 1 + (b.status = 'paused')::integer as pause_count,
  (select s.started_at from public.break_segments s
    where s.break_id = b.id and s.ended_at is null) as running_since
from public.break_sessions b;

create view public.attendance_overview with (security_invoker = true) as
select
  t.*,
  greatest(t.work_seconds - t.break_seconds, 0)             as productive_seconds,
  greatest(t.break_allowance_seconds - t.break_seconds, 0)  as remaining_break_seconds,
  greatest(t.break_seconds - t.break_allowance_seconds, 0)  as break_over_seconds
from (
  select
    a.id, a.employee_id, a.work_date, a.check_in_at, a.check_out_at,
    a.expected_start_at, a.expected_end_at, a.grace_minutes, a.break_allowance_seconds,
    a.is_late, a.late_minutes, a.early_departure_minutes,
    (a.early_departure_minutes > 0) as is_early_departure,
    a.is_corrected, (a.check_out_at is null) as is_open,
    a.created_at, a.updated_at,
    floor(extract(epoch from coalesce(a.check_out_at, public.app_now()) - a.check_in_at))::integer
      as work_seconds,
    coalesce((
      select floor(sum(extract(epoch from coalesce(s.ended_at, public.app_now()) - s.started_at)))::integer
      from public.break_sessions b
      join public.break_segments s on s.break_id = b.id
      where b.attendance_id = a.id
    ), 0) as break_seconds,
    (select count(*)::integer from public.break_sessions b where b.attendance_id = a.id) as break_count
  from public.attendance_records a
) t;

-- ------------------------------------------------------- row-level security ---

alter table public.attendance_settings    enable row level security;
alter table public.attendance_records     enable row level security;
alter table public.break_sessions         enable row level security;
alter table public.break_segments         enable row level security;
alter table public.attendance_corrections enable row level security;

create policy attendance_settings_select on public.attendance_settings
  for select to authenticated using (true);

create policy attendance_records_select on public.attendance_records
  for select to authenticated
  using (public.is_admin() or employee_id = public.current_employee_id());

create policy break_sessions_select on public.break_sessions
  for select to authenticated
  using (public.is_admin() or employee_id = public.current_employee_id());

-- Segments and corrections inherit visibility from their parent row.
create policy break_segments_select on public.break_segments
  for select to authenticated
  using (exists (select 1 from public.break_sessions b where b.id = break_id));

create policy attendance_corrections_select on public.attendance_corrections
  for select to authenticated
  using (exists (select 1 from public.attendance_records a where a.id = attendance_id));

-- No insert/update/delete policies on purpose: the browser cannot write.
revoke all on public.attendance_settings, public.attendance_records, public.break_sessions,
  public.break_segments, public.attendance_corrections,
  public.break_overview, public.attendance_overview
  from anon, authenticated;
grant select on public.attendance_settings, public.attendance_records, public.break_sessions,
  public.break_segments, public.attendance_corrections,
  public.break_overview, public.attendance_overview
  to authenticated;
grant all on public.attendance_settings, public.attendance_records, public.break_sessions,
  public.break_segments, public.attendance_corrections to service_role;

revoke all on function public.app_now() from public, anon;
grant execute on function public.app_now() to authenticated, service_role;
revoke all on function public.prevent_delete() from public, anon, authenticated;

-- -------------------------------------------------------- internal helpers ---

-- Caller must be an active employee-role user. Also serialises that person's
-- actions, so a double click cannot create two check-ins or two breaks.
create function public._att_caller() returns uuid
language plpgsql security definer set search_path = '' as $$
declare
  emp uuid := public.current_employee_id();
  r   public.app_role;
begin
  if emp is null then
    raise exception 'Your account is not active.' using errcode = 'P0001', hint = 'not_active';
  end if;
  select role into r from public.employees where id = emp;
  if r <> 'employee' then
    raise exception 'Attendance is recorded for employees only.' using errcode = 'P0001', hint = 'not_employee';
  end if;
  perform pg_advisory_xact_lock(hashtextextended(emp::text, 17));
  return emp;
end;
$$;

-- Everything the employee screen needs, in one round trip.
create function public._att_state(p_emp uuid) returns jsonb
language plpgsql security definer set search_path = '' as $$
declare
  s     public.attendance_settings;
  today date;
  rec   jsonb;
  rid   uuid;
begin
  select * into s from public.attendance_settings;
  today := (public.app_now() at time zone s.timezone)::date;

  -- An unfinished session from an earlier day wins over today's record.
  select to_jsonb(o), o.id into rec, rid
  from public.attendance_overview o
  where o.employee_id = p_emp and (o.is_open or o.work_date = today)
  order by o.is_open desc, o.work_date desc
  limit 1;

  return jsonb_build_object(
    'now', public.app_now(),
    'today', today,
    'settings', to_jsonb(s) - 'id' - 'updated_by',
    'attendance', rec,
    'stale_open', coalesce((rec ->> 'is_open')::boolean and (rec ->> 'work_date')::date < today, false),
    'breaks', coalesce((
      select jsonb_agg(to_jsonb(b) order by b.started_at)
      from public.break_overview b where b.attendance_id = rid
    ), '[]'::jsonb)
  );
end;
$$;

-- ------------------------------------------------------ employee actions ---

create function public.attendance_my_state() returns jsonb
language plpgsql security definer set search_path = '' as $$
declare emp uuid := public.current_employee_id();
begin
  if emp is null then
    raise exception 'Your account is not active.' using errcode = 'P0001', hint = 'not_active';
  end if;
  return public._att_state(emp);
end;
$$;

create function public.attendance_check_in() returns jsonb
language plpgsql security definer set search_path = '' as $$
declare
  emp       uuid := public._att_caller();
  s         public.attendance_settings;
  ts        timestamptz := public.app_now();
  wd        date;
  open_rec  public.attendance_records;
  exp_start timestamptz;
  late      boolean;
begin
  select * into s from public.attendance_settings;
  wd := (ts at time zone s.timezone)::date;

  select * into open_rec from public.attendance_records
   where employee_id = emp and check_out_at is null;
  if found then
    if open_rec.work_date = wd then
      raise exception 'You are already checked in.' using errcode = 'P0001', hint = 'already_checked_in';
    end if;
    raise exception 'You still have an open session from %. Ask an admin to correct it before checking in.',
      to_char(open_rec.work_date, 'DD Mon YYYY') using errcode = 'P0001', hint = 'open_session';
  end if;

  if exists (select 1 from public.attendance_records where employee_id = emp and work_date = wd) then
    raise exception 'You have already checked out today.' using errcode = 'P0001', hint = 'already_checked_out';
  end if;

  exp_start := (wd + s.expected_start_time) at time zone s.timezone;
  late := ts > exp_start + make_interval(mins => s.late_grace_minutes);

  insert into public.attendance_records (
    employee_id, work_date, check_in_at, expected_start_at, expected_end_at,
    grace_minutes, break_allowance_seconds, is_late, late_minutes
  ) values (
    emp, wd, ts, exp_start, exp_start + make_interval(mins => s.work_minutes),
    s.late_grace_minutes, s.break_allowance_minutes * 60, late,
    case when late then ceil(extract(epoch from ts - exp_start) / 60)::integer else 0 end
  );
  return public._att_state(emp);
exception when unique_violation then
  raise exception 'You are already checked in.' using errcode = 'P0001', hint = 'already_checked_in';
end;
$$;

-- Returns today's open record (locked), or raises the right error.
create function public._att_open_today(p_emp uuid, p_for text) returns public.attendance_records
language plpgsql security definer set search_path = '' as $$
declare
  s     public.attendance_settings;
  today date;
  rec   public.attendance_records;
begin
  select * into s from public.attendance_settings;
  today := (public.app_now() at time zone s.timezone)::date;

  select * into rec from public.attendance_records
   where employee_id = p_emp and check_out_at is null for update;
  if not found then
    if exists (select 1 from public.attendance_records where employee_id = p_emp and work_date = today) then
      if p_for = 'break' then
        raise exception 'You have checked out, so breaks can no longer be changed today.'
          using errcode = 'P0001', hint = 'checked_out';
      end if;
      raise exception 'You have already checked out today.' using errcode = 'P0001', hint = 'already_checked_out';
    end if;
    raise exception 'You have not checked in yet.' using errcode = 'P0001', hint = 'not_checked_in';
  end if;
  if rec.work_date < today then
    raise exception 'You have an open session from %. Ask an admin to correct it.',
      to_char(rec.work_date, 'DD Mon YYYY') using errcode = 'P0001', hint = 'open_session';
  end if;
  return rec;
end;
$$;

create function public.attendance_check_out() returns jsonb
language plpgsql security definer set search_path = '' as $$
declare
  emp uuid := public._att_caller();
  ts  timestamptz := public.app_now();
  rec public.attendance_records;
begin
  rec := public._att_open_today(emp, 'check_out');
  if exists (select 1 from public.break_sessions where attendance_id = rec.id and status <> 'ended') then
    raise exception 'End your break before checking out.' using errcode = 'P0001', hint = 'break_active';
  end if;
  update public.attendance_records set
    check_out_at = ts,
    early_departure_minutes =
      case when ts < rec.expected_end_at
           then ceil(extract(epoch from rec.expected_end_at - ts) / 60)::integer else 0 end
  where id = rec.id;
  return public._att_state(emp);
end;
$$;

create function public.break_start() returns jsonb
language plpgsql security definer set search_path = '' as $$
declare
  emp uuid := public._att_caller();
  ts  timestamptz := public.app_now();
  rec public.attendance_records;
  bid uuid;
begin
  rec := public._att_open_today(emp, 'break');
  if exists (select 1 from public.break_sessions where attendance_id = rec.id and status <> 'ended') then
    raise exception 'You already have a break in progress.' using errcode = 'P0001', hint = 'break_active';
  end if;
  insert into public.break_sessions (attendance_id, employee_id, started_at)
    values (rec.id, emp, ts) returning id into bid;
  insert into public.break_segments (break_id, started_at) values (bid, ts);
  return public._att_state(emp);
end;
$$;

create function public.break_pause() returns jsonb
language plpgsql security definer set search_path = '' as $$
declare
  emp uuid := public._att_caller();
  ts  timestamptz := public.app_now();
  rec public.attendance_records;
  b   public.break_sessions;
begin
  rec := public._att_open_today(emp, 'break');
  select * into b from public.break_sessions where attendance_id = rec.id and status <> 'ended' for update;
  if not found then
    raise exception 'You have no break in progress.' using errcode = 'P0001', hint = 'no_active_break';
  end if;
  if b.status = 'paused' then
    raise exception 'Your break is already paused.' using errcode = 'P0001', hint = 'break_already_paused';
  end if;
  update public.break_segments set ended_at = ts where break_id = b.id and ended_at is null;
  update public.break_sessions set status = 'paused' where id = b.id;
  return public._att_state(emp);
end;
$$;

create function public.break_resume() returns jsonb
language plpgsql security definer set search_path = '' as $$
declare
  emp uuid := public._att_caller();
  ts  timestamptz := public.app_now();
  rec public.attendance_records;
  b   public.break_sessions;
begin
  rec := public._att_open_today(emp, 'break');
  select * into b from public.break_sessions where attendance_id = rec.id and status <> 'ended' for update;
  if not found then
    raise exception 'You have no break in progress.' using errcode = 'P0001', hint = 'no_active_break';
  end if;
  if b.status = 'running' then
    raise exception 'Your break is already running.' using errcode = 'P0001', hint = 'break_not_paused';
  end if;
  insert into public.break_segments (break_id, started_at) values (b.id, ts);
  update public.break_sessions set status = 'running' where id = b.id;
  return public._att_state(emp);
end;
$$;

create function public.break_end() returns jsonb
language plpgsql security definer set search_path = '' as $$
declare
  emp uuid := public._att_caller();
  ts  timestamptz := public.app_now();
  rec public.attendance_records;
  b   public.break_sessions;
begin
  rec := public._att_open_today(emp, 'break');
  select * into b from public.break_sessions where attendance_id = rec.id and status <> 'ended' for update;
  if not found then
    raise exception 'You have no break in progress.' using errcode = 'P0001', hint = 'no_active_break';
  end if;
  -- A paused break has no open segment, so the paused time is not counted.
  update public.break_segments set ended_at = ts where break_id = b.id and ended_at is null;
  update public.break_sessions set status = 'ended', ended_at = ts where id = b.id;
  return public._att_state(emp);
end;
$$;

-- ---------------------------------------------------------- admin actions ---

-- Times are wall-clock values in the company time zone (timestamp, no zone).
create function public.admin_correct_attendance(
  p_attendance_id uuid,
  p_check_in      timestamp,
  p_check_out     timestamp,
  p_reason        text
) returns jsonb
language plpgsql security definer set search_path = '' as $$
declare
  admin_id uuid := public.current_employee_id();
  s        public.attendance_settings;
  a        public.attendance_records;
  ts       timestamptz := public.app_now();
  new_in   timestamptz;
  new_out  timestamptz;
  late     boolean;
  result   jsonb;
begin
  if not public.is_admin() or admin_id is null then
    raise exception 'Only an active admin can do this.' using errcode = 'P0001', hint = 'forbidden';
  end if;
  if char_length(btrim(coalesce(p_reason, ''))) < 5 then
    raise exception 'Enter a reason of at least 5 characters.' using errcode = 'P0001', hint = 'reason_required';
  end if;
  if char_length(btrim(p_reason)) > 500 then
    raise exception 'Keep the reason under 500 characters.' using errcode = 'P0001', hint = 'reason_required';
  end if;
  if p_check_in is null then
    raise exception 'Check-in time is required.' using errcode = 'P0001', hint = 'invalid_time';
  end if;

  select * into s from public.attendance_settings;
  select * into a from public.attendance_records where id = p_attendance_id for update;
  if not found then
    raise exception 'Attendance record not found.' using errcode = 'P0001', hint = 'not_found';
  end if;

  new_in  := p_check_in at time zone s.timezone;
  new_out := p_check_out at time zone s.timezone;

  if (new_in at time zone s.timezone)::date <> a.work_date then
    raise exception 'Check-in must stay on %.', to_char(a.work_date, 'DD Mon YYYY')
      using errcode = 'P0001', hint = 'invalid_time';
  end if;
  if new_in > ts or (new_out is not null and new_out > ts) then
    raise exception 'Times cannot be in the future.' using errcode = 'P0001', hint = 'invalid_time';
  end if;
  if new_out is not null and (new_out <= new_in or new_out > new_in + interval '24 hours') then
    raise exception 'Check-out must be after check-in and within 24 hours of it.'
      using errcode = 'P0001', hint = 'invalid_time';
  end if;
  if new_in = a.check_in_at and new_out is not distinct from a.check_out_at then
    raise exception 'Nothing was changed.' using errcode = 'P0001', hint = 'no_changes';
  end if;

  -- Breaks must still fit inside the corrected day.
  if exists (
    select 1 from public.break_sessions b where b.attendance_id = a.id and b.started_at < new_in
  ) then
    raise exception 'A break started before the corrected check-in time.'
      using errcode = 'P0001', hint = 'break_conflict';
  end if;
  if new_out is not null and exists (
    select 1 from public.break_sessions b
    join public.break_segments g on g.break_id = b.id
    where b.attendance_id = a.id and (g.started_at > new_out or g.ended_at > new_out)
  ) then
    raise exception 'A break ran past the corrected check-out time.'
      using errcode = 'P0001', hint = 'break_conflict';
  end if;

  -- Closing the day closes a break that was left open, and keeps it on record.
  if new_out is not null then
    update public.break_segments g set ended_at = new_out
      from public.break_sessions b
     where g.break_id = b.id and b.attendance_id = a.id and g.ended_at is null;
    update public.break_sessions set status = 'ended', ended_at = new_out, auto_closed = true
     where attendance_id = a.id and status <> 'ended';
  end if;

  late := new_in > a.expected_start_at + make_interval(mins => a.grace_minutes);
  begin
    update public.attendance_records set
      check_in_at = new_in,
      check_out_at = new_out,
      is_late = late,
      late_minutes = case when late then ceil(extract(epoch from new_in - a.expected_start_at) / 60)::integer else 0 end,
      early_departure_minutes =
        case when new_out is not null and new_out < a.expected_end_at
             then ceil(extract(epoch from a.expected_end_at - new_out) / 60)::integer else 0 end,
      is_corrected = true
    where id = a.id;
  exception when unique_violation then
    raise exception 'This employee already has another open session.' using errcode = 'P0001', hint = 'open_session';
  end;

  insert into public.attendance_corrections (
    attendance_id, corrected_by, reason,
    old_check_in_at, old_check_out_at, new_check_in_at, new_check_out_at
  ) values (a.id, admin_id, btrim(p_reason), a.check_in_at, a.check_out_at, new_in, new_out);

  select to_jsonb(o) into result from public.attendance_overview o where o.id = a.id;
  return result;
end;
$$;

create function public.admin_update_attendance_settings(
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
  returning * into s;
  return to_jsonb(s) - 'id' - 'updated_by';
end;
$$;

-- ----------------------------------------------------- function privileges ---

revoke all on function
  public._att_caller(), public._att_state(uuid), public._att_open_today(uuid, text)
  from public, anon, authenticated;

revoke all on function
  public.attendance_my_state(), public.attendance_check_in(), public.attendance_check_out(),
  public.break_start(), public.break_pause(), public.break_resume(), public.break_end(),
  public.admin_correct_attendance(uuid, timestamp, timestamp, text),
  public.admin_update_attendance_settings(time, integer, integer, integer, text)
  from public, anon;
grant execute on function
  public.attendance_my_state(), public.attendance_check_in(), public.attendance_check_out(),
  public.break_start(), public.break_pause(), public.break_resume(), public.break_end(),
  public.admin_correct_attendance(uuid, timestamp, timestamp, text),
  public.admin_update_attendance_settings(time, integer, integer, integer, text)
  to authenticated, service_role;