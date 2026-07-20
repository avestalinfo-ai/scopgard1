# Backlog v3 — Batch 2 of 3: role_id backfill + HR hydration loading state

Verified with `tsc -b` (clean), `npm run build` (clean), `oxlint` on every
touched file (0 warnings/errors).

## Item 3 — one-time backfill for already-drifted employees.role_id

**Before:** the `sync_employee_role_from_profile()` trigger (added in the
previous pass) only fires on future `profiles.role` updates. Anyone whose
`employees.role_id` had already drifted from their linked `profiles.role`
before that migration ran would stay drifted indefinitely — they'd only get
fixed the next time an admin happened to edit their role again.

**After:** new migration `20260705030000_role_id_backfill.sql` runs a single
reconciling `update ... from profiles` statement for every employee with a
linked `user_id`, setting `role_id` to match `profiles.role` wherever they
currently disagree. Same direction as the trigger (profiles → employees,
never the reverse). It's a plain data migration, not a schema change, so it
was **not** mirrored into `schema.sql` — a fresh install has no pre-existing
drift to backfill (empty tables at schema-creation time), so adding it there
would just be a no-op statement running against nothing. Written with
`is distinct from` so it's safe to re-run.

**How to verify:** before applying, find/create an employee row where
`role_id` doesn't match the linked profile's `role` (e.g. manually diverge
one via SQL to simulate pre-existing drift). Apply the migration. Confirm
`employees.role_id` now matches `profiles.role` for that row, and that
re-running the migration a second time is a no-op (0 rows affected).

## Item 4 — hrHydrating loading state

**Before:** `hydrateHRFromCloud()` ran silently. On a slow connection, the HR
tab could show stale local/demo data for a moment with no indication a
cloud refresh was even happening — someone could glance at Employee
Directory or Compliance Dashboard during that window and read stale numbers
as current.

**After:**
- New `hrHydrating: boolean` store field, set `true` for the duration of
  `hydrateHRFromCloud()` (via try/finally, so it clears even if a pull
  throws) and `false` once all five pulls settle.
- `HRHub.tsx`: the cloud-mode badge reads "Syncing…" instead of "Synced to
  cloud" while hydrating; a thin animated progress bar appears under the
  tab strip; and the tab content area drops to 60% opacity for the
  duration — enough to visually flag "this may not be current yet" without
  fully blocking the UI or causing a jarring layout shift.

**How to verify:** in cloud mode, throttle the network (or add an artificial
delay to one of the `pull*` calls) and trigger `hydrateHRFromCloud()` (fresh
login, or page load). Expect the "Syncing…" badge, progress bar, and dimmed
HR content for the duration, reverting to normal once hydration completes.

## Next (final) batch: usage-event logging for project save/collaborator
actions, deleting the leftover empty artifact folder, and a first
code-splitting pass.
