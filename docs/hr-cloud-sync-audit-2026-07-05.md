# HR cloud-sync audit — fix verification notes (2026-07-05)

Build verified with `tsc -b` (clean) and `npm run build` (clean); `oxlint`
reports 0 warnings/0 errors on every file touched by this pass.

## (a) HR data now loads on a second browser/session in cloud mode

**Before:** `hrService.ts` only had `pullEmployees()`, and nothing ever called
it. `bootstrapPersistence()` ran the IndexedDB migration, refreshed the
project library/snapshots, and stopped — HR arrays stayed at whatever
`DEFAULT_EMPLOYEES`/`DEFAULT_TEAMS`/etc. shipped in `data/defaults.ts` for the
entire session, even in cloud mode. Signing in on a second device/browser
showed the same demo seed data, not what was actually in Supabase.

**After:** `pullTeams`, `pullLeaveRequests`, `pullCertifications`,
`pullSignOffs` were added alongside `pullEmployees`, and a new
`hydrateHRFromCloud()` store action runs all five in parallel and replaces
each array wholesale on success. It's wired into `bootstrapPersistence()`
(after the existing IndexedDB migration step) and into `loginCloud()`, so
both a fresh page load and a fresh sign-in pull real data. A failed pull for
any one entity (network drop, RLS denial) leaves that entity's local/demo
data in place rather than blanking it or throwing.

**How to verify:** sign in on device A, add an employee. Sign in as the same
account on device B (or a private window). Expect the employee to appear
without a manual refresh action, once `loginCloud()`/`bootstrapPersistence()`
completes.

## (b) An admin with no employee record can no longer silently break an approval

**Before:** `LeaveManagement.tsx` and `DigitalSignOffs.tsx` both used
`myEmployee?.id ?? currentUser!.id` when approving/rejecting/countersigning.
For a user with `approveLeave`/`reviewSignOffs` permission but no linked
`employees` row (e.g. an admin account created before HR linking, or any
account where `employees.user_id` was never set), this silently passed the
Supabase **auth user id** into `leave_requests.decided_by` /
`sign_offs.countersigned_by_employee_id` — both of which are foreign keys
into `employees(id)`. The cloud `upsert`/`update` would fail the FK
constraint (or, in demo mode, just store a value that looks valid locally
but doesn't correspond to any employee), and the failure was invisible
either way.

**After:** both components now gate the Approve/Reject/Countersign controls
on `myEmployee` actually existing, alongside the permission check, and show
an inline message ("Link your account to an employee record to approve
requests") instead of falling back to the wrong ID. There's no code path
left in the app that can pass a `User.id` into an `employees(id)`-FK'd
column (confirmed by grepping every assignment site for
`decidedBy`/`signedByEmployeeId`/`countersignedByEmployeeId`/`supervisorId`).
On top of that, `hrService.ts` functions now return `{ ok, error? }` instead
of swallowing failures, and the store surfaces any remaining write failure
via a dismissible banner in `HRHub.tsx` (`hrSyncError`), so even an
unanticipated FK/RLS failure elsewhere is visible instead of silent.

**How to verify:** as an admin whose `employees` row has no `user_id` set (or
whose `user_id` doesn't match their `auth.uid()`), open Leave Management or
Digital Sign-offs. Expect the Approve/Reject/Countersign buttons to be
absent and the amber "Link your account…" message to show instead of a
button that would otherwise write a bad ID.

## (c) Compliance % and the at-risk list never disagree on the same certification's status

**Before:** `computeComplianceRows()` computed `isCompliant` from the stored
`certification.status` column, which is only refreshed by
`refresh_certification_statuses()` — a function that existed but was never
scheduled anywhere. `SkillsCertifications.tsx` also filtered/displayed by the
same stale stored value. Meanwhile `getAtRiskCertifications()` already
computed urgency live from `expiryDate`. A certification that expired
yesterday but hadn't been through a manual "refresh" could show as
"compliant" in the org percentage and the certifications list, while
simultaneously showing as "Expired" in the At-Risk panel — same record,
two different answers, because one path trusted a column and the other
computed from the date.

**After:** `deriveCertificationStatus()` (moved into `complianceEngine.ts` as
the one shared implementation, previously duplicated locally in
`SkillsCertifications.tsx`) is now used by `computeComplianceRows()` for
`isCompliant` and by `SkillsCertifications.tsx` for both the status filter
and the status badge — all three call sites derive live from `expiryDate`
using the same 60-day "expiring soon" window as the Postgres
`refresh_certification_statuses()` function and the At-Risk panel's urgency
math. On the server side, `refresh_certification_statuses()` is now
scheduled via `pg_cron` at 05:15 UTC daily (see the new migration), so
`certifications.status` itself stays honest for anything that queries
Postgres directly (BI tools, the `certification_compliance` view) instead of
drifting indefinitely.

**How to verify:** set a certification's `expiry_date` to yesterday without
running `refresh_certification_statuses()` (i.e. leave the stored `status`
column stale at `'valid'`). Expect: the Compliance Dashboard's org % counts
it as non-compliant, `SkillsCertifications.tsx`'s badge shows "expired", and
the At-Risk panel shows it as expired — all three agree, independent of
whether the cron job has run yet.

## Other changes covered in this pass (not directly tested above)

- **RLS tightening:** `employees_manage_admin` (granted to `admin` AND
  `field_supervisor`) is replaced by `employees_manage_admin_only`
  (admin-only), matching the frontend's `manageHR` permission, which per
  `data/defaults.ts` only `admin` holds. See
  `supabase/migrations/20260705020000_hr_rls_tightening_role_sync_cron.sql`
  for the full rationale and the re-widening path if field-supervisor
  self-service is wanted later.
- **Role sync trigger:** updating `profiles.role` now propagates to
  `employees.role_id` for the linked employee row via
  `sync_employee_role_from_profile()`. Direction is one-way
  (`profiles` → `employees`) since `profiles.role` is what RLS actually
  checks; documented in the same migration.
- **Error surfacing:** every mutating function in `hrService.ts`
  (`upsertEmployee`, `deleteEmployeeCloud`, `upsertTeam`,
  `upsertLeaveRequest`, `upsertCertification`, `insertSignOff`,
  `countersignSignOffCloud`) now wraps its Supabase call in try/catch and
  returns `{ ok: boolean; error?: string }` instead of a bare `Promise<void>`
  fired with `void`. The store awaits each call and sets `hrSyncError` on
  failure; `HRHub.tsx` renders a dismissible amber banner when it's set.
