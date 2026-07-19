// supabase/functions/invite-employee/index.ts
//
// Deno Edge Function — Employee ↔ Auth-User Invite Flow (backlog #6).
// Called from EmployeeDirectory.tsx's "Invite to Scopgard" button (admin
// only). Two possible outcomes depending on whether the employee's email
// already has an Scopgard account:
//
//   - An account already exists for that email (they signed up
//     independently, or were added as a project collaborator before being
//     entered into HR) -> link employees.user_id directly and reconcile
//     employees.role_id to match the existing profile's role right away,
//     rather than waiting for the next profiles.role edit to trigger the
//     sync added in 20260705020000_hr_rls_tightening_role_sync_cron.sql.
//
//   - No account yet -> send a Supabase Auth invite email. When they accept
//     and complete signup, handle_new_user() (see migration
//     20260705040000_employee_invite_flow.sql) auto-links this employee row
//     and seeds their profile role from employees.role_id.
//
// The admin check happens here, server-side, using the caller's own JWT —
// the client-side gating in the UI is just for a better experience, not the
// real authorization boundary.
//
// Deploy:  supabase functions deploy invite-employee
// (Deployed WITH JWT verification, i.e. no --no-verify-jwt flag — this must
// only ever be callable by a signed-in user, unlike the certification-expiry
// cron job. SUPABASE_URL, SUPABASE_ANON_KEY and SUPABASE_SERVICE_ROLE_KEY are
// all injected automatically; no extra secrets to set.)

import { createClient } from 'https://esm.sh/@supabase/supabase-js@2.45.4';

const supabaseUrl = Deno.env.get('SUPABASE_URL')!;
const serviceRoleKey = Deno.env.get('SUPABASE_SERVICE_ROLE_KEY')!;
const anonKey = Deno.env.get('SUPABASE_ANON_KEY')!;

const admin = createClient(supabaseUrl, serviceRoleKey);

function json(body: Record<string, unknown>, status = 200) {
  return new Response(JSON.stringify(body), { status, headers: { 'Content-Type': 'application/json' } });
}

Deno.serve(async (req) => {
  if (req.method !== 'POST') return json({ ok: false, error: 'Method not allowed' }, 405);

  const authHeader = req.headers.get('Authorization') ?? '';
  const jwt = authHeader.replace('Bearer ', '');
  if (!jwt) return json({ ok: false, error: 'Missing Authorization header' }, 401);

  // Verify the caller against their own JWT (RLS-safe) rather than trusting
  // anything the request body claims about who's asking.
  const callerClient = createClient(supabaseUrl, anonKey, {
    global: { headers: { Authorization: authHeader } },
  });
  const { data: userData, error: userErr } = await callerClient.auth.getUser(jwt);
  if (userErr || !userData?.user) return json({ ok: false, error: 'Invalid or expired session.' }, 401);

  const { data: callerProfile } = await admin.from('profiles').select('role').eq('id', userData.user.id).maybeSingle();
  if (callerProfile?.role !== 'admin') {
    return json({ ok: false, error: 'Only admins can invite employees.' }, 403);
  }

  let body: { employeeId?: string; email?: string; name?: string };
  try {
    body = await req.json();
  } catch {
    return json({ ok: false, error: 'Invalid JSON body.' }, 400);
  }
  const { employeeId, email, name } = body;
  if (!employeeId || !email) return json({ ok: false, error: 'employeeId and email are required.' }, 400);

  const { data: employee, error: empErr } = await admin
    .from('employees')
    .select('id, email, user_id, role_id')
    .eq('id', employeeId)
    .maybeSingle();
  if (empErr || !employee) return json({ ok: false, error: 'Employee not found.' }, 404);
  if (employee.user_id) return json({ ok: false, error: 'This employee is already linked to an account.' }, 409);
  if (employee.email !== email) return json({ ok: false, error: 'Email does not match the employee record.' }, 400);

  // Case 1: an Scopgard account already exists for this email — link
  // directly instead of sending a redundant (and potentially confusing)
  // invite email to someone who can already log in.
  const { data: existingProfile } = await admin.from('profiles').select('id, role').eq('email', email).maybeSingle();
  if (existingProfile) {
    await admin.from('employees').update({ user_id: existingProfile.id, role_id: existingProfile.role }).eq('id', employeeId);
    return json({ ok: true, action: 'linked' });
  }

  // Case 2: no account yet — send the invite. handle_new_user() takes care
  // of auto-linking + role-seeding once they accept.
  const { error: inviteErr } = await admin.auth.admin.inviteUserByEmail(email, { data: { name: name ?? email } });
  if (inviteErr) return json({ ok: false, error: inviteErr.message }, 500);

  return json({ ok: true, action: 'invited' });
});
