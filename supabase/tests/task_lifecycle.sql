-- Run after task_stubs.sql and the migration. Stops at the first failed check.
\set ON_ERROR_STOP on
\set QUIET on

create function public.t_as(who text) returns void language sql as
  $$ select set_config('test.uid', '10000000-0000-0000-0000-00000000000' || who, false) $$;
create function public.t_ok(cond boolean, label text) returns void language plpgsql as $$
begin
  if cond is not true then raise exception 'FAIL: %', label; end if;
  raise notice 'ok - %', label;
end $$;
-- Asserts the statement is rejected with this hint (or SQLSTATE).
create function public.t_denied(stmt text, expected text, label text) returns void language plpgsql as $$
declare h text; s text;
begin
  begin
    execute stmt;
  exception when others then
    get stacked diagnostics h = pg_exception_hint, s = returned_sqlstate;
    if expected in (h, s) then raise notice 'ok - %', label; return; end if;
    raise exception 'FAIL: % (got % %: %)', label, s, h, sqlerrm;
  end;
  raise exception 'FAIL: % (was allowed)', label;
end $$;
grant execute on function public.t_as(text), public.t_ok(boolean, text), public.t_denied(text, text, text) to authenticated;

create temp table ids (k text primary key, v uuid);
grant all on ids to authenticated;
set role authenticated;

-- 1. admin assigns
select t_as('a');
insert into ids values ('t', task_save(null, '00000000-0000-0000-0000-00000000000b', 'Landing page', 'Build it', 'A URL', 'high',
  (now() at time zone 'Asia/Kolkata') + interval '2 days', 50));
select t_ok(status = 'not_started' and awarded_points is null and not is_personal, 'admin creates an assigned task') from task_overview;
select t_denied($$select task_save(null, '00000000-0000-0000-0000-00000000000a', 'x', '', '', 'low', now()::timestamp + interval '2 days', 0)$$, 'assignee', 'cannot assign to an admin');
select t_denied($$select task_save(null, '00000000-0000-0000-0000-00000000000b', 'x', '', '', 'urgent', now()::timestamp + interval '2 days', 0)$$, 'priority', 'bad priority rejected');
select t_denied($$select task_save(null, '00000000-0000-0000-0000-00000000000b', 'x', '', '', 'low', now()::timestamp - interval '2 days', 0)$$, 'due', 'past deadline rejected');
insert into storage.objects select 'task-files', v || '/ref.pdf' from ids where k = 't';
select task_add_file(v, 'reference', v || '/ref.pdf', 'ref.pdf') from ids where k = 't';

-- another employee sees and does nothing
select t_as('c');
select t_ok((select count(*) from tasks) = 0 and (select count(*) from task_events) = 0, 'other employee sees nothing');
select t_ok((select count(*) from storage.objects) = 0, 'other employee cannot read the files');
select t_denied(format('select task_add_comment(%L, %L)', v, 'hi'), 'not_found', 'other employee cannot comment') from ids where k = 't';
select t_denied(format('insert into storage.objects values (%L, %L)', 'task-files', v || '/x'), '42501', 'other employee cannot upload') from ids where k = 't';

-- 2. employee works
select t_as('b');
select t_denied($$update tasks set status = 'completed', awarded_points = 50$$, '42501', 'no direct table writes');
select t_denied(format('select task_log(%L, %L)', v, 'approved'), '42501', 'internal helpers are not callable') from ids where k = 't';
select t_denied(format('select task_save(%L, null, %L, %L, %L, %L, now()::timestamp + interval ''9 days'', 999)', v, 'x', '', '', 'low'), 'forbidden', 'employee cannot edit an assigned task') from ids where k = 't';
select t_denied(format('select task_submit(%L, %L)', v, ''), 'empty', 'empty submission rejected') from ids where k = 't';
select task_set_progress(v, 40) from ids where k = 't';
select t_ok(status = 'in_progress' and progress = 40, 'progress starts the task') from tasks;
select task_add_comment(v, 'Halfway there') from ids where k = 't';
insert into storage.objects select 'task-files', v || '/wrong.zip' from ids where k = 't';
insert into storage.objects select 'task-files', v || '/v1.zip' from ids where k = 't';
select task_add_file(v, 'work', v || '/wrong.zip', 'wrong.zip') from ids where k = 't';
select task_add_file(v, 'work', v || '/v1.zip', 'v1.zip') from ids where k = 't';
select task_remove_file(id) from task_events where file_path like '%wrong.zip';
select t_denied(format('select task_add_file(%L, %L, %L, %L)', v, 'work', v || '/missing', 'm'), 'file', 'file must really be uploaded') from ids where k = 't';

-- 3. submit: no approval, no points
select task_submit(v, 'First version') from ids where k = 't';
select t_ok(status = 'under_review' and awarded_points is null, 'submission does not approve or award points') from tasks;
select t_ok(jsonb_array_length(meta->'files') = 1 and meta->'files'->0->>'name' = 'v1.zip', 'submission snapshots the right files') from task_events where kind = 'submitted';
select t_denied(format('select task_submit(%L, %L)', v, 'again'), 'status', 'cannot submit twice') from ids where k = 't';
select t_denied(format('select task_set_progress(%L, 10)', v), 'status', 'progress locked during review') from ids where k = 't';
select t_denied(format('select task_review(%L, 0, true, null, 50)', v), 'forbidden', 'employee cannot approve') from ids where k = 't';

-- 4. revision, then approval
select t_as('a');
select t_denied(format('select task_review(%L, -1, true, null, 50)', v), 'stale', 'stale review rejected') from ids where k = 't';
select t_denied(format('select task_review(%L, %s, false, %L, null)', task_id, id, ''), 'note', 'revision needs a reason') from task_events where kind = 'submitted';
select task_review(task_id, id, false, 'Fix the header', null) from task_events where kind = 'submitted';
select t_ok(status = 'needs_revision' and awarded_points is null, 'revision requested') from tasks;

select t_as('b');
select t_denied(format('select task_remove_file(%s)', id), 'forbidden', 'submitted files cannot be withdrawn') from task_events where file_path like '%v1.zip';
select task_submit(v, 'Header fixed') from ids where k = 't';
select t_as('a');
select t_denied(format('select task_review(%L, %s, true, null, 51)', task_id, max(id)), 'points', 'cannot exceed the reward') from task_events where kind = 'submitted' group by task_id;
select task_review(task_id, max(id), true, 'Good', 45) from task_events where kind = 'submitted' group by task_id;
select t_ok(status = 'completed' and awarded_points = 45, 'approval completes and awards points') from tasks;
select t_denied(format('select task_review(%L, 0, true, null, 45)', v), 'status', 'cannot approve twice') from ids where k = 't';
select t_denied(format('select task_save(%L, null, %L, %L, %L, %L, now()::timestamp + interval ''9 days'', 1)', v, 'x', '', '', 'low'), 'locked', 'completed task is locked') from ids where k = 't';
select t_ok((select count(*) from task_events where kind = 'submitted') = 2
  and (select count(*) from task_events where kind in ('approved','revision_requested')) = 2
  and (select count(*) from task_events where kind = 'comment') = 1, 'submissions, reviews and comments are preserved');

-- personal task follows the same review path
select t_as('b');
insert into ids values ('p', task_save(null, '00000000-0000-0000-0000-00000000000c', 'Learn SQL', '', '', 'low',
  (now() at time zone 'Asia/Kolkata') + interval '1 day', 500));
select t_ok(assignee_id = '00000000-0000-0000-0000-00000000000b' and reward_points = 0 and is_personal,
  'personal task is forced to self with no points') from task_overview where id = (select v from ids where k = 'p');
select task_submit(v, 'Done') from ids where k = 'p';
select t_ok(awarded_points is null, 'personal submission awards nothing') from tasks where id = (select v from ids where k = 'p');
select t_as('a');
select task_review(task_id, id, true, null, 10) from task_events where kind = 'submitted' and task_id = (select v from ids where k = 'p');
select t_ok(awarded_points = 10, 'admin awards points to a personal task') from tasks where id = (select v from ids where k = 'p');

-- edit, reassign, overdue
insert into ids values ('o', task_save(null, '00000000-0000-0000-0000-00000000000b', 'Report', '', '', 'critical',
  (now() at time zone 'Asia/Kolkata') + interval '1 day', 5));
select task_save(v, '00000000-0000-0000-0000-00000000000c', 'Weekly report', '', '', 'medium',
  (now() at time zone 'Asia/Kolkata') + interval '3 days', 8) from ids where k = 'o';
select t_ok(meta->'changes' ?& array['assignee','title','priority','deadline','reward points'], 'edits and reassignment are logged')
  from task_events where kind = 'edited';
reset role;
update tasks set due_at = now() - interval '1 hour' where id = (select v from ids where k = 'o');
set role authenticated;
select t_ok(display_status = 'overdue' and status = 'not_started', 'overdue is derived from the deadline') from task_overview where id = (select v from ids where k = 'o');
select t_ok(not is_overdue, 'completed tasks are never overdue') from task_overview where id = (select v from ids where k = 't');

reset role;
select t_denied('delete from task_events', 'P0001', 'history cannot be deleted, even by the owner');
select t_denied($$update task_events set note = 'x'$$, 'P0001', 'history cannot be rewritten');
update employees set status = 'inactive' where full_name = 'Cal';
set role authenticated;
select t_as('c');
select t_denied(format('select task_submit(%L, %L)', v, 'x'), 'not_active', 'deactivated employee cannot act') from ids where k = 'o';