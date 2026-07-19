# Employee ↔ Auth-User Invite Flow — Edge Function

Closes the last gap between "add someone in HR" and "they can log in."
Called from the Employee Directory's "Invite to Scopgard" button
(admin-only — enforced server-side in this function, not just in the UI).

## What it does

Given an `employeeId` + `email` (+ optional `name`):

- **If an Scopgard account already exists for that email** (they signed up
  independently, or were added as a project collaborator before being
  entered into HR): links `employees.user_id` to that account directly and
  reconciles `employees.role_id` to match the existing profile's role right
  away.
- **If no account exists yet**: sends a Supabase Auth invite email via
  `auth.admin.inviteUserByEmail`. When the person accepts and completes
  signup, the `handle_new_user()` trigger (see migration
  `20260705040000_employee_invite_flow.sql`) auto-links the employee row and
  seeds their profile role from `employees.role_id` — no separate "link
  account" step needed after they accept.

## Deploy

```bash
# From the project root
supabase functions deploy invite-employee
```

Note this is deployed **without** `--no-verify-jwt` (unlike
`certification-expiry-check`, which runs from a cron job with no user
session) — this function must only ever be callable by a signed-in user, and
Supabase's platform-level JWT verification is the first line of defense
before the function's own admin-role check runs.

No extra secrets needed — `SUPABASE_URL`, `SUPABASE_ANON_KEY`, and
`SUPABASE_SERVICE_ROLE_KEY` are all injected automatically.

## Apply the migration first

```bash
supabase db push
```

This applies `20260705040000_employee_invite_flow.sql`, which extends
`handle_new_user()` to handle the "brand new signup via invite" case.

## Manual test

```bash
curl -X POST https://YOUR-PROJECT-REF.supabase.co/functions/v1/invite-employee \
  -H "Authorization: Bearer YOUR-ADMIN-USER-JWT" \
  -H "Content-Type: application/json" \
  -d '{"employeeId": "...", "email": "someone@example.com", "name": "Someone"}'
```

Response shape:
```json
{ "ok": true, "action": "invited" }
```
or
```json
{ "ok": true, "action": "linked" }
```
or, if the caller isn't an admin:
```json
{ "ok": false, "error": "Only admins can invite employees." }
```

## Why an Edge Function and not a client-side call

`auth.admin.inviteUserByEmail` requires the service-role key, which must
never be exposed client-side. Everything here — the admin check, the
existing-account lookup, and the invite call itself — has to happen
server-side with that elevated key.
