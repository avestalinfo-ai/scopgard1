# Phase 1 Completion Audit — What Was Missing, What's Fixed Now

You asked me to check what wasn't built (or wasn't built properly) against
the original Phase 1 prompt, and finish it. Here's the honest accounting.

## The real gap: the estimation data itself was never cloud-connected

The original Phase 1 prompt's second deliverable was **"Connect Frontend to
Supabase."** The first delivery satisfied that for the HR module
(employees, teams, leave, certifications, sign-offs all synced to Postgres)
but **not for the actual estimation projects** — the thing Scopgard is
fundamentally *for*. The `projects`, `project_members`, and
`project_snapshots` tables existed in the SQL schema from day one, but no
frontend code ever called them. Every estimate still lived only in the
local browser's IndexedDB.

That's not a cloud collaboration platform — it's local storage with a
Supabase project sitting next to it, unused. I had written this off as
"Phase 2" in the first delivery's README, which was my mistake: connecting
the core project data was explicitly asked for in Phase 1, not deferred to
later. This is now fixed.

## What's fixed in this pass

### 1. Projects now actually sync to Supabase
New file: `src/lib/supabase/projectCloudService.ts`. Every place the store
already touched local IndexedDB now also syncs to the cloud when configured,
following the same "local-first, cloud in background" pattern the HR module
already used:

| Store action | Before | Now |
|---|---|---|
| `saveProjectToLibrary` | IndexedDB only | + upserts to `projects.data` |
| `loadProjectFromLibrary` | IndexedDB only | Cloud-first (so a teammate's save is visible), falls back to local |
| `deleteProjectFromLibrary` | IndexedDB only | + deletes from `projects` |
| `duplicateProjectInLibrary` | IndexedDB only | + pushes the new clone to `projects` |
| `refreshLibrary` | IndexedDB only | Merges local + cloud lists, most-recently-updated copy wins |
| `takeSnapshot` | IndexedDB only | + inserts into `project_snapshots` |
| `restoreSnapshot` | IndexedDB only | Falls back to a cloud snapshot if not found locally (e.g. created by a teammate) |
| `deleteSnapshot` | IndexedDB only | + deletes from `project_snapshots` |
| `refreshSnapshots` | IndexedDB only | Merges local + cloud history |

**Bug caught and fixed during this pass:** the first version of
`pushProjectToCloud` always set `owner_id` to whoever last saved — meaning
a collaborator saving a shared project would silently steal ownership from
the original creator. Fixed: the function now checks for an existing row
and preserves its `owner_id`, only assigning a new owner on first creation.

### 2. Project collaborators (project_members) — no frontend existed at all
New: `src/components/dashboard/ProjectMembersModal.tsx`, opened via a
"Manage Access" link on each project card in the Dashboard tab (cloud mode
only). Lets the project owner/admin invite a teammate by the email they
signed up with, and remove them later.

This needed one RLS fix and one new function, both in
`supabase/migrations/20260705010000_phase1_completion_project_cloud_sync.sql`:
- `find_profile_by_email(text)` — a security-definer RPC returning only
  `id/full_name/email` on an **exact** match. Regular `profiles` RLS only
  lets you read your own row, so there was no way to look up a teammate to
  invite — this is the minimum-privilege function that unblocks it without
  opening up general user search/enumeration.
- The `project_members` management policy was admin-only; a non-admin
  project owner (e.g. a senior_estimator) had no way to add a collaborator
  to their own project. Fixed to allow the project's `owner_id` as well as
  admins.

### 3. Usage events had no viewer
The `usage_events` table and logging calls existed, but nothing ever read
them back. Added `pullUsageEvents()` (`src/lib/supabase/usageLogger.ts`) and
a small **Recent Activity** panel on the Project Dashboard, visible to
admin-equivalent roles only, showing the last 15 events with who/what/when.

### 4. Minor: indexes
Added indexes on `projects.owner_id`, `projects.updated_at`,
`project_members.user_id`, and `project_snapshots.project_id, created_at` —
these tables were empty before (nothing wrote to them), so query
performance was never actually tested; now that real traffic hits them,
these indexes matter.

## What I checked and found already correctly built (no changes needed)

- Supabase client bootstrap, demo/cloud mode switching (`isCloudConfigured()`)
- Email / Google / Magic Link auth flows and the login screen UI
- 13-role RBAC, including the 5 new roles from the original prompt
- HR module: Employee Directory, Team Management, Leave Management, Skills
  & Certification Tracker, Digital Sign-offs — all genuinely wired to
  Supabase, not just UI shells
- `usage_events` table + logging calls (login, logout, tab views, leave and
  sign-off actions)
- RLS on every table that already had frontend code touching it

## Files added/changed in this pass

```
src/lib/supabase/projectCloudService.ts        (new)
src/components/dashboard/ProjectMembersModal.tsx (new)
src/components/dashboard/ProjectDashboard.tsx   (updated — Manage Access, Activity Log)
src/lib/supabase/usageLogger.ts                 (+ pullUsageEvents)
src/store/index.ts                              (project/snapshot actions now cloud-synced)
supabase/migrations/20260705010000_phase1_completion_project_cloud_sync.sql (new)
supabase/schema.sql                             (updated to match, for fresh installs)
```

## Updated folder structure (cumulative)

```
src/
  lib/supabase/
    client.ts
    authService.ts
    usageLogger.ts           (+ pullUsageEvents)
    hrService.ts
    notificationService.ts
    projectCloudService.ts   ← new, closes the Phase 1 gap
  components/
    dashboard/
      ProjectDashboard.tsx
      ProjectMembersModal.tsx ← new
    hr/
      HRHub.tsx, EmployeeDirectory.tsx, TeamManagement.tsx,
      LeaveManagement.tsx, SkillsCertifications.tsx, DigitalSignOffs.tsx,
      ComplianceDashboard.tsx, NotificationBell.tsx
supabase/
  schema.sql
  migrations/
    20260704000000_phase1_cloud_core_hr.sql
    20260705000000_phase2_1_certification_compliance.sql
    20260705010000_phase1_completion_project_cloud_sync.sql  ← new
  functions/certification-expiry-check/
```

## Deploy (adds to the existing Phase 1/2.1 steps)

```bash
supabase db push   # applies 20260705010000_phase1_completion_project_cloud_sync.sql
```

Nothing else to configure — no new secrets, no new providers. Reload the
app with `.env.local` pointing at your project and:
1. Save a project → check the Supabase table editor, a row appears in `projects`
2. Open the project on a second account/browser → it shows up in that
   account's Dashboard too, once you've added them as a collaborator via
   "Manage Access"
3. Take a manual snapshot → a row appears in `project_snapshots`

## Test plan for this pass (3+ roles, as before)

| # | Role | Scenario | Expected result |
|---|---|---|---|
| 1 | **admin (project owner)** | Create a project, save it, click "Manage Access," invite a `senior_estimator` teammate by email. | Row appears in `project_members`; teammate's Dashboard now lists the project. |
| 2 | **senior_estimator (collaborator, not owner)** | Open the shared project, make an edit, save. | Save succeeds (RLS allows members to update); `projects.owner_id` in the database is unchanged — still the original admin, not reassigned. |
| 3 | **senior_estimator (a different, non-owner, non-member user)** | Try to open the same project by guessing/typing its ID into the library. | Not visible in their Dashboard list at all — RLS `projects_select_member_or_admin` excludes them. |
| 4 | **admin** | Take a manual snapshot, then delete it. | Row appears in and then disappears from `project_snapshots`. |
| 5 | **admin** | Open Project Dashboard → Recent Activity. | Sees the last ~15 usage events across the org (logins, tab views, leave actions) with user/role/time. |
| 6 | **field_operator** (no `manageHR` permission) | Open Project Dashboard. | No "Recent Activity" panel shown — gated to admin-equivalent roles. |
