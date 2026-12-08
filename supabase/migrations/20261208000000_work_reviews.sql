create table public.task_reviews (
  id bigint generated always as identity primary key,
  task_id uuid not null references public.tasks(id) on delete restrict,
  submission_id bigint not null unique references public.task_events(id) on delete restrict,
  assignee_id uuid not null references public.employees(id),
  reviewer_id uuid not null references public.employees(id),
  decision text not null check (decision in ('approved','revision')),
  accuracy smallint check (accuracy between 1 and 5),
  completeness smallint check (completeness between 1 and 5),
  quality smallint check (quality between 1 and 5),
  creativity smallint check (creativity between 1 and 5),
  timeliness smallint check (timeliness between 1 and 5),
  overall numeric(3,2) generated always as (round(
    (coalesce(accuracy,0)+coalesce(completeness,0)+coalesce(quality,0)+coalesce(creativity,0)+coalesce(timeliness,0))::numeric
    / nullif(num_nonnulls(accuracy,completeness,quality,creativity,timeliness),0), 2)) stored,
  note text not null default '',
  positive text not null default '' check (length(positive) <= 5000),
  mistakes text not null default '' check (length(mistakes) <= 5000),
  improvements text not null default '' check (length(improvements) <= 5000),
  suggestions text not null default '' check (length(suggestions) <= 5000),
  created_at timestamptz not null default now(),
  check (decision <> 'approved' or num_nonnulls(accuracy,completeness,quality,creativity,timeliness) > 0)
);
create index on public.task_reviews (assignee_id, created_at desc);
create index on public.task_reviews (task_id);

alter table public.task_reviews enable row level security;
revoke all on public.task_reviews from anon, authenticated;
grant select on public.task_reviews to authenticated;
create policy task_reviews_read on public.task_reviews for select to authenticated
  using (task_is_admin() or assignee_id = task_me());

create function public.task_review_with_quality(
  p_task uuid, p_submission bigint, p_approve boolean, p_note text, p_points int,
  p_ratings jsonb, p_feedback jsonb
) returns void language plpgsql security definer set search_path = public as $$
begin
  if not coalesce(task_is_admin(), false) then
    raise exception 'Only an admin can review work.' using errcode = 'P0001', hint = 'not_admin';
  end if;
  if p_approve and not exists (select 1 from jsonb_each_text(p_ratings) where value is not null) then
    raise exception 'Rate at least one criterion.' using errcode = 'P0001', hint = 'rating_required';
  end if;
  -- existing rules: status, stale submission, points, history
  perform task_review(p_task => p_task, p_submission => p_submission,
    p_approve => p_approve, p_note => p_note, p_points => p_points);

  insert into task_reviews (task_id, submission_id, assignee_id, reviewer_id, decision,
    accuracy, completeness, quality, creativity, timeliness,
    note, positive, mistakes, improvements, suggestions)
  select t.id, e.id, t.assignee_id, task_me(), case when p_approve then 'approved' else 'revision' end,
    (p_ratings->>'accuracy')::smallint, (p_ratings->>'completeness')::smallint,
    (p_ratings->>'quality')::smallint, (p_ratings->>'creativity')::smallint,
    (p_ratings->>'timeliness')::smallint,
    coalesce(trim(p_note),''), coalesce(trim(p_feedback->>'positive'),''),
    coalesce(trim(p_feedback->>'mistakes'),''), coalesce(trim(p_feedback->>'improvements'),''),
    coalesce(trim(p_feedback->>'suggestions'),'')
  from tasks t join task_events e on e.task_id = t.id and e.kind = 'submitted'
  where t.id = p_task and e.id = p_submission;
  if not found then raise exception 'Submission not found.' using errcode = 'P0001', hint = 'no_submission'; end if;
end $$;
revoke execute on function public.task_review_with_quality from public, anon;
grant execute on function public.task_review_with_quality to authenticated;

-- every review must now go through the function above
do $$ declare f regprocedure; begin
  for f in select oid::regprocedure from pg_proc where proname = 'task_review' and pronamespace = 'public'::regnamespace
  loop execute format('revoke execute on function %s from public, anon, authenticated', f); end loop;
end $$;