import { getSupabase } from './client';

// ─── ORGANIZATIONS SERVICE (Phase 2) ───────────────────────────────────────────
// Thin wrapper around the organizations / org_members / org_invites tables
// and the create_organization / accept_org_invite RPCs added in
// supabase/migrations/20260710000000_organizations_multi_tenant_rbac.sql.
// No-ops / throws in demo mode, same convention as authService.ts.

export type OrgRole = 'super_admin' | 'admin' | 'member';

export interface Organization {
  id: string;
  name: string;
  slug: string | null;
  owner_id: string | null;
  subscription_tier: string;
  created_at: string;
}

export interface OrgMembership extends Organization {
  my_role: OrgRole;
}

export interface OrgMember {
  org_id: string;
  user_id: string;
  role: OrgRole;
  joined_at: string;
  profile?: { email: string; full_name: string | null };
}

export interface OrgInvite {
  id: string;
  org_id: string;
  email: string;
  role: OrgRole;
  token: string;
  status: 'pending' | 'accepted' | 'revoked' | 'expired';
  created_at: string;
  expires_at: string;
}

function requireClient() {
  const client = getSupabase();
  if (!client) throw new Error('Cloud mode is not configured. Set VITE_SUPABASE_URL and VITE_SUPABASE_ANON_KEY.');
  return client;
}

/** All organizations the current user belongs to, with their tier in each. */
export async function listMyOrganizations(): Promise<OrgMembership[]> {
  const client = requireClient();
  const { data, error } = await client
    .from('org_members')
    .select('role, organizations(id, name, slug, owner_id, subscription_tier, created_at)');
  if (error) throw error;
  return (data ?? [])
    .filter((row: any) => row.organizations)
    .map((row: any) => ({ ...row.organizations, my_role: row.role as OrgRole }));
}

/** Creates a new org and makes the caller its super_admin (via RPC — see migration). */
export async function createOrganization(name: string): Promise<string> {
  const client = requireClient();
  const { data, error } = await client.rpc('create_organization', { org_name: name });
  if (error) throw error;
  return data as string;
}

export async function listOrgMembers(orgId: string): Promise<OrgMember[]> {
  const client = requireClient();
  const { data, error } = await client
    .from('org_members')
    .select('org_id, user_id, role, joined_at, profiles(email, full_name)')
    .eq('org_id', orgId)
    .order('joined_at', { ascending: true });
  if (error) throw error;
  return (data ?? []).map((row: any) => ({
    org_id: row.org_id, user_id: row.user_id, role: row.role, joined_at: row.joined_at,
    profile: row.profiles ? { email: row.profiles.email, full_name: row.profiles.full_name } : undefined,
  }));
}

export async function listOrgInvites(orgId: string): Promise<OrgInvite[]> {
  const client = requireClient();
  const { data, error } = await client
    .from('org_invites')
    .select('id, org_id, email, role, token, status, created_at, expires_at')
    .eq('org_id', orgId)
    .order('created_at', { ascending: false });
  if (error) throw error;
  return data ?? [];
}

/**
 * Invites an email to join an org. Creates the org_invites row directly
 * (RLS restricts this to org admins/super_admins — see migration). The
 * actual "send an email" step still needs a server-side function with the
 * service-role key (see supabase/functions/invite-org-member for a
 * ready-to-deploy example that mirrors invite-employee); calling this
 * without deploying that function still creates a valid, acceptable invite
 * — you'd just need to share the link manually in the meantime.
 */
/**
 * Builds the shareable acceptance link for a pending invite — this is what
 * an admin copies and sends manually if the invite-org-member edge function
 * isn't deployed (see its doc comment). Uses the current origin, so it works
 * correctly on any deployment (production, preview, localhost) without
 * hardcoding a domain.
 */
export function inviteAcceptanceLink(token: string): string {
  return `${window.location.origin}/?invite=${token}`;
}

export async function inviteToOrg(orgId: string, email: string, role: OrgRole = 'member'): Promise<{ token: string; link: string }> {
  const client = requireClient();
  const { data, error } = await client
    .from('org_invites')
    .insert({ org_id: orgId, email: email.trim().toLowerCase(), role })
    .select('token')
    .single();
  if (error) throw error;
  return { token: data.token, link: inviteAcceptanceLink(data.token) };
}

export async function revokeOrgInvite(inviteId: string): Promise<void> {
  const client = requireClient();
  const { error } = await client.from('org_invites').update({ status: 'revoked' }).eq('id', inviteId);
  if (error) throw error;
}

export async function updateOrgMemberRole(orgId: string, userId: string, role: OrgRole): Promise<void> {
  const client = requireClient();
  const { error } = await client.from('org_members').update({ role }).eq('org_id', orgId).eq('user_id', userId);
  if (error) throw error;
}

export async function removeOrgMember(orgId: string, userId: string): Promise<void> {
  const client = requireClient();
  const { error } = await client.from('org_members').delete().eq('org_id', orgId).eq('user_id', userId);
  if (error) throw error;
}

/**
 * Permanently deletes an organization. Requires the caller to be its
 * super_admin (or a platform super admin) — enforced by the
 * organizations_delete_super_admin RLS policy. Callers should first ensure
 * every other member has been removed (see removeOrgMember) — the UI only
 * surfaces this once the org has no members besides its owner.
 */
export async function deleteOrganization(orgId: string): Promise<void> {
  const client = requireClient();
  const { error } = await client.from('organizations').delete().eq('id', orgId);
  if (error) throw error;
}

/** Accepts a pending invite by token — call after signup/login when the URL has ?invite=<token>. */
export async function acceptOrgInvite(token: string): Promise<string> {
  const client = requireClient();
  const { data, error } = await client.rpc('accept_org_invite', { invite_token: token });
  if (error) throw error;
  return data as string;
}
