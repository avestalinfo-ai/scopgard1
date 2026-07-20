-- ═══════════════════════════════════════════════════════════════════════════
-- Scopgard — HR audit follow-up: RLS tightening, role sync, status cron
-- Three independent fixes found during the Phase 1 backend-sync audit:
--   1. `employees_manage_admin` granted `for all` to both admin AND
--      field_supervisor, but the frontend only exposes employee-record
--      management (add/edit/delete in EmployeeDirectory.tsx) behind the
--      `manageHR` permission, which per src/data/defaults.ts is admin-only —
--      field_supervisor only ever gets `manageTeam`/`viewHR`. The policy was
--      strictly wider than the product's actual permission model, so we
--      restrict it to admin only (option (a) from the audit). If field
--      supervisors are later meant to manage their own crew's employee
--      records directly, re-widen this with a
--      `supervisor_id = (select id from employees where user_id = auth.uid())`
--      clause instead of the blanket grant it had before.
--   2. `profiles.role` and `employees.role_id` are two independent columns
--      representing the same fact (a person's role) whenever a profile has
--      a linked employee row. Nothing kept them in sync. We add a trigger so
--      that changing `profiles.role` propagates to the linked employee.
--   3. `refresh_certification_statuses()` existed but nothing ever called
--      it — the stored `certifications.status` column would drift forever
--      for anyone querying it directly (BI tools, `certification_compliance`
--      view) instead of through the client, which now derives status live
--      from expiry_date (see src/utils/complianceEngine.ts
--      `deriveCertificationStatus`). We schedule it daily via pg_cron,
--      alongside the existing certification-expiry-check Edge Function.
-- Safe to re-run.
-- ═══════════════════════════════════════════════════════════════════════════

-- ─── 1. Tighten employees RLS to match the product's permission model ───────
drop policy if exists "employees_manage_admin" on employees;
drop policy if exists "employees_manage_admin_only" on employees;
create policy "employees_manage_admin_only" on employees
  for all using (is_admin())
  with check (is_admin());

-- ─── 2. profiles.role -> employees.role_id sync trigger ─────────────────────
-- Direction chosen: profiles.role is canonical. `profiles.role` is what every
-- RLS policy in this schema actually checks (via current_role_id()/is_admin()),
-- i.e. it's the real access-control role; `employees.role_id` is the HR/org
-- record used for org-chart display and certification-requirement matching
-- (computeComplianceRows() in the frontend). Keeping employees.role_id in
-- sync with profiles.role means the Compliance Dashboard never shows
-- requirements for a role the person no longer actually has access as.
-- We do NOT sync the reverse direction (editing employees.role_id does not
-- change profiles.role) — HR editing an org-chart role_id should not be able
-- to silently grant/revoke a person's real permissions. If both columns are
-- written in the same transaction, whichever statement's trigger fires last
-- wins for employees.role_id; profiles.role itself is never touched by this
-- trigger either way, so access control is unaffected by that race.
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

-- ─── 3. Schedule the daily certification-status refresh ─────────────────────
-- refresh_certification_statuses() (defined in the base schema) is a plain
-- SQL function with no external dependencies, so — unlike the
-- certification-expiry-check Edge Function, which needs a project URL and
-- service-role key baked into the cron job (see its README) — this can be
-- scheduled directly against the function with no secrets involved.
create extension if not exists pg_cron;

do $$
begin
  if exists (select 1 from cron.job where jobname = 'refresh-certification-statuses-daily') then
    perform cron.unschedule('refresh-certification-statuses-daily');
  end if;
end $$;

select cron.schedule(
  'refresh-certification-statuses-daily',
  '15 5 * * *',  -- 05:15 UTC daily — just ahead of the 06:00 UTC expiry-check Edge Function,
                 -- so notifications are computed from freshly-refreshed statuses.
  $$ select refresh_certification_statuses(); $$
);

-- ═══════════════════════════════════════════════════════════════════════════
-- After this migration: only admins can add/edit/delete employees table rows
-- (existing employees_select_hr_or_self read policy is unchanged); updating
-- a profile's role auto-updates that person's linked employee record;
-- and certifications.status is refreshed server-side every day at 05:15 UTC,
-- independent of whether the certification-expiry-check Edge Function is
-- deployed. To verify the cron job: select * from cron.job;
-- ═══════════════════════════════════════════════════════════════════════════
