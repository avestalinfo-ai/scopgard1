# Backlog #6 — Employee ↔ Auth-User Invite Flow

Verified with `tsc -b` (clean), `npm run build` (clean), `oxlint` full-repo
(39 warnings / 0 errors — identical baseline to the last batch, no new
issues from this feature).

## What was missing

Adding an employee in HR (`EmployeeDirectory.tsx`) only ever created a row in
the `employees` table. Nothing connected that row to an actual Scopgard
login — `employees.user_id` stayed `null` forever unless someone manually
ran a SQL update. "Add someone in HR" didn't mean "they can log in."

## What was built

**New migration** `20260705040000_employee_invite_flow.sql` extends
`handle_new_user()` (the trigger that already fires on every new
`auth.users` row): if there's an existing `employees` row with a matching
email and no `user_id` yet, the new profile's role is seeded from that
employee's `role_id` (instead of the `'viewer'` default), and the two rows
are linked in the same trigger. Mirrored into `schema.sql` since this is a
function redefinition, not a one-time data backfill.

**New Edge Function** `supabase/functions/invite-employee/` — admin-only
(the real check is server-side, using the caller's own JWT, not just a
client-side gate). Given an employee:
- If an Scopgard account already exists for their email (they signed up
  independently, or were a project collaborator before being added to HR):
  links `employees.user_id` immediately and reconciles `role_id` to match
  that account's actual role, right away rather than waiting for the next
  `profiles.role` edit to trigger the sync from the earlier backlog pass.
- If no account exists: sends a Supabase Auth invite email
  (`auth.admin.inviteUserByEmail`). Accepting it and completing signup
  triggers the migration above, which auto-links and role-seeds.

**New client service** `src/lib/supabase/inviteService.ts` —
`inviteEmployeeToScopgard(employeeId, email, name)` invokes the Edge
Function and normalizes the result to `{ ok, action?, error? }` (used the
same non-discriminated shape as `HrResult` from the earlier HR audit pass,
for the same reason — this project's `strict: false` tsconfig doesn't
narrow `{ok:true}|{ok:false,error}` discriminated unions correctly on
`!result.ok` checks, so a plain optional-fields shape avoids that quirk
entirely rather than fighting it per call site).

**EmployeeDirectory.tsx**: each employee card (admin/`manageHR` view, cloud
mode only — there's no Edge Function to call in local demo mode) now shows
either a green "Has login access" badge, or an "Invite to Scopgard" button
with inline loading/success/error feedback. A successful invite/link also
logs `employee_invited` via the usage-event trail (same pattern established
in the last batch for project actions) and re-runs `hydrateHRFromCloud()`
so a "linked" outcome (which updates `employees.user_id` immediately,
server-side) shows up in the directory without waiting for a page reload.

## How to verify

1. **Invite path**: add an employee with an email that has no Scopgard
   account yet. Click "Invite to Scopgard" — expect a success message and an
   email sent via Supabase Auth. Accept the invite, set a password, and log
   in. Confirm: `employees.user_id` is now set, `profiles.role` matches what
   was set as the employee's `role_id` (not `'viewer'`), and the person can
   actually access the app with the right RBAC permissions immediately.
2. **Link path**: add an employee using the email of someone who already has
   an Scopgard account (e.g. an existing project collaborator). Click
   "Invite to Scopgard" — expect the "Linked to an existing Scopgard account"
   message immediately (no email sent), `employees.user_id` set right away,
   and the Employee Directory showing "Has login access" without a page
   reload.
3. **Non-admin**: confirm a non-admin account calling the Edge Function
   directly (e.g. via curl with their own JWT) gets
   `{"ok":false,"error":"Only admins can invite employees."}` — the
   button itself is also hidden from non-`manageHR` users in the UI, but
   the server-side check is what actually matters.

## Backlog status

All items from the "residual gaps" pass (v3) plus this one are done. Per
the original priority table, the next substantive items are #8 (Salary/
Contract Templates + Digital Signing), #9 (Team Rostering), and #10
(Bidirectional Estimation ↔ HR) — larger, multi-session efforts rather than
small follow-ups like this one.
