-- Authentication + the central employee record.
--
-- public.employees is THE employee model. Every future module (attendance,
-- tasks, reviews, points, leaves, performance) must reference
-- public.employees(id) with a foreign key and must NOT create its own
-- employee/person table. In policies use:
--   public.is_admin()             -> caller is an active admin
--   public.current_employee_id()  -> caller's employees.id (null if inactive)
--
-- The browser (anon key) can only READ this table through RLS. All writes go
-- through the `admin-employees` Edge Function, which runs with the service
-- role after verifying that the caller is an active admin.

create type public.app_role as enum ('admin', 'employee');
create type public.employee_status as enum ('active', 'inactive');

create sequence public.employee_code_seq start 1;

create table public.employees (
  id            uuid primary key default gen_random_uuid(),
  auth_user_id  uuid not null unique references auth.users (id) on delete restrict,
  employee_code text not null unique
                default ('EMP-' || lpad(nextval('public.employee_code_seq')::text, 4, '0')),
  role          public.app_role not null default 'employee',
  full_name     text not null check (char_length(btrim(full_name)) between 2 and 120),
  email         text not null check (char_length(email) <= 254),
  phone         text check (phone is null or char_length(phone) <= 20),
  avatar_path   text,
  department    text check (department is null or char_length(department) <= 80),
  designation   text check (designation is null or char_length(designation) <= 80),
  joining_date  date not null default current_date,
  status        public.employee_status not null default 'active',
  created_at    timestamptz not null default now(),
  updated_at    timestamptz not null default now()
);

create unique index employees_email_lower_key on public.employees (lower(email));
create index employees_status_idx on public.employees (status);

create function public.set_updated_at() returns trigger
language plpgsql set search_path = '' as $$
begin
  new.updated_at = now();
  return new;
end;
$$;

create trigger employees_set_updated_at
  before update on public.employees
  for each row execute function public.set_updated_at();

-- Helpers used by RLS. SECURITY DEFINER so they can read employees without
-- recursing into the employees policies themselves.
create function public.is_admin() returns boolean
language sql stable security definer set search_path = '' as $$
  select exists (
    select 1 from public.employees e
    where e.auth_user_id = auth.uid()
      and e.role = 'admin'
      and e.status = 'active'
  );
$$;

create function public.current_employee_id() returns uuid
language sql stable security definer set search_path = '' as $$
  select e.id from public.employees e
  where e.auth_user_id = auth.uid()
    and e.status = 'active';
$$;

revoke all on function public.is_admin() from public, anon;
revoke all on function public.current_employee_id() from public, anon;
grant execute on function public.is_admin() to authenticated, service_role;
grant execute on function public.current_employee_id() to authenticated, service_role;

-- Not FORCE: the SECURITY DEFINER helpers above run as the table owner and
-- must bypass RLS, otherwise they would recurse into the policy that calls them.
alter table public.employees enable row level security;

-- Admin: every row. Employee: only their own row, and only while active.
create policy employees_select on public.employees
  for select to authenticated
  using (
    public.is_admin()
    or (auth_user_id = auth.uid() and status = 'active')
  );

-- No insert/update/delete policies on purpose: the browser cannot write.
revoke all on public.employees from anon, authenticated;
grant select on public.employees to authenticated;
grant all on public.employees to service_role;
grant usage, select on sequence public.employee_code_seq to service_role;

-- Profile pictures: private bucket, <employee id>/<file>. Admin manages all
-- files; an employee can read only files in their own folder.
insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
values (
  'avatars', 'avatars', false, 2097152,
  array['image/jpeg', 'image/png', 'image/webp']
)
on conflict (id) do update
  set public = false,
      file_size_limit = excluded.file_size_limit,
      allowed_mime_types = excluded.allowed_mime_types;

create policy avatars_select on storage.objects
  for select to authenticated
  using (
    bucket_id = 'avatars'
    and (
      public.is_admin()
      or (storage.foldername(name))[1] = public.current_employee_id()::text
    )
  );

create policy avatars_insert on storage.objects
  for insert to authenticated
  with check (bucket_id = 'avatars' and public.is_admin());

create policy avatars_update on storage.objects
  for update to authenticated
  using (bucket_id = 'avatars' and public.is_admin())
  with check (bucket_id = 'avatars' and public.is_admin());

create policy avatars_delete on storage.objects
  for delete to authenticated
  using (bucket_id = 'avatars' and public.is_admin());