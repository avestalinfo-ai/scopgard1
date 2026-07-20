# Backlog #7 — Designations, Org Chart, Beta Onboarding, Cloud Wiring

Verified with `tsc -b` (clean), `npm run build` (clean, main chunk warning is
pre-existing), `oxlint src` (39 warnings / 0 errors — identical baseline to
the last batch, no new issues). Schema applied and verified live against the
"Fred-Nonso's Project" Supabase project (`mnzamkodzptdshufemsx`) via the
Supabase MCP: all 13 tables present, RLS enabled on all of them.

## What was built

**Cloud sync switched on** — `VITE_SUPABASE_URL` / `VITE_SUPABASE_ANON_KEY`
are now set in `.env.local` (gitignored, not committed) pointing at your
existing Supabase project. The full schema (incl. the new `designations`
table below) was applied to that project directly, so cloud mode is live,
not just configured. Still to do in the Supabase dashboard before first
real login: enable the Email provider under Authentication → Providers (see
README_CLOUD.md).

**Designations (`designations` table + `Designations.tsx`)** — a managed
job-title lookup, separate from `role_id` (which drives RBAC, not job
titles). New migration `20260706000000_designations_hierarchy.sql`
(mirrored into `schema.sql`). Workflow:
- Admin or Field Supervisor (`manageDesignations` permission) can propose a
  designation from HR → Designations.
- An admin's own proposal is auto-approved (they're the "higher manager" —
  no one above them to sign off). Everyone else's proposal is saved
  `pending` until an admin (`approveDesignations` permission) approves or
  rejects it, with an optional rejection reason.
- Only `approved` designations populate the Job Title suggestions
  (`<datalist>`) in the Employee Directory's Add/Edit form — typing a
  brand-new title is still allowed, it just isn't "official" until someone
  adds and approves it.
- RLS: any signed-in user can read the list (it's job titles, not sensitive
  HR data); only admin/field_supervisor can insert; only admin can
  approve/reject/delete.

**"Reports To" in Add/Edit Employee** — `Employee.supervisorId` already
existed in the type and cloud sync, it just wasn't exposed in the form. Added
a "Reports to" select (any other active employee, or "No manager / top
level") to `EmployeeDirectory.tsx`, plus a "Reports to {name}" line on each
directory card.

**Basic Hierarchy Organogram (`OrgChart.tsx`, HR → Org Chart)** — builds a
tree purely from `employees` + `supervisorId`, no new columns needed.
Employees without a supervisor (or whose supervisor is terminated/missing)
render as roots. Simple nested-card layout, horizontally scrollable, no
charting library.

**Beta onboarding checklist (`BetaOnboardingChecklist.tsx`)** — shows on the
Dashboard for admins until dismissed, with four real, store-derived
checks (company profile, cloud connection, team added, first project
created). Dismissal persists (`betaOnboardingDismissed` in the Zustand
store).

**Basic usage analytics (`ProjectDashboard.tsx`)** — the existing
`usage_events` Recent Activity feed now also feeds a small aggregate panel
above it: unique users tracked, events in the last 24h, and a "most common
events" breakdown — all computed client-side from the same pull (bumped
from 15 to 200 rows), no new tables or queries.

**Welcome page copy** — removed the old "Coating & Insulation Estimation
Platform" tagline from `LoginScreen.tsx`.

## Permissions added

`manageDesignations` (propose a designation — admin, field_supervisor) and
`approveDesignations` (approve/reject — admin only) in `PermissionKey`,
wired through `src/data/defaults.ts`.

## Files touched

- `supabase/migrations/20260706000000_designations_hierarchy.sql` (new)
- `supabase/schema.sql` (designations table + RLS mirrored in)
- `src/types/index.ts` — `Designation`/`DesignationStatus`, two new
  `PermissionKey`s, `designations`/`betaOnboardingDismissed` on `AppState`
- `src/data/defaults.ts` — designation permission defaults, `DEFAULT_DESIGNATIONS`
- `src/lib/supabase/hrService.ts` — `pullDesignations`/`upsertDesignation`/`deleteDesignationCloud`
- `src/store/index.ts` — designations state, `proposeDesignation` /
  `decideDesignation` / `deleteDesignation` / `dismissBetaOnboarding`,
  hydration + persistence wiring
- `src/components/hr/Designations.tsx` (new)
- `src/components/hr/OrgChart.tsx` (new)
- `src/components/hr/HRHub.tsx` — two new sub-tabs
- `src/components/hr/EmployeeDirectory.tsx` — "Reports to" select, Job Title
  datalist suggestions
- `src/components/dashboard/BetaOnboardingChecklist.tsx` (new)
- `src/components/dashboard/ProjectDashboard.tsx` — checklist + analytics panel
- `src/components/auth/LoginScreen.tsx` — tagline removed
- `src/components/tabs/TeamTab.tsx` — permission-label map updated for the
  two new keys (this is what `tsc` caught)
- `.env.local` (new, gitignore this if you haven't already)

## What's still not done from the wider backlog

- Designations are a lookup + suggestion list, not a hard foreign key on
  `employees` — nothing stops someone typing a brand-new, unapproved title
  directly into Job Title. Tightening that (a real `designation_id` FK) is a
  bigger, more disruptive change and was left out deliberately for now.
- The org chart is read-only — no drag-to-reassign-manager or export yet.
- Usage analytics is a client-side aggregate over a fixed pull window (200
  rows), not a proper time-bucketed query — fine for "basic," would need a
  dedicated aggregation query/view for real reporting at scale.
