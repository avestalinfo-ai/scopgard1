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

-- Auto-create a profile row whenever a new auth user signs up. Also closes
-- the Employee ↔ Auth-User Invite Flow loop (backlog #6): if HR already
-- added an employees row for this email (via direct entry or the
-- invite-employee Edge Function) that hasn't been linked to an account yet,
-- seed the new profile's role from that employee's role_id instead of
-- defaulting to 'viewer', and link the two records. See migration
-- 20260705040000_employee_invite_flow.sql for the full rationale.
create or replace function handle_new_user()
returns trigger as $$
declare
  -- `record` rather than `employees%rowtype`: the latter is resolved at
  -- CREATE FUNCTION time, but `employees` isn't created until later in this
  -- same file, so a fresh top-to-bottom run of schema.sql would fail here.
  linked_employee record;
begin
  select * into linked_employee
    from public.employees
    where email = new.email and user_id is null
    limit 1;

  insert into public.profiles (id, email, full_name, role)
  values (
    new.id,
    new.email,
    coalesce(new.raw_user_meta_data->>'name', new.email),
    coalesce(linked_employee.role_id, 'viewer')
  )
  on conflict (id) do nothing;

  if linked_employee.id is not null then
    update public.employees set user_id = new.id where id = linked_employee.id;
  end if;

  return new;
end;
$$ language plpgsql security definer set search_path = public;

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
  employee_id uuid references employees(id),  -- nullable: null row = requirement template, not an actual cert
  name text not null,
  category text not null default 'other'
    check (category in ('NACE','NDT','welding','rigging','ISO','HSE','other')),
  issuing_body text,
  certificate_number text,
  issue_date date,
  expiry_date date,
  file_url text,
  status text not null default 'valid' check (status in ('valid','expiring_soon','expired')),
  required_for_roles app_role[] not null default '{}',  -- only meaningful when employee_id is null
  constraint certifications_template_or_instance check (
    (employee_id is null) or (cardinality(required_for_roles) = 0)
  )
);

-- ─── PHASE 2.1: CERTIFICATION EXPIRY NOTIFICATIONS ────────────────────────────
create table if not exists notifications (
  id uuid primary key default uuid_generate_v4(),
  user_id uuid references auth.users(id) on delete cascade not null,
  title text not null,
  body text not null,
  severity text not null default 'info' check (severity in ('info','warning','critical')),
  read_at timestamptz,
  created_at timestamptz not null default now()
);

create index if not exists idx_notifications_user on notifications(user_id, read_at);

-- Dedupe log so the daily Edge Function never sends the same
-- cert-x-threshold combination twice (e.g. the "30 days" alert for the same
-- certification firing every day between day 30 and day 0).
create table if not exists certification_notification_log (
  certification_id uuid references certifications(id) on delete cascade,
  threshold_days int not null,
  sent_at timestamptz not null default now(),
  primary key (certification_id, threshold_days)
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
  end
  where employee_id is not null; -- never touch requirement-template rows
end;
$$ language plpgsql;

-- Scheduled daily so certifications.status never drifts indefinitely for
-- anyone querying it directly (BI tools, the certification_compliance view,
-- etc.) — the frontend itself no longer trusts this column and derives
-- status live from expiry_date (see deriveCertificationStatus() in
-- src/utils/complianceEngine.ts), but this keeps the stored column honest too.
create extension if not exists pg_cron;

do $$
begin
  if exists (select 1 from cron.job where jobname = 'refresh-certification-statuses-daily') then
    perform cron.unschedule('refresh-certification-statuses-daily');
  end if;
end $$;

select cron.schedule(
  'refresh-certification-statuses-daily',
  '15 5 * * *',  -- 05:15 UTC daily — just ahead of the 06:00 UTC expiry-check Edge Function.
  $$ select refresh_certification_statuses(); $$
);

-- profiles.role -> employees.role_id sync (see the tightened-RLS migration
-- 20260705020000_hr_rls_tightening_role_sync_cron.sql for the full rationale
-- on why profiles.role is treated as canonical and the sync is one-directional).
create or replace function sync_employee_role_from_profile()
returns trigger as $$
begin
  update employees
    set role_id = new.role
    where user_id = new.id
      and role_id is distinct from new.role;
  return new;
end;
$$ language plpgsql security definer set search_path = public;

drop trigger if exists on_profile_role_updated on profiles;
create trigger on_profile_role_updated
  after update of role on profiles
  for each row
  when (new.role is distinct from old.role)
  execute procedure sync_employee_role_from_profile();

-- One row per (employee, required certification) — used by the Compliance
-- Dashboard and the audit-ready PDF export.
create or replace view certification_compliance as
select
  e.id as employee_id,
  e.name as employee_name,
  e.role_id,
  e.department,
  e.site_location,
  req.id as requirement_id,
  req.name as required_cert_name,
  req.category,
  inst.id as held_certification_id,
  inst.expiry_date,
  inst.status as held_status,
  coalesce(inst.status = 'valid', false) as is_compliant
from employees e
join certifications req
  on req.employee_id is null
  and e.role_id = any(req.required_for_roles)
left join lateral (
  select c.* from certifications c
  where c.employee_id = e.id and c.name = req.name
  order by c.expiry_date desc nulls last
  limit 1
) inst on true;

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
alter table notifications enable row level security;
-- certification_notification_log intentionally has RLS enabled with NO
-- policies: only the Edge Function's service-role key (which bypasses RLS
-- entirely) can read/write it. No client, including admins, should touch it.
alter table certification_notification_log enable row level security;

-- Helper: current user's role, read once per statement.
create or replace function current_role_id() returns app_role as $$
  select role from profiles where id = auth.uid();
$$ language sql stable;

create or replace function is_admin() returns boolean as $$
  select current_role_id() = 'admin';
$$ language sql stable;

-- Safe, exact-match "find user by email" — used by the "invite a
-- collaborator" flow, since regular profiles RLS only permits reading your
-- own row. Deliberately not a general search endpoint (no wildcard match).
create or replace function find_profile_by_email(lookup_email text)
returns table(id uuid, full_name text, email text)
security definer
set search_path = public
language sql
stable
as $$
  select id, full_name, email from profiles where email = lookup_email;
$$;

revoke all on function find_profile_by_email(text) from public;
grant execute on function find_profile_by_email(text) to authenticated;

create index if not exists idx_projects_owner on projects(owner_id);
create index if not exists idx_projects_updated_at on projects(updated_at desc);
create index if not exists idx_project_members_user on project_members(user_id);
create index if not exists idx_project_snapshots_project on project_snapshots(project_id, created_at desc);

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
create policy "project_members_manage_owner_or_admin" on project_members
  for all using (
    is_admin()
    or exists (select 1 from projects p where p.id = project_members.project_id and p.owner_id = auth.uid())
  )
  with check (
    is_admin()
    or exists (select 1 from projects p where p.id = project_members.project_id and p.owner_id = auth.uid())
  );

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

-- Employee record management (add/edit/delete) is admin-only, matching the
-- frontend's `manageHR` permission (see src/data/defaults.ts — field_supervisor
-- gets manageTeam/viewHR but never manageHR). Read access stays broader via
-- employees_select_hr_or_self above. See migration
-- 20260705020000_hr_rls_tightening_role_sync_cron.sql for the audit note on
-- why this was tightened from the original `for all` grant to field_supervisor too.
drop policy if exists "employees_manage_admin" on employees;
drop policy if exists "employees_manage_admin_only" on employees;
create policy "employees_manage_admin_only" on employees
  for all using (is_admin())
  with check (is_admin());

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
-- Requirement templates (employee_id is null) describe policy, not personal
-- data, so every authenticated user can read them (needed so any employee's
-- UI can show "here's what's required for your role"). Actual employee
-- certification instances stay restricted to HR/QA/risk/supervisor roles or
-- the employee themselves.
drop policy if exists "certs_select_hr_or_self" on certifications;
create policy "certs_select_hr_or_self" on certifications
  for select using (
    employee_id is null
    or current_role_id() in ('admin','quality_inspector','risk_manager','field_supervisor')
    or exists (select 1 from employees e where e.id = certifications.employee_id and e.user_id = auth.uid())
  );

drop policy if exists "certs_manage_qa_or_risk" on certifications;
create policy "certs_manage_qa_or_risk" on certifications
  for all using (current_role_id() in ('admin','quality_inspector','risk_manager'))
  with check (current_role_id() in ('admin','quality_inspector','risk_manager'));

-- ─── notifications ────────────────────────────────────────────────────────────
-- Rows are written exclusively by the certification-expiry-check Edge
-- Function using the service-role key (bypasses RLS). Regular users may only
-- read and mark-as-read their own notifications.
drop policy if exists "notifications_select_own" on notifications;
create policy "notifications_select_own" on notifications
  for select using (auth.uid() = user_id);

drop policy if exists "notifications_update_own_read_state" on notifications;
create policy "notifications_update_own_read_state" on notifications
  for update using (auth.uid() = user_id) with check (auth.uid() = user_id);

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
-- Designations — managed job-title lookup with a propose/approve workflow.
-- See migrations/20260706000000_designations_hierarchy.sql for the full
-- rationale; mirrored here so a fresh `schema.sql` setup includes it too.
-- ═══════════════════════════════════════════════════════════════════════════
create table if not exists public.designations (
  id uuid primary key default uuid_generate_v4(),
  title text not null,
  department text,
  level int,
  description text,
  status text not null default 'pending' check (status in ('pending','approved','rejected')),
  created_by uuid references public.profiles(id),
  created_at timestamptz not null default now(),
  approved_by uuid references public.profiles(id),
  approved_at timestamptz,
  rejection_reason text
);

alter table public.designations enable row level security;

drop policy if exists designations_select_all on public.designations;
create policy designations_select_all on public.designations
  for select using (auth.uid() is not null);

drop policy if exists designations_propose on public.designations;
create policy designations_propose on public.designations
  for insert with check (
    current_role_id() in ('admin','field_supervisor')
    and (status = 'pending' or (status = 'approved' and is_admin()))
  );

drop policy if exists designations_decide on public.designations;
create policy designations_decide on public.designations
  for update using (is_admin()) with check (is_admin());

drop policy if exists designations_delete_admin_only on public.designations;
create policy designations_delete_admin_only on public.designations
  for delete using (is_admin());

create index if not exists idx_designations_status on public.designations(status);

-- ═══════════════════════════════════════════════════════════════════════════
-- Baseline + EVM (Estimate → Baseline → Re-baseline → EVM workflow) — added
-- 2026-07-07. Not inlined into this consolidated file to keep this diff
-- reviewable; see supabase/migrations/20260707000000_baseline_evm_phase1_schema.sql
-- through 20260707000600_baseline_evm_sample_seed_data.sql for the full set
-- (project_cost_baselines, project_baseline_manpower, project_progress_entries,
-- create_initial_baseline/create_rebaseline/get_active_baseline/
-- get_project_evm/get_baseline_history/log_project_progress, plus a demo
-- project with sample baseline + progress history for testing).
-- ═══════════════════════════════════════════════════════════════════════════

-- ═══════════════════════════════════════════════════════════════════════════
-- Terms & Privacy acceptance tracking — added 2026-07-08. See
-- supabase/migrations/20260708000000_terms_acceptance_tracking.sql
-- (terms_acceptances table, accept_terms()/has_accepted_terms() RPCs).
-- ═══════════════════════════════════════════════════════════════════════════

-- ═══════════════════════════════════════════════════════════════════════════
-- Audit Log / Activity Trail — added 2026-07-09. See
-- supabase/migrations/20260709000000_audit_log.sql for the full set
-- (audit_logs table, is_project_member() helper, append-only RLS: anyone
-- can insert their own entries, readers see admin = everything, everyone
-- else = only projects they own/are a member of).
-- ═══════════════════════════════════════════════════════════════════════════

-- ═══════════════════════════════════════════════════════════════════════════
-- Done. Next: enable Email, Google, and Magic Link providers under
-- Authentication → Providers in the Supabase dashboard (see README_CLOUD.md).
-- ═══════════════════════════════════════════════════════════════════════════
