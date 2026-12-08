-- Minimal stand-ins for Supabase and the earlier modules. SCRATCH DATABASE ONLY.
create role anon; create role authenticated;
create schema auth;
create function auth.uid() returns uuid language sql stable as
  $$ select nullif(current_setting('test.uid', true), '')::uuid $$;
create schema storage;
create table storage.buckets (id text primary key, name text, public boolean, file_size_limit bigint);
create table storage.objects (bucket_id text, name text);
alter table storage.objects enable row level security;
grant usage on schema auth, storage, public to authenticated;
grant select, insert, update, delete on storage.objects to authenticated;

create type public.app_role as enum ('admin','employee');
create type public.employee_status as enum ('active','inactive');
create table public.employees (
  id uuid primary key, auth_user_id uuid unique, role public.app_role, full_name text,
  status public.employee_status default 'active');
create function public.current_employee_id() returns uuid language sql stable security definer as
  $$ select id from public.employees where auth_user_id = auth.uid() and status = 'active' $$;
create function public.is_admin() returns boolean language sql stable security definer as
  $$ select exists (select 1 from public.employees where auth_user_id = auth.uid() and role = 'admin' and status = 'active') $$;
create table public.attendance_settings (id boolean primary key default true, timezone text);
insert into public.attendance_settings values (true, 'Asia/Kolkata');

-- The task tables as they exist before the migration (columns from the schema export).
create table public.tasks (
  id uuid primary key default gen_random_uuid(), assignee_id uuid not null, created_by uuid not null,
  title text not null, description text not null, deliverables text not null, priority text not null,
  due_at timestamptz not null, reward_points int not null, awarded_points int, progress int not null,
  status text not null, created_at timestamptz not null default now());
create table public.task_events (
  id bigint generated always as identity primary key, task_id uuid not null, actor_id uuid not null,
  kind text not null, note text, file_path text, meta jsonb, created_at timestamptz not null default now());
create function public.task_me() returns uuid language sql as $$ select public.current_employee_id() $$;
create function public.task_is_admin() returns boolean language sql as $$ select public.is_admin() $$;
alter table public.tasks enable row level security;
create policy tasks_read on public.tasks for select using (public.task_is_admin() or assignee_id = public.task_me());

insert into public.employees (id, auth_user_id, role, full_name) values
  ('00000000-0000-0000-0000-00000000000a', '10000000-0000-0000-0000-00000000000a', 'admin', 'Admin'),
  ('00000000-0000-0000-0000-00000000000b', '10000000-0000-0000-0000-00000000000b', 'employee', 'Bea'),
  ('00000000-0000-0000-0000-00000000000c', '10000000-0000-0000-0000-00000000000c', 'employee', 'Cal');