-- ═══════════════════════════════════════════════════════════════════════════
-- Scopgard — Phase 1 Cloud Core + HR schema
-- Run in the Supabase SQL editor, or via `supabase db push` (see supabase/migrations).
-- Idempotent: safe to re-run.
-- ═══════════════════════════════════════════════════════════════════════════

create extension if not exists "uuid-ossp";

-- ─── ROLE ENUM ────────────────────────────────────────────────────────────────
do $$ begin
  create type app_role as enum (
    'admin', 'senior_estimator', 'estimator', 'accountant', 'procurement',
    'hse', 'viewer', 'field_tracker',
    'field_operator', 'field_supervisor', 'quality_inspector', 'risk_manager',
    'inventory_manager'
  );
exception when duplicate_object then null; end $$;

-- ─── PROFILES (1:1 with auth.users) ──────────────────────────────────────────
create table if not exists profiles (
  id uuid primary key references auth.users(id) on delete cascade,
  email text unique,
  full_name text,
  role app_role not null default 'viewer',
  job_title text,
  department text,
  phone text,
  is_active boolean not null default true,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

-- Auto-create a profile row whenever a new auth user signs up.
create or replace function handle_new_user()
returns trigger as $$
begin
  insert into public.profiles (id, email, full_name, role)
  values (
    new.id,
    new.email,
    coalesce(new.raw_user_meta_data->>'name', new.email),
    'viewer'
  )
  on conflict (id) do nothing;
  return new;
end;
$$ language plpgsql security definer;

drop trigger if exists on_auth_user_created on auth.users;
create trigger on_auth_user_created
  after insert on auth.users
  for each row execute procedure handle_new_user();

-- ─── PROJECTS ─────────────────────────────────────────────────────────────────
create table if not exists projects (
  id uuid primary key default uuid_generate_v4(),
  name text not null,
  client_name text,
  project_number text,
  location text,
  status text not null default 'draft'
    check (status in ('draft','review','approved','submitted','won','lost')),
  owner_id uuid references profiles(id),
  data jsonb not null default '{}'::jsonb,  -- full ProjectData blob (Zustand shape)
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create table if not exists project_members (
  project_id uuid references projects(id) on delete cascade,
  user_id uuid references profiles(id) on delete cascade,
  role_override app_role,               -- optional per-project role override
  added_at timestamptz not null default now(),
  primary key (project_id, user_id)
);

create table if not exists project_snapshots (
  id uuid primary key default uuid_generate_v4(),
  project_id uuid references projects(id) on delete cascade,
  label text,
  data jsonb not null,
  created_by uuid references profiles(id),
  created_at timestamptz not null default now()
);

-- ─── USAGE LOGGING ────────────────────────────────────────────────────────────
create table if not exists usage_events (
  id uuid default uuid_generate_v4() primary key,
  user_id uuid references auth.users not null,
  user_name text,
  user_email text,
  user_role text,
  project_id uuid references projects(id),
  event_type text not null,
  event_metadata jsonb,
  created_at timestamptz default now()
);

create index if not exists idx_usage_events_user on usage_events(user_id);
create index if not exists idx_usage_events_project on usage_events(project_id);
create index if not exists idx_usage_events_type on usage_events(event_type);
create index if not exists idx_usage_events_created on usage_events(created_at desc);

-- ─── HR MODULE ────────────────────────────────────────────────────────────────
create table if not exists employees (
  id uuid primary key default uuid_generate_v4(),
  user_id uuid references profiles(id),           -- null if no app login yet
  name text not null,
  email text not null,
  phone text,
  job_title text,
  department text,
  role_id app_role not null,
  supervisor_id uuid references employees(id),
  employment_type text not null default 'full_time'
    check (employment_type in ('full_time','contract','temporary')),
  status text not null default 'active'
    check (status in ('active','on_leave','suspended','terminated')),
  hire_date date not null default current_date,
  site_location text,
  avatar text,
  created_at timestamptz not null default now()
);

create table if not exists teams (
  id uuid primary key default uuid_generate_v4(),
  name text not null,
  discipline_area text not null default 'mixed'
    check (discipline_area in ('painting','insulation','scaffolding','qa','hse','mixed')),
  supervisor_id uuid references employees(id),
  member_ids uuid[] not null default '{}',
  project_meta uuid references projects(id),
  created_at timestamptz not null default now()
);

create table if not exists leave_requests (
  id uuid primary key default uuid_generate_v4(),
  employee_id uuid references employees(id) not null,
  leave_type text not null check (leave_type in ('annual','sick','compassionate','unpaid','other')),
  start_date date not null,
  end_date date not null,
  days_requested numeric not null,
  reason text,
  status text not null default 'pending' check (status in ('pending','approved','rejected','cancelled')),
  requested_at timestamptz not null default now(),
  decided_by uuid references employees(id),
  decided_at timestamptz,
  decision_notes text
);

create table if not exists certifications (
  id uuid primary key default uuid_generate_v4(),
  employee_id uuid references employees(id) not null,
  name text not null,
  issuing_body text,
  certificate_number text,
  issue_date date,
  expiry_date date,
  file_url text,
  status text not null default 'valid' check (status in ('valid','expiring_soon','expired'))
);

create table if not exists sign_offs (
  id uuid primary key default uuid_generate_v4(),
  type text not null check (type in ('daily_progress','quality_inspection','safety_checklist','material_receipt','timesheet')),
  reference_id text,
  title text not null,
  description text,
  signed_by_employee_id uuid references employees(id) not null,
  signed_by_name text,
  signed_by_role app_role,
  signature_hash text not null,
  countersigned_by_employee_id uuid references employees(id),
  countersigned_at timestamptz,
  status text not null default 'submitted' check (status in ('submitted','countersigned','flagged')),
  created_at timestamptz not null default now()
);

-- Keep certification status current (run nightly via pg_cron or edge function
-- in production; here as a callable helper for manual/dashboard refresh).
create or replace function refresh_certification_statuses()
returns void as $$
begin
  update certifications set status = case
    when expiry_date is null then 'valid'
    when expiry_date < current_date then 'expired'
    when expiry_date < current_date + interval '60 days' then 'expiring_soon'
    else 'valid'
  end;
end;
$$ language plpgsql;

-- ═══════════════════════════════════════════════════════════════════════════
-- ROW LEVEL SECURITY
-- ═══════════════════════════════════════════════════════════════════════════

alter table profiles enable row level security;
alter table projects enable row level security;
alter table project_members enable row level security;
alter table project_snapshots enable row level security;
alter table usage_events enable row level security;
alter table employees enable row level security;
alter table teams enable row level security;
alter table leave_requests enable row level security;
alter table certifications enable row level security;
alter table sign_offs enable row level security;

-- Helper: current user's role, read once per statement.
create or replace function current_role_id() returns app_role as $$
  select role from profiles where id = auth.uid();
$$ language sql stable;

create or replace function is_admin() returns boolean as $$
  select current_role_id() = 'admin';
$$ language sql stable;

-- ─── profiles ─────────────────────────────────────────────────────────────────
drop policy if exists "profiles_select_own_or_admin" on profiles;
create policy "profiles_select_own_or_admin" on profiles
  for select using (auth.uid() = id or is_admin());

drop policy if exists "profiles_update_own_or_admin" on profiles;
create policy "profiles_update_own_or_admin" on profiles
  for update using (auth.uid() = id or is_admin());

-- ─── projects ─────────────────────────────────────────────────────────────────
drop policy if exists "projects_select_member_or_admin" on projects;
create policy "projects_select_member_or_admin" on projects
  for select using (
    is_admin()
    or owner_id = auth.uid()
    or exists (select 1 from project_members pm where pm.project_id = projects.id and pm.user_id = auth.uid())
  );

drop policy if exists "projects_insert_own" on projects;
create policy "projects_insert_own" on projects
  for insert with check (owner_id = auth.uid() or is_admin());

drop policy if exists "projects_update_member_or_admin" on projects;
create policy "projects_update_member_or_admin" on projects
  for update using (
    is_admin()
    or owner_id = auth.uid()
    or exists (select 1 from project_members pm where pm.project_id = projects.id and pm.user_id = auth.uid())
  );

drop policy if exists "projects_delete_owner_or_admin" on projects;
create policy "projects_delete_owner_or_admin" on projects
  for delete using (owner_id = auth.uid() or is_admin());

-- ─── project_members ──────────────────────────────────────────────────────────
drop policy if exists "project_members_select" on project_members;
create policy "project_members_select" on project_members
  for select using (user_id = auth.uid() or is_admin());

drop policy if exists "project_members_manage_admin" on project_members;
create policy "project_members_manage_admin" on project_members
  for all using (is_admin()) with check (is_admin());

-- ─── project_snapshots ────────────────────────────────────────────────────────
drop policy if exists "snapshots_select_member" on project_snapshots;
create policy "snapshots_select_member" on project_snapshots
  for select using (
    is_admin()
    or exists (select 1 from projects p where p.id = project_snapshots.project_id and p.owner_id = auth.uid())
    or exists (select 1 from project_members pm where pm.project_id = project_snapshots.project_id and pm.user_id = auth.uid())
  );

drop policy if exists "snapshots_insert_member" on project_snapshots;
create policy "snapshots_insert_member" on project_snapshots
  for insert with check (
    is_admin()
    or exists (select 1 from projects p where p.id = project_snapshots.project_id and p.owner_id = auth.uid())
    or exists (select 1 from project_members pm where pm.project_id = project_snapshots.project_id and pm.user_id = auth.uid())
  );

-- ─── usage_events ─────────────────────────────────────────────────────────────
-- Anyone signed in can log their own events; only admins can read the log.
drop policy if exists "usage_events_insert_self" on usage_events;
create policy "usage_events_insert_self" on usage_events
  for insert with check (auth.uid() = user_id);

drop policy if exists "usage_events_select_admin" on usage_events;
create policy "usage_events_select_admin" on usage_events
  for select using (is_admin() or auth.uid() = user_id);

-- ─── employees (HR directory) ────────────────────────────────────────────────
drop policy if exists "employees_select_hr_or_self" on employees;
create policy "employees_select_hr_or_self" on employees
  for select using (
    current_role_id() in ('admin','field_supervisor','quality_inspector','risk_manager')
    or user_id = auth.uid()
  );

drop policy if exists "employees_manage_admin" on employees;
create policy "employees_manage_admin" on employees
  for all using (current_role_id() in ('admin','field_supervisor'))
  with check (current_role_id() in ('admin','field_supervisor'));

-- ─── teams ────────────────────────────────────────────────────────────────────
drop policy if exists "teams_select_all_authenticated" on teams;
create policy "teams_select_all_authenticated" on teams
  for select using (auth.role() = 'authenticated');

drop policy if exists "teams_manage_admin_or_supervisor" on teams;
create policy "teams_manage_admin_or_supervisor" on teams
  for all using (current_role_id() in ('admin','field_supervisor'))
  with check (current_role_id() in ('admin','field_supervisor'));

-- ─── leave_requests ───────────────────────────────────────────────────────────
drop policy if exists "leave_select_own_or_manager" on leave_requests;
create policy "leave_select_own_or_manager" on leave_requests
  for select using (
    is_admin()
    or current_role_id() = 'field_supervisor'
    or exists (select 1 from employees e where e.id = leave_requests.employee_id and e.user_id = auth.uid())
  );

drop policy if exists "leave_insert_own" on leave_requests;
create policy "leave_insert_own" on leave_requests
  for insert with check (
    exists (select 1 from employees e where e.id = leave_requests.employee_id and e.user_id = auth.uid())
    or is_admin()
  );

drop policy if exists "leave_update_manager" on leave_requests;
create policy "leave_update_manager" on leave_requests
  for update using (is_admin() or current_role_id() = 'field_supervisor');

-- ─── certifications ───────────────────────────────────────────────────────────
drop policy if exists "certs_select_hr_or_self" on certifications;
create policy "certs_select_hr_or_self" on certifications
  for select using (
    current_role_id() in ('admin','quality_inspector','risk_manager','field_supervisor')
    or exists (select 1 from employees e where e.id = certifications.employee_id and e.user_id = auth.uid())
  );

drop policy if exists "certs_manage_qa_or_risk" on certifications;
create policy "certs_manage_qa_or_risk" on certifications
  for all using (current_role_id() in ('admin','quality_inspector','risk_manager'))
  with check (current_role_id() in ('admin','quality_inspector','risk_manager'));

-- ─── sign_offs ────────────────────────────────────────────────────────────────
drop policy if exists "signoffs_select_authenticated" on sign_offs;
create policy "signoffs_select_authenticated" on sign_offs
  for select using (auth.role() = 'authenticated');

drop policy if exists "signoffs_insert_self" on sign_offs;
create policy "signoffs_insert_self" on sign_offs
  for insert with check (
    exists (select 1 from employees e where e.id = sign_offs.signed_by_employee_id and e.user_id = auth.uid())
    or is_admin()
  );

drop policy if exists "signoffs_countersign_reviewer" on sign_offs;
create policy "signoffs_countersign_reviewer" on sign_offs
  for update using (
    current_role_id() in ('admin','field_supervisor','quality_inspector','risk_manager')
  );

-- ═══════════════════════════════════════════════════════════════════════════
-- Done. Next: enable Email, Google, and Magic Link providers under
-- Authentication → Providers in the Supabase dashboard (see README_CLOUD.md).
-- ═══════════════════════════════════════════════════════════════════════════
