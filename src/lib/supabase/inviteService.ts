import { getSupabase, isCloudConfigured } from './client';

export type InviteResult = { ok: boolean; action?: 'linked' | 'invited'; error?: string };

/** Invokes the invite-employee Edge Function — sends an invite email for a
 *  new Scopgard account, or links an existing one, for the given employee.
 *  Admin-only; the real authorization check happens server-side inside the
 *  function itself using the caller's own JWT, so client-side gating here
 *  is purely a UX nicety, not the security boundary. No-op (returns an
 *  error result) in demo/local mode, since there's no Edge Function to call. */
export async function inviteEmployeeToScopgard(employeeId: string, email: string, name: string): Promise<InviteResult> {
  if (!isCloudConfigured()) return { ok: false, error: 'Inviting requires cloud mode.' };
  try {
    const client = getSupabase()!;
    const { data, error } = await client.functions.invoke('invite-employee', {
      body: { employeeId, email, name },
    });
    if (error) return { ok: false, error: error.message ?? 'Invite failed.' };
    if (!data?.ok) return { ok: false, error: data?.error ?? 'Invite failed.' };
    return { ok: true, action: data.action };
  } catch (err) {
    return { ok: false, error: err instanceof Error ? err.message : 'Invite failed.' };
  }
}
