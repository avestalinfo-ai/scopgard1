-- ═══════════════════════════════════════════════════════════════════════════
-- Scopgard — one-time backfill: reconcile employees.role_id with profiles.role
-- The sync trigger added in 20260705020000_hr_rls_tightening_role_sync_cron.sql
-- (sync_employee_role_from_profile()) only fires on *future* updates to
-- profiles.role. Anyone whose employees.role_id already drifted from their
-- linked profiles.role before that trigger existed stays drifted forever —
-- they'd only get fixed the next time an admin happens to edit their role
-- again. This migration reconciles the existing data once, so the trigger
-- starts from a consistent baseline instead of papering over old drift.
--
-- Direction matches the trigger: profiles.role is canonical (it's what RLS
-- actually checks), so employees.role_id is updated to match it — never the
-- reverse. Only rows with a linked auth user (employees.user_id is not null)
-- are touched; employees with no linked profile have no "true" role to
-- reconcile against and are left as-is.
--
-- Idempotent / safe to re-run: `is distinct from` means already-consistent
-- rows are simply skipped, and running this twice is a no-op the second time.
-- ═══════════════════════════════════════════════════════════════════════════

update employees e
set role_id = p.role
from profiles p
where e.user_id = p.id
  and e.role_id is distinct from p.role;
