-- ═══════════════════════════════════════════════════════════════════════════
-- Scopgard — Designations (managed job-title lookup + approval workflow)
-- backlog #6 follow-up: HR/backlog item "HR should be able to Add Designation,
-- Approved by A Higher Manager, basic Hierarchy organogram, report to in
-- Add Employees".
--
-- `designations` is a small managed lookup of job titles, separate from
-- `app_role` (which drives RBAC permissions). A proposer without
-- approve_designations rights (i.e. anyone other than admin today) creates a
-- 'pending' row; only an admin ("higher manager") can approve/reject it.
-- Approved designations are what the Employee Directory offers as Job Title
-- suggestions. The org chart itself needs no new columns — it's built purely
-- from employees.supervisor_id ("Reports To"), which already exists.
-- Safe to re-run.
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
drop policy if exists designations_propose on public.designations;
drop policy if exists designations_decide on public.designations;
drop policy if exists designations_delete_admin_only on public.designations;

-- Reading the list (titles + status) isn't sensitive HR data — every signed-in
-- user can see it, so the Employee Directory's Job Title suggestions work for
-- everyone, not just HR/admin.
create policy designations_select_all on public.designations
  for select using (auth.uid() is not null);

-- Only roles the app grants manageDesignations to (admin, field_supervisor)
-- may propose new designations. The client sets status: admins insert
-- 'approved' directly (they're the "higher manager" — no one above them to
-- ask), everyone else inserts 'pending'; this policy just enforces that only
-- an admin-inserted row may already be 'approved'.
create policy designations_propose on public.designations
  for insert with check (
    current_role_id() in ('admin','field_supervisor')
    and (status = 'pending' or (status = 'approved' and is_admin()))
  );

-- Approving/rejecting a pending designation is the "higher manager" sign-off
-- step — admin only.
create policy designations_decide on public.designations
  for update using (is_admin()) with check (is_admin());

create policy designations_delete_admin_only on public.designations
  for delete using (is_admin());

create index if not exists idx_designations_status on public.designations(status);

-- ═══════════════════════════════════════════════════════════════════════════
-- After this migration: HR/field supervisors can propose a Designation from
-- HR → Designations; it stays "pending" until an admin approves or rejects
-- it from the same screen. Approved titles populate the Job Title suggestions
-- in the Employee Directory's Add/Edit Employee form.
-- ═══════════════════════════════════════════════════════════════════════════
