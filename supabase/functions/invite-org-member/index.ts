// supabase/functions/invite-org-member/index.ts
//
// Deno Edge Function — Organization Invite Flow (Phase 2 multi-tenant orgs).
// Called from OrganizationsPanel.tsx's "Invite" button (org admin/super_admin
// only). orgService.inviteToOrg() already creates the org_invites row
// directly via RLS-checked client insert; this function is the optional
// next step that actually emails the person, and is the right place for the
// "does an account already exist" branch (same pattern as invite-employee):
//
//   - Email already has a Scopgard account -> add them to org_members
//     immediately (role from the invite) rather than sending a redundant
//     invite email to someone who can already sign in.
//
//   - No account yet -> send a Supabase Auth invite email carrying the org
//     invite token in redirect metadata; the client reads it after signup
//     and calls the accept_org_invite(token) RPC (see orgService.ts).
//
// Authorization happens here, server-side, via is_org_admin() using the
// caller's own JWT — the RLS policies on org_invites are the real boundary
// for the row this function reads/writes, but we also gate the "send email"
// side-effect explicitly since sending mail isn't itself RLS-governed.
//
// Deploy:  supabase functions deploy invite-org-member
// (Deployed WITH JWT verification — must only be callable by a signed-in
// user. SUPABASE_URL, SUPABASE_ANON_KEY and SUPABASE_SERVICE_ROLE_KEY are
// injected automatically; no extra secrets to set.)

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

  const callerClient = createClient(supabaseUrl, anonKey, {
    global: { headers: { Authorization: authHeader } },
  });
  const { data: userData, error: userErr } = await callerClient.auth.getUser(jwt);
  if (userErr || !userData?.user) return json({ ok: false, error: 'Invalid or expired session.' }, 401);

  let body: { orgId?: string; inviteId?: string };
  try {
    body = await req.json();
  } catch {
    return json({ ok: false, error: 'Invalid JSON body.' }, 400);
  }
  const { orgId, inviteId } = body;
  if (!orgId || !inviteId) return json({ ok: false, error: 'orgId and inviteId are required.' }, 400);

  // Authorize via the same rule the DB enforces (org_members role), checked
  // with the service-role client so it isn't itself subject to RLS timing.
  const { data: membership } = await admin
    .from('org_members')
    .select('role')
    .eq('org_id', orgId)
    .eq('user_id', userData.user.id)
    .maybeSingle();
  if (!membership || (membership.role !== 'admin' && membership.role !== 'super_admin')) {
    return json({ ok: false, error: 'Only org admins can invite members.' }, 403);
  }

  const { data: invite, error: invErr } = await admin
    .from('org_invites')
    .select('id, org_id, email, role, status')
    .eq('id', inviteId)
    .eq('org_id', orgId)
    .maybeSingle();
  if (invErr || !invite) return json({ ok: false, error: 'Invite not found.' }, 404);
  if (invite.status !== 'pending') return json({ ok: false, error: `Invite is already ${invite.status}.` }, 409);

  const { data: org } = await admin.from('organizations').select('name').eq('id', orgId).maybeSingle();

  // Case 1: an account already exists for this email — skip the email and
  // join them directly (accept_org_invite's own email check would otherwise
  // just make them do this same thing manually).
  const { data: existingProfile } = await admin.from('profiles').select('id').eq('email', invite.email).maybeSingle();
  if (existingProfile) {
    await admin.from('org_members').upsert(
      { org_id: orgId, user_id: existingProfile.id, role: invite.role, invited_by: userData.user.id },
      { onConflict: 'org_id,user_id' },
    );
    await admin.from('org_invites').update({ status: 'accepted' }).eq('id', inviteId);
    return json({ ok: true, action: 'linked' });
  }

  // Case 2: no account yet — send the invite email. The org invite token is
  // carried in redirect metadata so the client can call accept_org_invite()
  // right after the person completes signup.
  const { error: inviteErr } = await admin.auth.admin.inviteUserByEmail(invite.email, {
    data: { orgInviteId: invite.id, orgName: org?.name ?? 'a Scopgard organization' },
  });
  if (inviteErr) return json({ ok: false, error: inviteErr.message }, 500);

  return json({ ok: true, action: 'invited' });
});
