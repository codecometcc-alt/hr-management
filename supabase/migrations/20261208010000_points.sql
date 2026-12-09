begin;
create table public.point_rules (
  id uuid primary key default gen_random_uuid(),
  name text not null check (trim(name) <> ''),
  points int not null check (points between 1 and 1000),
  kind text not null check (kind in ('award','deduction')),
  category text not null,
  active boolean not null default true,
  requires_approval boolean not null default false,
  trigger text unique check (trigger in ('early','missed','quality','late')),
  threshold numeric
);
create table public.point_transactions (
  id bigint generated always as identity primary key,
  employee_id uuid not null references employees(id),
  amount int not null check (amount <> 0),
  category text not null,
  reason text not null check (trim(reason) <> ''),
  task_id uuid references tasks(id),
  attendance_id uuid references attendance_records(id),
  review_id bigint references task_reviews(id),
  source_key text not null unique,
  status text not null default 'posted' check (status in ('posted','pending','rejected')),
  created_by uuid references employees(id), -- null = automatic
  decided_by uuid references employees(id),
  created_at timestamptz not null default now()
);
alter table point_rules enable row level security;
alter table point_transactions enable row level security;
revoke all on point_rules, point_transactions from anon, authenticated;
grant select, insert, update on point_rules to authenticated;
grant select on point_transactions to authenticated;
create policy rules_read on point_rules for select to authenticated using (true);
create policy rules_add on point_rules for insert to authenticated with check (task_is_admin());
create policy rules_edit on point_rules for update to authenticated using (task_is_admin());
create policy tx_read on point_transactions for select to authenticated
  using (task_is_admin() or employee_id = task_me());

insert into point_rules (name, points, kind, category, requires_approval, trigger, threshold) values
 ('Completed before deadline',5,'award','deadline',false,'early',null),
 ('Missed deadline',5,'deduction','deadline',true,'missed',null),
 ('High-quality work',10,'award','quality',false,'quality',4.5),
 ('Repeated late arrivals',5,'deduction','attendance',true,'late',3),
 ('Exceptional performance',20,'award','performance',false,null,null),
 ('Consistent performance',15,'award','performance',false,null,null),
 ('Good attendance',10,'award','attendance',false,null,null),
 ('Taking initiative',10,'award','initiative',false,null,null),
 ('Unauthorized absence',10,'deduction','attendance',false,null,null),
 ('Policy violation',15,'deduction','policy',false,null,null);

create function points_auto(p_trigger text, p_emp uuid, p_key text, p_value numeric,
  p_task uuid, p_att uuid, p_review bigint, p_actor uuid) returns void
language sql security definer set search_path = public as $$
  insert into point_transactions (employee_id, amount, category, reason, task_id, attendance_id,
    review_id, source_key, status, created_by)
  select p_emp, case kind when 'award' then points else -points end, category, name, p_task, p_att,
    p_review, p_key, case when requires_approval then 'pending' else 'posted' end, p_actor
  from point_rules where trigger = p_trigger and active
    and (threshold is null or p_value >= threshold)
  on conflict (source_key) do nothing
$$;

create function points_on_task() returns trigger language plpgsql security definer set search_path = public as $$
declare sent timestamptz;
begin
  if new.status <> 'completed' or old.status = 'completed' then return new; end if;
  if coalesce(new.awarded_points,0) > 0 then
    insert into point_transactions (employee_id, amount, category, reason, task_id, source_key, created_by)
    values (new.assignee_id, new.awarded_points, 'task', 'Completed: ' || new.title, new.id, 'task:'||new.id, task_me())
    on conflict (source_key) do nothing;
  end if;
  select max(created_at) into sent from task_events where task_id = new.id and kind = 'submitted';
  if new.created_by <> new.assignee_id and sent is not null then
    perform points_auto(case when sent <= new.due_at then 'early' else 'missed' end, new.assignee_id,
      'deadline:'||new.id, null, new.id, null, null, task_me());
  end if;
  return new;
end $$;
create trigger points_task after update on tasks for each row execute function points_on_task();

create function points_on_review() returns trigger language plpgsql security definer set search_path = public as $$
begin
  if new.decision = 'approved' then
    perform points_auto('quality', new.assignee_id, 'quality:'||new.id, new.overall,
      new.task_id, null, new.id, new.reviewer_id);
  end if;
  return new;
end $$;
create trigger points_review after insert on task_reviews for each row execute function points_on_review();

create function points_on_attendance() returns trigger language plpgsql security definer set search_path = public as $$
begin
  if new.is_late then
    perform points_auto('late', new.employee_id, 'late:'||new.employee_id||':'||to_char(new.work_date,'YYYY-MM'),
      (select count(*) from attendance_records where employee_id = new.employee_id and is_late
        and date_trunc('month', work_date) = date_trunc('month', new.work_date)),
      null, new.id, null, null);
  end if;
  return new;
end $$;
create trigger points_attendance after insert or update of is_late on attendance_records
  for each row execute function points_on_attendance();

create function points_add(p_employee uuid, p_rule uuid, p_points int, p_reason text, p_request uuid,
  p_task uuid default null, p_attendance uuid default null, p_review bigint default null)
returns void language plpgsql security definer set search_path = public as $$
declare r point_rules;
begin
  select * into r from point_rules where id = p_rule and active;
  perform task_require(coalesce(task_is_admin(), false), 'Only an admin can change points.');
  perform task_require(r.id is not null, 'Choose an active rule.');
  perform task_require(coalesce(p_points between 1 and 1000, false), 'Points must be 1 to 1000.');
  perform task_require(coalesce(trim(p_reason),'') <> '', 'Enter a reason.');
  perform task_require(p_task is null or exists(select 1 from tasks where id = p_task and assignee_id = p_employee), 'Wrong task.');
  perform task_require(p_attendance is null or exists(select 1 from attendance_records where id = p_attendance and employee_id = p_employee), 'Wrong attendance record.');
  if r.category = 'quality' then
    select task_id into p_task from task_reviews where id = p_review and assignee_id = p_employee and decision = 'approved';
    perform task_require(p_task is not null, 'Choose an approved work review.');
    perform task_require(not exists(select 1 from point_transactions where source_key = 'quality:'||p_review), 'This review already has a quality bonus.');
  end if;
  insert into point_transactions (employee_id, amount, category, reason, task_id, attendance_id, review_id, source_key, created_by)
  values (p_employee, case r.kind when 'award' then p_points else -p_points end, r.category, trim(p_reason),
    p_task, p_attendance, p_review,
    case when r.category = 'quality' then 'quality:'||p_review else 'manual:'||p_request end, task_me())
  on conflict (source_key) do nothing;
end $$;

create function points_decide(p_id bigint, p_approve boolean) returns void
language plpgsql security definer set search_path = public as $$
begin
  perform task_require(coalesce(task_is_admin(), false), 'Only an admin can approve points.');
  update point_transactions set status = case when p_approve then 'posted' else 'rejected' end, decided_by = task_me()
  where id = p_id and status = 'pending';
end $$;

revoke execute on function points_auto from public, anon, authenticated;
revoke execute on function points_add, points_decide from public, anon;
grant execute on function points_add, points_decide to authenticated;

-- earlier approved task points
insert into point_transactions (employee_id, amount, category, reason, task_id, source_key, created_at)
select assignee_id, awarded_points, 'task', 'Completed: '||title, id, 'task:'||id,
  coalesce((select max(created_at) from task_events e where e.task_id = t.id and kind='approved'), created_at)
from tasks t where status = 'completed' and awarded_points > 0;
commit;
notify pgrst, 'reload schema';