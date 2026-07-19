import React, { useEffect, useState, useCallback } from 'react';
import { Building2, Plus, UserPlus, Trash2, Shield, Crown, X } from 'lucide-react';
import { isCloudConfigured } from '../../lib/supabase/client';
import {
  listMyOrganizations, createOrganization, listOrgMembers, listOrgInvites,
  inviteToOrg, revokeOrgInvite, updateOrgMemberRole, removeOrgMember,
  type OrgMembership, type OrgMember, type OrgInvite, type OrgRole,
} from '../../lib/supabase/orgService';
import { useStore } from '../../store';
import { Button, Input, Select, Badge, Card, EmptyState } from '../shared/UI';

const ROLE_BADGE: Record<OrgRole, { label: string; color: string; icon: React.ReactNode }> = {
  super_admin: { label: 'Super Admin', color: 'purple', icon: <Crown className="w-3 h-3" /> },
  admin:       { label: 'Admin',       color: 'blue',   icon: <Shield className="w-3 h-3" /> },
  member:      { label: 'Member',      color: 'gray',   icon: null },
};

export const OrganizationsPanel: React.FC = () => {
  const { currentUser } = useStore();
  const cloud = isCloudConfigured();
  const [orgs, setOrgs] = useState<OrgMembership[]>([]);
  const [activeOrgId, setActiveOrgId] = useState<string | null>(null);
  const [members, setMembers] = useState<OrgMember[]>([]);
  const [invites, setInvites] = useState<OrgInvite[]>([]);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [newOrgName, setNewOrgName] = useState('');
  const [creating, setCreating] = useState(false);
  const [inviteEmail, setInviteEmail] = useState('');
  const [inviteRole, setInviteRole] = useState<OrgRole>('member');
  const [inviting, setInviting] = useState(false);

  const activeOrg = orgs.find(o => o.id === activeOrgId) ?? null;
  const canManage = activeOrg && (activeOrg.my_role === 'admin' || activeOrg.my_role === 'super_admin');

  const refreshOrgs = useCallback(async () => {
    setLoading(true); setError(null);
    try {
      const list = await listMyOrganizations();
      setOrgs(list);
      setActiveOrgId(prev => prev && list.some(o => o.id === prev) ? prev : (list[0]?.id ?? null));
    } catch (e: any) {
      setError(e.message ?? 'Failed to load organizations.');
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => { if (cloud) refreshOrgs(); }, [cloud, refreshOrgs]);

  const refreshOrgDetail = useCallback(async (orgId: string) => {
    try {
      const [m, i] = await Promise.all([listOrgMembers(orgId), listOrgInvites(orgId)]);
      setMembers(m);
      setInvites(i.filter(inv => inv.status === 'pending'));
    } catch (e: any) {
      setError(e.message ?? 'Failed to load organization members.');
    }
  }, []);

  useEffect(() => { if (activeOrgId) refreshOrgDetail(activeOrgId); else { setMembers([]); setInvites([]); } }, [activeOrgId, refreshOrgDetail]);

  if (!cloud) {
    return (
      <div className="p-4">
        <EmptyState
          icon={<Building2 className="w-6 h-6" />}
          title="Organizations need cloud mode"
          description="Set VITE_SUPABASE_URL and VITE_SUPABASE_ANON_KEY to create or join an organization and invite teammates."
        />
      </div>
    );
  }

  const handleCreate = async () => {
    if (!newOrgName.trim()) return;
    setCreating(true); setError(null);
    try {
      await createOrganization(newOrgName.trim());
      setNewOrgName('');
      await refreshOrgs();
    } catch (e: any) {
      setError(e.message ?? 'Failed to create organization.');
    } finally {
      setCreating(false);
    }
  };

  const handleInvite = async () => {
    if (!activeOrgId || !inviteEmail.trim()) return;
    setInviting(true); setError(null);
    try {
      await inviteToOrg(activeOrgId, inviteEmail.trim(), inviteRole);
      setInviteEmail('');
      await refreshOrgDetail(activeOrgId);
    } catch (e: any) {
      setError(e.message ?? 'Failed to send invite.');
    } finally {
      setInviting(false);
    }
  };

  return (
    <div className="p-4 space-y-4 max-w-3xl">
      {error && (
        <div className="bg-red-50 border border-red-200 text-red-700 text-xs rounded-lg px-3 py-2 flex items-center justify-between">
          {error}
          <button onClick={() => setError(null)}><X className="w-3.5 h-3.5" /></button>
        </div>
      )}

      {/* Org switcher + create */}
      <Card>
        <div className="flex items-center justify-between mb-3">
          <h3 className="text-sm font-bold text-gray-800 flex items-center gap-2"><Building2 className="w-4 h-4" /> Your Organizations</h3>
        </div>
        {loading && orgs.length === 0 ? (
          <p className="text-xs text-gray-400">Loading…</p>
        ) : orgs.length === 0 ? (
          <p className="text-xs text-gray-400 mb-3">You're not a member of any organization yet.</p>
        ) : (
          <div className="flex flex-wrap gap-2 mb-3">
            {orgs.map(o => (
              <button
                key={o.id}
                onClick={() => setActiveOrgId(o.id)}
                className={`flex items-center gap-1.5 text-xs font-medium px-3 py-1.5 rounded-full border transition-colors
                  ${activeOrgId === o.id ? 'bg-navy-700 text-white border-navy-700' : 'bg-white text-gray-600 border-gray-200 hover:border-gray-300'}`}
              >
                {o.name}
                <Badge color={ROLE_BADGE[o.my_role].color}>{ROLE_BADGE[o.my_role].label}</Badge>
              </button>
            ))}
          </div>
        )}
        <div className="flex items-end gap-2 pt-2 border-t border-gray-100">
          <div className="flex-1">
            <Input label="New organization name" placeholder="Acme Coatings Ltd" value={newOrgName}
              onChange={e => setNewOrgName(e.target.value)} />
          </div>
          <Button onClick={handleCreate} disabled={creating || !newOrgName.trim()}>
            <Plus className="w-3.5 h-3.5" /> Create
          </Button>
        </div>
      </Card>

      {/* Active org detail */}
      {activeOrg && (
        <Card>
          <div className="flex items-center justify-between mb-3">
            <h3 className="text-sm font-bold text-gray-800">{activeOrg.name} — Members</h3>
            <Badge color="gray">{activeOrg.subscription_tier}</Badge>
          </div>

          <div className="divide-y divide-gray-100">
            {members.map(m => (
              <div key={m.user_id} className="flex items-center justify-between py-2 text-xs">
                <div>
                  <p className="font-medium text-gray-800">{m.profile?.full_name || m.profile?.email || m.user_id}</p>
                  {m.profile?.full_name && <p className="text-gray-400">{m.profile.email}</p>}
                </div>
                <div className="flex items-center gap-2">
                  {canManage && m.user_id !== currentUser?.authUserId ? (
                    <>
                      <Select
                        value={m.role}
                        onChange={e => updateOrgMemberRole(activeOrg.id, m.user_id, e.target.value as OrgRole).then(() => refreshOrgDetail(activeOrg.id))}
                        options={[{ value: 'member', label: 'Member' }, { value: 'admin', label: 'Admin' }, { value: 'super_admin', label: 'Super Admin' }]}
                      />
                      <button
                        onClick={() => removeOrgMember(activeOrg.id, m.user_id).then(() => refreshOrgDetail(activeOrg.id))}
                        className="text-gray-400 hover:text-red-500 p-1"
                        title="Remove from organization"
                      >
                        <Trash2 className="w-3.5 h-3.5" />
                      </button>
                    </>
                  ) : (
                    <Badge color={ROLE_BADGE[m.role].color}>{ROLE_BADGE[m.role].icon}{ROLE_BADGE[m.role].label}</Badge>
                  )}
                </div>
              </div>
            ))}
          </div>

          {canManage && (
            <div className="mt-4 pt-3 border-t border-gray-100">
              <p className="text-xs font-semibold text-gray-600 mb-2 flex items-center gap-1.5"><UserPlus className="w-3.5 h-3.5" /> Invite someone</p>
              <div className="flex items-end gap-2">
                <div className="flex-1">
                  <Input placeholder="teammate@company.com" value={inviteEmail} onChange={e => setInviteEmail(e.target.value)} />
                </div>
                <Select value={inviteRole} onChange={e => setInviteRole(e.target.value as OrgRole)}
                  options={[{ value: 'member', label: 'Member' }, { value: 'admin', label: 'Admin' }]} />
                <Button onClick={handleInvite} disabled={inviting || !inviteEmail.trim()}>Invite</Button>
              </div>
              {invites.length > 0 && (
                <div className="mt-3 space-y-1.5">
                  {invites.map(inv => (
                    <div key={inv.id} className="flex items-center justify-between text-xs bg-gray-50 rounded-lg px-3 py-1.5">
                      <span className="text-gray-600">{inv.email} <span className="text-gray-400">· {ROLE_BADGE[inv.role].label} · pending</span></span>
                      <button onClick={() => revokeOrgInvite(inv.id).then(() => refreshOrgDetail(activeOrg.id))} className="text-gray-400 hover:text-red-500">
                        <X className="w-3.5 h-3.5" />
                      </button>
                    </div>
                  ))}
                </div>
              )}
              <p className="text-[11px] text-gray-400 mt-2">
                This creates a pending invite immediately. Deploy the <code>invite-org-member</code> edge
                function (see README_CLOUD.md) to also email it — until then, share the acceptance link manually.
              </p>
            </div>
          )}
        </Card>
      )}
    </div>
  );
};
