-- =============================================================================
-- Point rules engine
--
-- * Every point change is a row in point_transactions (the ledger). Balances
--   are always summed from posted rows; nothing stores a balance.
-- * Rules with a `trigger` run automatically. Each automatic entry has a
--   unique source_key (e.g. 'task-done:<task id>') so it can never be
--   credited twice, however often the checks run.
-- * A rule only looks at activity after it was switched on (`active_since`),
--   so switching a rule on never back-charges old history.
-- * Ledger rows cannot be edited or deleted by clients. Mistakes are undone
--   with a reversal entry that points at the original.
-- * Reward points stay separate from quality ratings: ratings live in
--   task_reviews and are only read here.
-- =============================================================================

-- ---- 1. Columns ---------------------------------------------------------------

alter table public.point_rules
  add column if not exists description text not null default '',
  add column if not exists options jsonb not null default '{}'::jsonb,
  add column if not exists active_since timestamptz,
  add column if not exists sort_order int not null default 100,
  add column if not exists updated_by uuid references public.employees(id),
  add column if not exists updated_at timestamptz not null default now();

alter table public.point_transactions
  add column if not exists rule_id uuid references public.point_rules(id),
  add column if not exists details jsonb not null default '{}'::jsonb,
  add column if not exists reverses_id bigint references public.point_transactions(id),
  add column if not exists decided_at timestamptz,
  add column if not exists decision_note text;

create unique index if not exists point_transactions_one_reversal
  on public.point_transactions (reverses_id) where reverses_id is not null;
create index if not exists point_transactions_employee_idx
  on public.point_transactions (employee_id, created_at desc);
create index if not exists point_transactions_task_idx
  on public.point_transactions (task_id) where task_id is not null;
create index if not exists point_transactions_review_idx
  on public.point_transactions (review_id) where review_id is not null;

-- Replace older check constraints with one consistent set. NOT VALID keeps
-- any historical rows that used other category names.
do $$
declare c record;
begin
  for c in
    select conrelid::regclass as tbl, conname
    from pg_constraint
    where contype = 'c'
      and conrelid in ('public.point_rules'::regclass, 'public.point_transactions'::regclass)
  loop
    execute format('alter table %s drop constraint %I', c.tbl, c.conname);
  end loop;
end $$;

alter table public.point_rules
  add constraint point_rules_kind_check check (kind in ('award', 'deduction')),
  add constraint point_rules_points_check check (points between 1 and 1000),
  add constraint point_rules_name_check check (length(btrim(name)) between 2 and 80),
  add constraint point_rules_category_check check (
    category in ('task', 'deadline', 'quality', 'performance', 'attendance', 'initiative', 'policy', 'other')
  ) not valid;

alter table public.point_transactions
  add constraint point_transactions_amount_check check (amount <> 0),
  add constraint point_transactions_status_check check (status in ('pending', 'posted', 'rejected')),
  add constraint point_transactions_reason_check check (length(btrim(reason)) > 0);

-- ---- 2. Leave hook --------------------------------------------------------------
-- Approved leave must never count as an absence. The leaves module is not
-- built yet; this table is the shape it should use. Until it exists in the
-- UI, admins can record approved leave here directly.

create table if not exists public.leave_requests (
  id uuid primary key default gen_random_uuid(),
  employee_id uuid not null references public.employees(id),
  start_date date not null,
  end_date date not null,
  status text not null default 'pending' check (status in ('pending', 'approved', 'rejected', 'cancelled')),
  reason text not null default '',
  created_at timestamptz not null default now(),
  check (end_date >= start_date)
);
alter table public.leave_requests enable row level security;
drop policy if exists leave_requests_read on public.leave_requests;
create policy leave_requests_read on public.leave_requests
  for select to authenticated using (task_is_admin() or employee_id = task_me());

create or replace function public.points_on_leave(p_employee uuid, p_day date)
returns boolean language sql stable security definer set search_path = public as $$
  select exists (
    select 1 from leave_requests
    where employee_id = p_employee and status = 'approved'
      and p_day between start_date and end_date
  )
$$;

-- ---- 3. Small helpers -----------------------------------------------------------

create or replace function public.points_tz()
returns text language sql stable security definer set search_path = public as $$
  select coalesce((select timezone from attendance_settings limit 1), 'UTC')
$$;

create or replace function public.points_rule(p_trigger text)
returns public.point_rules language sql stable security definer set search_path = public as $$
  select * from point_rules where "trigger" = p_trigger
$$;

create or replace function public.points_eligible(p_employee uuid)
returns boolean language sql stable security definer set search_path = public as $$
  select exists (select 1 from employees where id = p_employee and role = 'employee' and status = 'active')
$$;

create or replace function public.points_fmt_date(p_day date)
returns text language sql immutable as $$ select to_char(p_day, 'Dy FMDD Mon YYYY') $$;

create or replace function public.points_fmt_month(p_month date)
returns text language sql immutable as $$ select to_char(p_month, 'FMMonth YYYY') $$;

create or replace function public.points_fmt_time(p_at timestamptz)
returns text language sql stable security definer set search_path = public as $$
  select to_char(p_at at time zone points_tz(), 'FMDD Mon YYYY, FMHH12:MI am')
$$;

create or replace function public.points_fmt_hours(p_hours numeric)
returns text language sql immutable as $$
  select case
    when p_hours >= 48 then floor(p_hours / 24)::int || ' days'
    when p_hours >= 24 then '1 day ' || floor(p_hours - 24)::int || ' h'
    when p_hours >= 1 then floor(p_hours)::int || ' h'
    else greatest(1, round(p_hours * 60))::int || ' min'
  end
$$;

/** Work days (ISO 1 = Mon .. 7 = Sun) and holidays come from the absence rule's options. */
create or replace function public.points_work_days()
returns int[] language sql stable security definer set search_path = public as $$
  select coalesce(
    (select array_agg(value::int) from jsonb_array_elements_text(
      (select options -> 'work_days' from point_rules where "trigger" = 'absence'))),
    array[1, 2, 3, 4, 5, 6])
$$;

create or replace function public.points_holidays()
returns date[] language sql stable security definer set search_path = public as $$
  select coalesce(
    (select array_agg(value::date) from jsonb_array_elements_text(
      (select options -> 'holidays' from point_rules where "trigger" = 'absence'))),
    array[]::date[])
$$;

/** Working days in [from, to] with no attendance record and no approved leave. */
create or replace function public.points_absent_days(p_employee uuid, p_from date, p_to date)
returns date[] language sql stable security definer set search_path = public as $$
  select coalesce(array_agg(d::date order by d), array[]::date[])
  from generate_series(p_from, p_to, interval '1 day') d
  where extract(isodow from d)::int = any (points_work_days())
    and d::date <> all (points_holidays())
    and not exists (select 1 from attendance_records a where a.employee_id = p_employee and a.work_date = d::date)
    and not points_on_leave(p_employee, d::date)
$$;

-- Marks this transaction as the points engine, which is the only writer
-- allowed to change ledger rows (approve/reject pending ones).
create or replace function public.points_engine_on()
returns void language sql as $$ select set_config('points.engine', 'on', true) $$;

-- ---- 4. Posting -------------------------------------------------------------------

create or replace function public.points_post(
  p_employee uuid,
  p_rule public.point_rules,
  p_points int,
  p_key text,
  p_reason text,
  p_details jsonb default '{}'::jsonb,
  p_task uuid default null,
  p_attendance uuid default null,
  p_review bigint default null,
  p_created_by uuid default null,
  p_skip_approval boolean default false
) returns bigint
language plpgsql security definer set search_path = public as $$
declare v_id bigint;
begin
  if p_points is null or p_points <= 0 then return null; end if;
  insert into point_transactions (
    employee_id, amount, category, reason, task_id, attendance_id, review_id,
    source_key, status, created_by, rule_id, details
  ) values (
    p_employee,
    case when p_rule.kind = 'deduction' then -p_points else p_points end,
    p_rule.category, p_reason, p_task, p_attendance, p_review, p_key,
    case when p_rule.requires_approval and not p_skip_approval then 'pending' else 'posted' end,
    p_created_by, p_rule.id,
    coalesce(p_details, '{}'::jsonb) || jsonb_build_object('rule_name', p_rule.name)
  )
  on conflict (source_key) do nothing
  returning id into v_id;
  return v_id;
end $$;

/** Rows written earlier in this same transaction (e.g. by the review RPC). */
create or replace function public.points_written_now(p_created timestamptz, p_xmin xid)
returns boolean language sql stable as $$
  select p_created = now() or p_xmin::text::bigint = (txid_current() % 4294967296)
$$;

-- ---- 5. Task and review rules (run when the work is approved) -------------------

create or replace function public.points_on_task_completed(p_task uuid)
returns void language plpgsql security definer set search_path = public as $$
declare
  t record;
  r point_rules;
  v_done timestamptz;
  v_sub timestamptz;
  v_amount int;
  v_hours numeric;
  v_source text;
begin
  perform points_engine_on();
  select tk.*, (tk.created_by = tk.assignee_id) as is_personal into t from tasks tk where tk.id = p_task;
  if not found or t.status <> 'completed' then return; end if;

  -- The review step may have written its own reward row in this transaction.
  -- The rules below decide instead, so that row is replaced (never doubled).
  delete from point_transactions p
  where p.task_id = p_task and p.rule_id is null and p.amount > 0
    and p.source_key not like 'manual:%'
    and points_written_now(p.created_at, p.xmin);

  if not points_eligible(t.assignee_id) then return; end if;

  select max(created_at) into v_done from task_events where task_id = p_task and kind = 'approved';
  v_done := coalesce(v_done, now());
  select max(created_at) into v_sub from task_events
  where task_id = p_task and kind = 'submitted' and created_at <= v_done;

  -- Completing tasks
  r := points_rule('task_completed');
  if r.id is not null and r.active and r.active_since <= v_done
     -- credited before this engine existed
     and not exists (select 1 from point_transactions where task_id = p_task and rule_id is null and amount > 0)
  then
    if coalesce((r.options ->> 'use_task_reward')::boolean, true) and coalesce(t.awarded_points, 0) > 0 then
      v_amount := t.awarded_points;
      v_source := 'task_reward';
    else
      v_amount := r.points;
      v_source := 'rule';
    end if;
    perform points_post(
      t.assignee_id, r, v_amount, 'task-done:' || p_task,
      format('Completed the task "%s" and the admin approved the work. %s',
        t.title,
        case when v_source = 'task_reward'
          then format('%s points is the reward set for this task.', v_amount)
          else format('Standard %s points for an approved task.', v_amount) end),
      jsonb_build_object('task_title', t.title, 'points_from', v_source, 'approved_at', v_done),
      p_task, null, null);
  end if;

  -- Completing tasks before the deadline (assigned tasks only: personal tasks
  -- have self-chosen deadlines)
  r := points_rule('task_early');
  if r.id is not null and r.active and r.active_since <= v_done and not t.is_personal and v_sub is not null
     and v_sub < t.due_at - make_interval(hours => coalesce(r.threshold, 0)::int)
  then
    v_hours := extract(epoch from (t.due_at - v_sub)) / 3600;
    perform points_post(
      t.assignee_id, r, r.points, 'task-early:' || p_task,
      format('Submitted "%s" %s before the deadline (due %s, submitted %s).',
        t.title, points_fmt_hours(v_hours), points_fmt_time(t.due_at), points_fmt_time(v_sub)),
      jsonb_build_object('task_title', t.title, 'due_at', t.due_at, 'submitted_at', v_sub,
        'hours_early', round(v_hours, 1), 'needed_hours', coalesce(r.threshold, 0)),
      p_task, null, null);
  end if;
end $$;

create or replace function public.points_on_review(p_review bigint)
returns void language plpgsql security definer set search_path = public as $$
declare
  rv record;
  r point_rules;
  v_title text;
begin
  perform points_engine_on();
  select * into rv from task_reviews where id = p_review;
  if not found then return; end if;

  delete from point_transactions p
  where p.review_id = p_review and p.rule_id is null and p.amount > 0
    and p.source_key not like 'manual:%'
    and points_written_now(p.created_at, p.xmin);

  if rv.decision <> 'approved' or rv.overall is null or not points_eligible(rv.assignee_id) then return; end if;
  if exists (select 1 from point_transactions where review_id = p_review and rule_id is null and amount > 0) then
    return; -- credited before this engine existed
  end if;

  -- One quality bonus per review: the highest tier the rating reaches.
  select * into r from point_rules
  where "trigger" in ('quality_high', 'quality_exceptional')
    and active and active_since <= rv.created_at and rv.overall >= threshold
  order by threshold desc
  limit 1;
  if not found then return; end if;

  select title into v_title from tasks where id = rv.task_id;
  perform points_post(
    rv.assignee_id, r, r.points, 'quality:' || p_review,
    format('Quality rating of %s/5 on "%s" reached the %s/5 needed for "%s".',
      to_char(rv.overall, 'FM0.0'), v_title, to_char(r.threshold, 'FM0.0'), r.name),
    jsonb_build_object('task_title', v_title, 'rating', round(rv.overall, 1), 'needed_rating', r.threshold),
    rv.task_id, null, p_review);
end $$;

-- Deferred, so they run at commit, after the review RPC has finished writing.
create or replace function public.points_task_trigger()
returns trigger language plpgsql security definer set search_path = public as $$
begin
  if new.status = 'completed' and old.status is distinct from 'completed' then
    perform points_on_task_completed(new.id);
  end if;
  return null;
end $$;

create or replace function public.points_review_trigger()
returns trigger language plpgsql security definer set search_path = public as $$
begin
  perform points_on_review(new.id);
  return null;
end $$;

-- ---- 6. Remove the previous automatic logic ---------------------------------

do $$
declare t record;
begin
  for t in
    select tg.tgname, tg.tgrelid::regclass as tbl
    from pg_trigger tg join pg_proc p on p.oid = tg.tgfoid
    where not tg.tgisinternal
      and tg.tgrelid in ('public.tasks'::regclass, 'public.task_reviews'::regclass,
        'public.task_events'::regclass, 'public.attendance_records'::regclass,
        'public.point_transactions'::regclass)
      and (p.proname ilike '%point%' or tg.tgname ilike '%point%')
  loop
    execute format('drop trigger %I on %s', t.tgname, t.tbl);
  end loop;
end $$;

do $$
declare f record;
begin
  for f in
    select p.oid::regprocedure as sig from pg_proc p join pg_namespace n on n.oid = p.pronamespace
    where n.nspname = 'public' and p.proname in ('points_add', 'points_decide')
  loop
    execute format('drop function %s', f.sig);
  end loop;
end $$;

create constraint trigger points_after_task_completed
  after update of status on public.tasks
  deferrable initially deferred
  for each row execute function public.points_task_trigger();

create constraint trigger points_after_review
  after insert on public.task_reviews
  deferrable initially deferred
  for each row execute function public.points_review_trigger();

-- ---- 7. Ledger protection -------------------------------------------------------

create or replace function public.points_guard()
returns trigger language plpgsql as $$
begin
  if current_setting('points.engine', true) = 'on' then
    return case when tg_op = 'DELETE' then old else new end;
  end if;
  raise exception 'Point entries cannot be changed or deleted. Add a reversal instead.'
    using errcode = 'P0001', hint = 'ledger_locked';
end $$;

drop trigger if exists points_guard on public.point_transactions;
create trigger points_guard
  before update or delete on public.point_transactions
  for each row execute function public.points_guard();

-- ---- 8. Scheduled checks (attendance, deadlines, monthly rules, catch-up) -------

create or replace function public.points_run_checks()
returns int language plpgsql security definer set search_path = public as $$
declare
  tz text := points_tz();
  v_today date := (now() at time zone points_tz())::date;
  v_this_month date := date_trunc('month', (now() at time zone points_tz()))::date;
  v_before bigint;
  r point_rules;
  v_since date;
  e record;
  x record;
  m date;
  v_n int;
  v_avg numeric;
  v_late int;
  v_present int;
  v_absent date[];
  v_min int;
begin
  if auth.uid() is not null and task_me() is null then
    raise exception 'Not allowed.' using errcode = 'P0001', hint = 'forbidden';
  end if;
  perform pg_advisory_xact_lock(hashtext('points_run_checks'));
  perform points_engine_on();
  select coalesce(max(id), 0) into v_before from point_transactions;

  -- Catch-up: approvals that happened while a check could not run.
  for x in
    select t.id from tasks t
    where t.status = 'completed'
      and exists (select 1 from task_events ev where ev.task_id = t.id and ev.kind = 'approved'
        and ev.created_at >= (select min(active_since) from point_rules
          where "trigger" in ('task_completed', 'task_early') and active))
  loop
    perform points_on_task_completed(x.id);
  end loop;
  for x in
    select rv.id from task_reviews rv
    where rv.decision = 'approved'
      and rv.created_at >= (select min(active_since) from point_rules
        where "trigger" in ('quality_high', 'quality_exceptional') and active)
  loop
    perform points_on_review(x.id);
  end loop;

  -- Missing deadlines: an assigned task not submitted by its deadline (+ grace).
  r := points_rule('deadline_missed');
  if r.id is not null and r.active then
    for x in
      select o.*,
        (select max(ev.created_at) from task_events ev where ev.task_id = o.id and ev.kind = 'submitted') as submitted_at
      from tasks o
      where o.created_by <> o.assignee_id
        and o.due_at >= r.active_since
        and o.due_at + make_interval(hours => coalesce(r.threshold, 0)::int) < now()
        and not exists (
          select 1 from task_events ev where ev.task_id = o.id and ev.kind = 'submitted'
            and ev.created_at <= o.due_at + make_interval(hours => coalesce(r.threshold, 0)::int))
    loop
      continue when not points_eligible(x.assignee_id);
      perform points_post(
        x.assignee_id, r, r.points, 'deadline:' || x.id,
        format('Missed the deadline for "%s" (due %s). %s', x.title, points_fmt_time(x.due_at),
          case when x.submitted_at is null then 'It was not submitted by then.'
            else 'It was submitted late, on ' || points_fmt_time(x.submitted_at) || '.' end),
        jsonb_build_object('task_title', x.title, 'due_at', x.due_at, 'grace_hours', coalesce(r.threshold, 0)),
        x.id, null, null);
    end loop;
  end if;

  -- Repeated late arrivals: one deduction per month once the count is reached.
  r := points_rule('late_month');
  if r.id is not null and r.active then
    v_since := (r.active_since at time zone tz)::date;
    for x in
      select a.employee_id, date_trunc('month', a.work_date)::date as month,
             count(*)::int as n, array_agg(a.work_date order by a.work_date) as days,
             (array_agg(a.id order by a.work_date desc))[1] as last_id
      from attendance_records a
      where a.is_late and a.work_date >= v_since
      group by 1, 2
      having count(*) >= greatest(1, coalesce(r.threshold, 3))
    loop
      continue when not points_eligible(x.employee_id);
      perform points_post(
        x.employee_id, r, r.points, 'late:' || x.employee_id || ':' || to_char(x.month, 'YYYY-MM'),
        format('Late %s times in %s (deduction applies from %s late arrivals). Late on: %s.',
          x.n, points_fmt_month(x.month), greatest(1, coalesce(r.threshold, 3))::int,
          (select string_agg(to_char(d, 'FMDD Mon'), ', ') from unnest(x.days) d)),
        jsonb_build_object('month', to_char(x.month, 'YYYY-MM'), 'late_count', x.n,
          'late_days', to_jsonb(x.days), 'needed_count', coalesce(r.threshold, 3)),
        null, x.last_id, null);
    end loop;
  end if;

  -- Unauthorized absence: a working day with no check-in and no approved leave.
  r := points_rule('absence');
  if r.id is not null and r.active then
    v_since := (r.active_since at time zone tz)::date;
    for e in select id, joining_date from employees where role = 'employee' and status = 'active' loop
      foreach m in array points_absent_days(e.id, greatest(v_since, e.joining_date, v_today - 60), v_today - 1) loop
        perform points_post(
          e.id, r, r.points, 'absence:' || e.id || ':' || m,
          format('Absent on %s: no check-in and no approved leave for that working day.', points_fmt_date(m)),
          jsonb_build_object('date', m),
          null, null, null);
      end loop;
    end loop;
  end if;

  -- An absence that is now covered (approved leave added later, or an
  -- attendance record created) is undone automatically.
  for x in
    select p.* from point_transactions p join point_rules pr on pr.id = p.rule_id
    where pr."trigger" = 'absence' and p.status <> 'rejected' and p.reverses_id is null
      and not exists (select 1 from point_transactions q where q.reverses_id = p.id)
      and (points_on_leave(p.employee_id, (p.details ->> 'date')::date)
        or exists (select 1 from attendance_records a where a.employee_id = p.employee_id
          and a.work_date = (p.details ->> 'date')::date))
  loop
    if x.status = 'pending' then
      update point_transactions set status = 'rejected', decided_at = now(),
        decision_note = 'Closed automatically: the day is covered by approved leave or attendance.'
      where id = x.id;
    else
      insert into point_transactions (employee_id, amount, category, reason, source_key, status,
        rule_id, reverses_id, details, attendance_id)
      values (x.employee_id, -x.amount, x.category,
        format('Absence on %s cancelled: the day is now covered by approved leave or a check-in.',
          points_fmt_date((x.details ->> 'date')::date)),
        'reverse:' || x.id, 'posted', x.rule_id, x.id,
        jsonb_build_object('rule_name', 'Reversal', 'date', x.details ->> 'date', 'automatic', true),
        null)
      on conflict (source_key) do nothing;
    end if;
  end loop;

  -- Monthly rules, for the last three finished months.
  for m in
    select g::date from generate_series(v_this_month - interval '3 months', v_this_month - interval '1 month', interval '1 month') g
  loop
    -- Consistent performance
    r := points_rule('consistent_month');
    if r.id is not null and r.active and (m + interval '1 month') > r.active_since at time zone tz then
      v_min := greatest(1, coalesce((r.options ->> 'min_reviews')::int, 3));
      for e in select id from employees where role = 'employee' and status = 'active' loop
        select count(*), avg(overall) into v_n, v_avg from task_reviews
        where assignee_id = e.id and decision = 'approved' and overall is not null
          and (created_at at time zone tz)::date >= m and (created_at at time zone tz)::date < m + interval '1 month';
        if v_n >= v_min and v_avg >= coalesce(r.threshold, 4) then
          perform points_post(e.id, r, r.points, 'consistent:' || e.id || ':' || to_char(m, 'YYYY-MM'),
            format('Consistent quality in %s: average rating %s/5 across %s approved tasks (needs %s/5 over at least %s tasks).',
              points_fmt_month(m), to_char(v_avg, 'FM0.0'), v_n, to_char(coalesce(r.threshold, 4), 'FM0.0'), v_min),
            jsonb_build_object('month', to_char(m, 'YYYY-MM'), 'average', round(v_avg, 2), 'reviews', v_n),
            null, null, null);
        end if;
      end loop;
    end if;

    -- Good attendance
    r := points_rule('attendance_month');
    if r.id is not null and r.active and (m + interval '1 month') > r.active_since at time zone tz then
      v_min := greatest(1, coalesce((r.options ->> 'min_days')::int, 20));
      for e in select id, joining_date from employees where role = 'employee' and status = 'active' and joining_date < m + interval '1 month' loop
        select count(*), count(*) filter (where is_late) into v_present, v_late from attendance_records
        where employee_id = e.id and work_date >= m and work_date < m + interval '1 month';
        v_absent := points_absent_days(e.id, greatest(m, e.joining_date), (m + interval '1 month' - interval '1 day')::date);
        if v_present >= v_min and v_late <= coalesce(r.threshold, 0) and cardinality(v_absent) = 0 then
          perform points_post(e.id, r, r.points, 'attendance:' || e.id || ':' || to_char(m, 'YYYY-MM'),
            format('Good attendance in %s: present %s days, late %s times, no unauthorized absences.',
              points_fmt_month(m), v_present, v_late),
            jsonb_build_object('month', to_char(m, 'YYYY-MM'), 'present_days', v_present, 'late_count', v_late),
            null, null, null);
        end if;
      end loop;
    end if;
  end loop;

  return (select count(*) from point_transactions where id > v_before);
end $$;

-- ---- 9. Admin actions -------------------------------------------------------------

create or replace function public.points_fail(p_message text, p_code text default 'invalid')
returns void language plpgsql as $$
begin
  raise exception '%', p_message using errcode = 'P0001', hint = p_code;
end $$;

create or replace function public.points_add(
  p_employee uuid,
  p_rule uuid,
  p_points int,
  p_reason text,
  p_request uuid,
  p_task uuid default null,
  p_attendance uuid default null,
  p_review bigint default null,
  p_date date default null
) returns bigint
language plpgsql security definer set search_path = public as $$
declare
  r point_rules;
  v_emp record;
  v_key text;
  v_id bigint;
  v_task_title text;
  v_reason text := btrim(coalesce(p_reason, ''));
  v_details jsonb := jsonb_build_object('manual', true);
begin
  if not task_is_admin() then perform points_fail('Only an admin can add or deduct points.', 'forbidden'); end if;
  perform points_engine_on();

  select * into v_emp from employees where id = p_employee;
  if not found or v_emp.role <> 'employee' then perform points_fail('Choose an employee.'); end if;
  if v_emp.status <> 'active' then perform points_fail(v_emp.full_name || ' is inactive.'); end if;
  select * into r from point_rules where id = p_rule;
  if not found then perform points_fail('Choose what the points are for.'); end if;
  if not r.active then
    perform points_fail('"' || r.name || '" is switched off. Switch it on in Set rules, or choose another rule.');
  end if;
  if p_points is null or p_points < 1 or p_points > 1000 then
    perform points_fail('Points must be a whole number from 1 to 1000.');
  end if;
  if length(v_reason) < 5 then
    perform points_fail('Write a short reason (at least 5 characters). The employee will see it.');
  end if;
  if length(v_reason) > 500 then perform points_fail('Keep the reason under 500 characters.'); end if;

  if p_review is not null then
    select task_id into p_task from task_reviews
    where id = p_review and assignee_id = p_employee and decision = 'approved';
    if not found then perform points_fail('Choose one of this employee''s approved work reviews.'); end if;
  end if;
  if p_task is not null then
    select title into v_task_title from tasks where id = p_task and assignee_id = p_employee;
    if not found then perform points_fail('That task does not belong to this employee.'); end if;
    v_details := v_details || jsonb_build_object('task_title', v_task_title);
  end if;
  if p_attendance is not null then
    select work_date into p_date from attendance_records where id = p_attendance and employee_id = p_employee;
    if not found then perform points_fail('That attendance day does not belong to this employee.'); end if;
  end if;
  if r.category = 'quality' and p_review is null then
    perform points_fail('Quality points need an approved work review. Choose the review.');
  end if;

  v_key := case r."trigger"
    when 'task_completed' then 'task-done:' || p_task
    when 'task_early' then 'task-early:' || p_task
    when 'deadline_missed' then 'deadline:' || p_task
    when 'quality_high' then 'quality:' || p_review
    when 'quality_exceptional' then 'quality:' || p_review
    when 'absence' then 'absence:' || p_employee || ':' || p_date
    else null end;
  if r."trigger" in ('task_completed', 'task_early', 'deadline_missed') and p_task is null then
    perform points_fail('Choose the task this is for.');
  end if;
  if r."trigger" = 'absence' then
    if p_date is null then perform points_fail('Choose the day of the absence.'); end if;
    if points_on_leave(p_employee, p_date) then
      perform points_fail(v_emp.full_name || ' was on approved leave that day, so it is not an absence.');
    end if;
    if exists (select 1 from attendance_records where employee_id = p_employee and work_date = p_date) then
      perform points_fail(v_emp.full_name || ' checked in that day, so it is not an absence.');
    end if;
    v_details := v_details || jsonb_build_object('date', p_date);
  end if;

  if v_key is not null then
    select id into v_id from point_transactions where source_key = v_key;
    if found then
      perform points_fail(format('Points for this were already recorded (entry #%s). Nothing was added twice.', v_id), 'duplicate');
    end if;
  else
    v_key := 'manual:' || p_request;
    select id into v_id from point_transactions where source_key = v_key;
    if found then return v_id; end if; -- the same form was sent twice
  end if;

  return points_post(p_employee, r, p_points, v_key, v_reason, v_details,
    p_task, p_attendance, p_review, task_me(), true);
end $$;

create or replace function public.points_decide(p_id bigint, p_approve boolean, p_note text default null)
returns void language plpgsql security definer set search_path = public as $$
begin
  if not task_is_admin() then perform points_fail('Only an admin can approve points.', 'forbidden'); end if;
  perform points_engine_on();
  update point_transactions
  set status = case when p_approve then 'posted' else 'rejected' end,
      decided_by = task_me(), decided_at = now(), decision_note = nullif(btrim(coalesce(p_note, '')), '')
  where id = p_id and status = 'pending';
  if not found then perform points_fail('This entry was already decided.', 'stale'); end if;
end $$;

create or replace function public.points_reverse(p_id bigint, p_reason text)
returns bigint language plpgsql security definer set search_path = public as $$
declare
  x point_transactions;
  v_id bigint;
  v_reason text := btrim(coalesce(p_reason, ''));
begin
  if not task_is_admin() then perform points_fail('Only an admin can reverse points.', 'forbidden'); end if;
  if length(v_reason) < 5 then perform points_fail('Write why this entry is being reversed (at least 5 characters).'); end if;
  perform points_engine_on();
  select * into x from point_transactions where id = p_id for update;
  if not found then perform points_fail('Entry not found.'); end if;
  if x.status <> 'posted' then perform points_fail('Only posted entries can be reversed.'); end if;
  if x.reverses_id is not null then perform points_fail('A reversal cannot be reversed. Add a new entry instead.'); end if;
  if exists (select 1 from point_transactions where reverses_id = p_id) then
    perform points_fail('This entry was already reversed.', 'duplicate');
  end if;
  insert into point_transactions (employee_id, amount, category, reason, task_id, attendance_id, review_id,
    source_key, status, created_by, rule_id, reverses_id, details)
  values (x.employee_id, -x.amount, x.category, v_reason, x.task_id, x.attendance_id, x.review_id,
    'reverse:' || x.id, 'posted', task_me(), x.rule_id, x.id,
    jsonb_build_object('rule_name', 'Reversal', 'manual', true, 'original_reason', x.reason))
  returning id into v_id;
  return v_id;
end $$;

-- ---- 10. Rule settings ------------------------------------------------------------

create or replace function public.points_save_rule(
  p_id uuid,
  p_name text,
  p_description text,
  p_points int,
  p_kind text,
  p_category text,
  p_active boolean,
  p_requires_approval boolean,
  p_threshold numeric,
  p_options jsonb
) returns uuid
language plpgsql security definer set search_path = public as $$
declare
  v_old point_rules;
  v_id uuid;
  v_name text := btrim(coalesce(p_name, ''));
  v_opts jsonb := coalesce(p_options, '{}'::jsonb);
begin
  if not task_is_admin() then perform points_fail('Only an admin can change rules.', 'forbidden'); end if;
  if length(v_name) < 2 or length(v_name) > 80 then perform points_fail('Give the rule a name (2 to 80 characters).'); end if;
  if p_points is null or p_points < 1 or p_points > 1000 then perform points_fail('Points must be from 1 to 1000.'); end if;
  if p_kind not in ('award', 'deduction') then perform points_fail('Choose award or deduction.'); end if;
  if p_category not in ('task', 'deadline', 'quality', 'performance', 'attendance', 'initiative', 'policy', 'other') then
    perform points_fail('Choose a category.');
  end if;

  if p_id is not null then
    select * into v_old from point_rules where id = p_id for update;
    if not found then perform points_fail('Rule not found.'); end if;
  end if;

  -- Automatic rules keep their type and category; their numbers are checked.
  if v_old."trigger" is not null then
    p_kind := v_old.kind;
    p_category := v_old.category;
    if v_old."trigger" in ('quality_high', 'quality_exceptional', 'consistent_month')
       and (p_threshold is null or p_threshold < 1 or p_threshold > 5) then
      perform points_fail('The rating must be from 1 to 5.');
    end if;
    if v_old."trigger" in ('task_early', 'deadline_missed') and (p_threshold is null or p_threshold < 0 or p_threshold > 720) then
      perform points_fail('Hours must be from 0 to 720.');
    end if;
    if v_old."trigger" = 'late_month' and (p_threshold is null or p_threshold < 1 or p_threshold > 31) then
      perform points_fail('Late arrivals must be from 1 to 31.');
    end if;
    if v_old."trigger" = 'attendance_month' and (p_threshold is null or p_threshold < 0 or p_threshold > 31) then
      perform points_fail('Allowed late arrivals must be from 0 to 31.');
    end if;
    if v_old."trigger" = 'absence' then
      if jsonb_typeof(v_opts -> 'work_days') <> 'array' or jsonb_array_length(v_opts -> 'work_days') = 0 then
        perform points_fail('Choose at least one working day.');
      end if;
      perform (select array_agg(value::date) from jsonb_array_elements_text(coalesce(v_opts -> 'holidays', '[]')));
    end if;
  else
    p_threshold := null;
  end if;

  if p_id is null then
    insert into point_rules (name, description, points, kind, category, active, requires_approval,
      threshold, options, active_since, sort_order, updated_by, updated_at)
    values (v_name, coalesce(p_description, ''), p_points, p_kind, p_category, p_active,
      coalesce(p_requires_approval, false), null, v_opts,
      case when p_active then now() end, 200, task_me(), now())
    returning id into v_id;
  else
    update point_rules set
      name = v_name, description = coalesce(p_description, ''), points = p_points, kind = p_kind,
      category = p_category, active = p_active, requires_approval = coalesce(p_requires_approval, false),
      threshold = p_threshold, options = v_old.options || v_opts,
      active_since = case when p_active and not v_old.active then now() else v_old.active_since end,
      updated_by = task_me(), updated_at = now()
    where id = p_id
    returning id into v_id;
  end if;
  return v_id;
exception
  when invalid_datetime_format or datetime_field_overflow then
    perform points_fail('Holidays must be dates like 2026-12-25.');
end $$;

create or replace function public.points_set_rule_active(p_id uuid, p_active boolean)
returns void language plpgsql security definer set search_path = public as $$
begin
  if not task_is_admin() then perform points_fail('Only an admin can change rules.', 'forbidden'); end if;
  update point_rules set
    active = p_active,
    active_since = case when p_active and not active then now() else active_since end,
    updated_by = task_me(), updated_at = now()
  where id = p_id;
  if not found then perform points_fail('Rule not found.'); end if;
end $$;

create or replace function public.points_delete_rule(p_id uuid)
returns void language plpgsql security definer set search_path = public as $$
declare r point_rules;
begin
  if not task_is_admin() then perform points_fail('Only an admin can change rules.', 'forbidden'); end if;
  select * into r from point_rules where id = p_id;
  if not found then return; end if;
  if r."trigger" is not null then perform points_fail('Automatic rules cannot be deleted. Switch it off instead.'); end if;
  if exists (select 1 from point_transactions where rule_id = p_id) then
    perform points_fail('This rule has been used, so it stays in the history. Switch it off instead.');
  end if;
  delete from point_rules where id = p_id;
end $$;

-- ---- 11. Rules: built-in set ------------------------------------------------------

-- Older automatic rules that this engine does not run become switched-off
-- manual rules, so nothing runs twice.
update public.point_rules
set "trigger" = null, active = false, name = left(name || ' (old)', 80)
where "trigger" is not null and "trigger" not in (
  'task_completed', 'task_early', 'quality_high', 'quality_exceptional', 'consistent_month',
  'attendance_month', 'late_month', 'absence', 'deadline_missed');

insert into public.point_rules
  ("trigger", name, description, kind, category, points, threshold, options, active, requires_approval, active_since, sort_order)
values
  ('task_completed', 'Completing a task', 'When the admin approves a submitted task.', 'award', 'task', 10, null,
    '{"use_task_reward": true}', true, false, now(), 10),
  ('task_early', 'Finishing before the deadline', 'Approved task submitted well before its deadline.', 'award', 'task', 5, 24,
    '{}', true, false, now(), 20),
  ('quality_high', 'High-quality work', 'Approved work review with a high overall rating.', 'award', 'quality', 10, 4.0,
    '{}', true, false, now(), 30),
  ('quality_exceptional', 'Exceptional work', 'Approved work review with an outstanding rating. Replaces the high-quality bonus for that review.', 'award', 'performance', 25, 4.8,
    '{}', true, false, now(), 40),
  ('consistent_month', 'Consistent performance', 'Strong average rating across a whole month.', 'award', 'performance', 20, 4.0,
    '{"min_reviews": 3}', true, false, now(), 50),
  ('attendance_month', 'Good attendance', 'A full month with no unauthorized absences and few late arrivals.', 'award', 'attendance', 15, 0,
    '{"min_days": 20}', true, false, now(), 60),
  ('late_month', 'Repeated late arrivals', 'Late check-ins add up within a month.', 'deduction', 'attendance', 10, 3,
    '{}', true, false, now(), 70),
  ('absence', 'Unauthorized absence', 'A working day with no check-in and no approved leave.', 'deduction', 'attendance', 15, null,
    '{"work_days": [1, 2, 3, 4, 5, 6], "holidays": []}', true, true, now(), 80),
  ('deadline_missed', 'Missing a deadline', 'An assigned task not submitted by its deadline.', 'deduction', 'deadline', 5, 0,
    '{}', true, false, now(), 90)
on conflict ("trigger") do update set
  kind = excluded.kind,
  category = excluded.category,
  description = excluded.description,
  sort_order = excluded.sort_order,
  threshold = coalesce(point_rules.threshold, excluded.threshold),
  options = excluded.options || point_rules.options,
  active_since = coalesce(point_rules.active_since, now());

insert into public.point_rules (name, description, kind, category, points, active, requires_approval, active_since, sort_order)
select v.* from (values
  ('Taking initiative', 'Going beyond the assigned work: new ideas, helping others, fixing things unasked.', 'award', 'initiative', 10, true, false, now(), 110),
  ('Exceptional effort', 'A specific achievement the admin wants to recognise.', 'award', 'performance', 20, true, false, now(), 120),
  ('Policy violation', 'A documented breach of company policy. Always state the policy and the incident.', 'deduction', 'policy', 20, true, false, now(), 130),
  ('Other award', 'Anything else worth rewarding.', 'award', 'other', 5, true, false, now(), 140),
  ('Other deduction', 'Any other documented reason for a deduction.', 'deduction', 'other', 5, true, false, now(), 150)
) as v(name, description, kind, category, points, active, requires_approval, active_since, sort_order)
where not exists (select 1 from public.point_rules p where lower(p.name) = lower(v.name));

update public.point_rules set active_since = coalesce(active_since, now()) where active;

-- ---- 12. Read model -----------------------------------------------------------------

create or replace view public.point_ledger as
select
  p.id, p.employee_id, p.amount, p.category, p.reason, p.status, p.source_key,
  p.task_id, p.attendance_id, p.review_id, p.rule_id, p.reverses_id, p.details,
  p.created_by, p.created_at, p.decided_by, p.decided_at, p.decision_note,
  r.name as rule_name,
  r."trigger" as rule_trigger,
  t.title as task_title,
  a.work_date,
  rv.overall as review_overall,
  e.full_name as employee_name,
  c.full_name as created_by_name,
  d.full_name as decided_by_name,
  q.id as reversed_by_id
from public.point_transactions p
join public.employees e on e.id = p.employee_id
left join public.point_rules r on r.id = p.rule_id
left join public.tasks t on t.id = p.task_id
left join public.attendance_records a on a.id = p.attendance_id
left join public.task_reviews rv on rv.id = p.review_id
left join public.employees c on c.id = p.created_by
left join public.employees d on d.id = p.decided_by
left join public.point_transactions q on q.reverses_id = p.id
where task_is_admin() or p.employee_id = task_me();

-- ---- 13. Permissions ----------------------------------------------------------------

drop policy if exists rules_add on public.point_rules;
drop policy if exists rules_edit on public.point_rules;
revoke insert, update, delete on public.point_rules from anon, authenticated;
revoke insert, update, delete on public.point_transactions from anon, authenticated;
revoke all on public.leave_requests from anon;
grant select on public.leave_requests to authenticated;
revoke all on public.point_ledger from anon;
grant select on public.point_ledger to authenticated;

do $$
declare f text;
begin
  foreach f in array array[
    'points_on_leave(uuid,date)', 'points_tz()', 'points_rule(text)', 'points_eligible(uuid)',
    'points_fmt_time(timestamptz)', 'points_work_days()', 'points_holidays()',
    'points_absent_days(uuid,date,date)', 'points_engine_on()',
    'points_post(uuid,point_rules,int,text,text,jsonb,uuid,uuid,bigint,uuid,boolean)',
    'points_on_task_completed(uuid)', 'points_on_review(bigint)',
    'points_task_trigger()', 'points_review_trigger()', 'points_fail(text,text)'
  ] loop
    execute format('revoke all on function public.%s from public, anon, authenticated', f);
  end loop;
  foreach f in array array[
    'points_run_checks()', 'points_add(uuid,uuid,int,text,uuid,uuid,uuid,bigint,date)',
    'points_decide(bigint,boolean,text)', 'points_reverse(bigint,text)',
    'points_save_rule(uuid,text,text,int,text,text,boolean,boolean,numeric,jsonb)',
    'points_set_rule_active(uuid,boolean)', 'points_delete_rule(uuid)'
  ] loop
    execute format('revoke all on function public.%s from public, anon', f);
    execute format('grant execute on function public.%s to authenticated', f);
  end loop;
end $$;

-- ---- 14. Run the checks every hour when pg_cron is available ----------------------
-- (The Points pages also run them on open, so it works without pg_cron.)

do $$
begin
  if exists (select 1 from pg_extension where extname = 'pg_cron') then
    perform cron.unschedule(jobid) from cron.job where jobname = 'points-run-checks';
    perform cron.schedule('points-run-checks', '5 * * * *', 'select public.points_run_checks()');
  end if;
end $$;