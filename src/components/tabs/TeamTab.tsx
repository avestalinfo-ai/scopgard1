import React, { useState } from 'react';
import { useStore } from '../../store';
import { Card, Button, Badge, Modal, Input, Select, Toggle, SectionHeader } from '../shared/UI';
import type { RoleId, PermissionKey, User } from '../../types';

const ROLE_COLOR: Record<RoleId, string> = {
  admin: 'blue', senior_estimator: 'teal', estimator: 'teal', accountant: 'purple',
  procurement: 'indigo', hse: 'green', viewer: 'gray', field_tracker: 'orange',
  field_operator: 'amber', field_supervisor: 'orange', quality_inspector: 'cyan',
  risk_manager: 'red', inventory_manager: 'lime',
};

const PERMISSION_LABELS: Record<PermissionKey, string> = {
  editCalculations: 'Edit Calculations',
  editPricesOnly: 'Edit Prices Only',
  applyMarkup: 'Apply Markup / Tax',
  manageTeam: 'Manage Team',
  viewProjectLibrary: 'View Project Library',
  editProjectLibrary: 'Edit Project Library',
  viewMaterialCosts: 'View Material Costs',
  prominentMaterialCosts: 'Prominent Material Cost View',
  exportPDF: 'Export PDF',
  exportJSON: 'Export JSON',
  defineScope: 'Define Scope',
  viewScope: 'View Scope',
  useWhatIfSliders: 'Use What-If Sliders',
  viewSnapshots: 'View Snapshots',
  manageSnapshots: 'Manage Snapshots',
  viewInvoice: 'View Invoice',
  editCompanyProfile: 'Edit Company Profile',
  viewMarketBenchmark: 'View Market Benchmark',
  viewTeam: 'View Team',
  addRemoveUsers: 'Add / Remove Users',
  logDailyProgress: 'Log Daily Progress',
  viewEVM: 'View EVM / S-Curve Dashboard',
  editProductionTargets: 'Edit Production Targets',
  dropFieldNotes: 'Drop Field Notes',
  viewWonQuotation: 'View Won Quotation',
  importExcel: 'Import Excel Data',
  manageHR: 'Manage HR (Directory, Leave, Certs)',
  viewHR: 'View HR Directory',
  requestLeave: 'Request Leave',
  approveLeave: 'Approve / Reject Leave',
  manageCertifications: 'Manage Certifications',
  signOff: 'Apply Digital Sign-off',
  reviewSignOffs: 'Review / Countersign Sign-offs',
  manageInventory: 'Manage Inventory',
  manageQualityChecks: 'Manage Quality Checks',
  manageRisk: 'Manage Risk Register',
  viewDashboard: 'View Cloud Project Dashboard',
  manageDesignations: 'Propose Designations',
  approveDesignations: 'Approve/Reject Designations',
  viewAuditLog: 'View Activity Log',
  exportAuditLog: 'Export Activity Log',
};

const PERMISSION_GROUPS: { label: string; perms: PermissionKey[] }[] = [
  { label: 'Calculations & Scope', perms: ['editCalculations', 'editPricesOnly', 'defineScope', 'viewScope', 'useWhatIfSliders'] },
  { label: 'Project & Library', perms: ['viewProjectLibrary', 'editProjectLibrary', 'viewSnapshots', 'manageSnapshots'] },
  { label: 'Costs & Financials', perms: ['viewMaterialCosts', 'prominentMaterialCosts', 'viewInvoice', 'viewMarketBenchmark', 'applyMarkup', 'viewWonQuotation'] },
  { label: 'Field Tracking & EVM', perms: ['logDailyProgress', 'viewEVM', 'editProductionTargets', 'dropFieldNotes'] },
  { label: 'Export & Import', perms: ['exportPDF', 'exportJSON', 'importExcel'] },
  { label: 'Team & Administration', perms: ['viewTeam', 'manageTeam', 'addRemoveUsers', 'editCompanyProfile'] },
  { label: 'Audit & Activity', perms: ['viewAuditLog', 'exportAuditLog'] },
];

const ROLE_OPTIONS = [
  { value: 'admin', label: 'Admin / PM' },
  { value: 'senior_estimator', label: 'Senior Estimator' },
  { value: 'estimator', label: 'Estimator' },
  { value: 'accountant', label: 'Accountant' },
  { value: 'procurement', label: 'Procurement' },
  { value: 'hse', label: 'HSE Officer' },
  { value: 'viewer', label: 'Viewer' },
  { value: 'field_tracker', label: 'Field Tracker' },
];

export const TeamTab: React.FC = () => {
  const { users, roles, currentUser, can, updateRolePermission, updateRoleLabel, addUser, updateUser, removeUser, changeUserRole } = useStore();

  const isAdmin = can('manageTeam');
  const canAddRemove = can('addRemoveUsers');

  // User modal
  const [userModal, setUserModal] = useState(false);
  const [editUser, setEditUser] = useState<User | null>(null);
  const [userForm, setUserForm] = useState<{ name: string; email: string; roleId: RoleId; isActive: boolean }>({ name: '', email: '', roleId: 'estimator', isActive: true });

  // Role label edit modal
  const [roleLabelModal, setRoleLabelModal] = useState(false);
  const [editRoleId, setEditRoleId] = useState<RoleId | null>(null);
  const [roleLabelForm, setRoleLabelForm] = useState({ label: '', description: '' });

  // Selected role for permission matrix
  const [selectedRole, setSelectedRole] = useState<RoleId>('senior_estimator');

  const [confirmRemove, setConfirmRemove] = useState<string | null>(null);

  const openAddUser = () => {
    setEditUser(null);
    setUserForm({ name: '', email: '', roleId: 'estimator', isActive: true });
    setUserModal(true);
  };
  const openEditUser = (u: User) => {
    setEditUser(u);
    setUserForm({ name: u.name, email: u.email, roleId: u.roleId, isActive: u.isActive });
    setUserModal(true);
  };
  const saveUser = () => {
    if (editUser) {
      updateUser(editUser.id, { name: userForm.name, email: userForm.email, isActive: userForm.isActive });
      changeUserRole(editUser.id, userForm.roleId);
    } else {
      addUser({ name: userForm.name, email: userForm.email, roleId: userForm.roleId, avatar: userForm.name.split(' ').map(n => n[0]).join('').slice(0, 2).toUpperCase(), isActive: userForm.isActive });
    }
    setUserModal(false);
  };

  const openEditRoleLabel = (roleId: RoleId) => {
    setEditRoleId(roleId);
    setRoleLabelForm({ label: roles[roleId].label, description: roles[roleId].description });
    setRoleLabelModal(true);
  };
  const saveRoleLabel = () => {
    if (editRoleId) updateRoleLabel(editRoleId, roleLabelForm.label, roleLabelForm.description);
    setRoleLabelModal(false);
  };

  const selectedRoleData = roles[selectedRole];

  return (
    <div className="p-4 space-y-5 h-full overflow-y-auto">
      {/* Access guard */}
      {!can('viewTeam') && (
        <Card>
          <div className="py-8 text-center">
            <svg className="w-12 h-12 text-gray-300 mx-auto mb-3" fill="none" viewBox="0 0 24 24" stroke="currentColor"><path strokeLinecap="round" strokeLinejoin="round" strokeWidth={1} d="M12 15v2m-6 4h12a2 2 0 002-2v-6a2 2 0 00-2-2H6a2 2 0 00-2 2v6a2 2 0 002 2zm10-10V7a4 4 0 00-8 0v4h8z" /></svg>
            <p className="text-sm font-medium text-gray-500">You don't have access to team management.</p>
          </div>
        </Card>
      )}

      {can('viewTeam') && (
        <>
          {/* Team members list */}
          <Card noPad>
            <div className="px-4 pt-4 pb-2">
              <SectionHeader
                title="Team Members"
                subtitle={`${users.filter(u => u.isActive).length} active · ${users.length} total`}
                icon={<svg className="w-4 h-4" fill="none" viewBox="0 0 24 24" stroke="currentColor"><path strokeLinecap="round" strokeLinejoin="round" strokeWidth={1.5} d="M17 20h5v-2a3 3 0 00-5.356-1.857M17 20H7m10 0v-2c0-.656-.126-1.283-.356-1.857M7 20H2v-2a3 3 0 015.356-1.857M7 20v-2c0-.656.126-1.283.356-1.857m0 0a5.002 5.002 0 019.288 0M15 7a3 3 0 11-6 0 3 3 0 016 0z" /></svg>}
                action={canAddRemove && (
                  <Button variant="primary" size="sm" onClick={openAddUser}
                    icon={<svg className="w-3.5 h-3.5" fill="none" viewBox="0 0 24 24" stroke="currentColor"><path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M12 4v16m8-8H4" /></svg>}
                  >Add Member</Button>
                )}
              />
            </div>
            <div className="divide-y divide-gray-50">
              {users.map(user => {
                const role = roles[user.roleId];
                const isCurrentUser = user.id === currentUser?.id;
                return (
                  <div key={user.id} className={`flex items-center gap-3 px-4 py-3 ${!user.isActive ? 'opacity-50' : ''} hover:bg-gray-50 transition-colors`}>
                    <div className={`w-9 h-9 rounded-xl flex items-center justify-center text-sm font-bold flex-shrink-0
                      ${isCurrentUser ? 'bg-navy-600 text-white' : 'bg-gray-100 text-gray-600'}`}>
                      {user.avatar}
                    </div>
                    <div className="flex-1 min-w-0">
                      <div className="flex items-center gap-2">
                        <p className="text-sm font-semibold text-gray-800">{user.name}</p>
                        {isCurrentUser && <Badge color="navy">You</Badge>}
                        {!user.isActive && <Badge color="gray">Inactive</Badge>}
                      </div>
                      <p className="text-xs text-gray-400">{user.email}</p>
                    </div>
                    <Badge color={ROLE_COLOR[user.roleId]}>{role?.label}</Badge>
                    {isAdmin && (
                      <div className="flex gap-1 flex-shrink-0">
                        <Button variant="ghost" size="xs" onClick={() => openEditUser(user)}>Edit</Button>
                        {canAddRemove && !isCurrentUser && (
                          <button onClick={() => setConfirmRemove(user.id)}
                            className="p-1.5 text-gray-300 hover:text-red-500 rounded-lg hover:bg-red-50 transition-colors">
                            <svg className="w-3.5 h-3.5" fill="none" viewBox="0 0 24 24" stroke="currentColor"><path strokeLinecap="round" strokeLinejoin="round" strokeWidth={1.5} d="M6 18L18 6M6 6l12 12" /></svg>
                          </button>
                        )}
                      </div>
                    )}
                  </div>
                );
              })}
            </div>
          </Card>

          {/* Permission matrix — admin only */}
          {isAdmin && (
            <Card>
              <SectionHeader
                title="Permission Matrix"
                subtitle="Configure what each role can access and edit. Changes take effect immediately."
                icon={<svg className="w-4 h-4" fill="none" viewBox="0 0 24 24" stroke="currentColor"><path strokeLinecap="round" strokeLinejoin="round" strokeWidth={1.5} d="M9 12l2 2 4-4m5.618-4.016A11.955 11.955 0 0112 2.944a11.955 11.955 0 01-8.618 3.04A12.02 12.02 0 003 9c0 5.591 3.824 10.29 9 11.622 5.176-1.332 9-6.03 9-11.622 0-1.042-.133-2.052-.382-3.016z" /></svg>}
              />

              {/* Role selector tabs */}
              <div className="flex gap-1 mb-4 flex-wrap">
                {(Object.keys(roles) as RoleId[]).map(roleId => (
                  <button
                    key={roleId}
                    onClick={() => setSelectedRole(roleId)}
                    className={`flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-xs font-medium transition-all
                      ${selectedRole === roleId
                        ? 'bg-navy-700 text-white shadow-sm'
                        : 'bg-gray-100 text-gray-600 hover:bg-gray-200'
                      }`}
                  >
                    <span className={`w-2 h-2 rounded-full bg-${ROLE_COLOR[roleId]}-400`} />
                    {roles[roleId].label}
                  </button>
                ))}
              </div>

              {selectedRoleData && (
                <div className="border border-gray-100 rounded-xl overflow-hidden">
                  {/* Role header */}
                  <div className="flex items-center justify-between px-4 py-3 bg-gray-50 border-b border-gray-100">
                    <div>
                      <p className="text-sm font-semibold text-gray-800">{selectedRoleData.label}</p>
                      <p className="text-xs text-gray-500">{selectedRoleData.description}</p>
                    </div>
                    <Button variant="ghost" size="xs" onClick={() => openEditRoleLabel(selectedRole)}
                      icon={<svg className="w-3 h-3" fill="none" viewBox="0 0 24 24" stroke="currentColor"><path strokeLinecap="round" strokeLinejoin="round" strokeWidth={1.5} d="M11 5H6a2 2 0 00-2 2v11a2 2 0 002 2h11a2 2 0 002-2v-5m-1.414-9.414a2 2 0 112.828 2.828L11.828 15H9v-2.828l8.586-8.586z" /></svg>}
                    >Edit Label</Button>
                  </div>

                  {/* Permission groups */}
                  <div className="divide-y divide-gray-50">
                    {PERMISSION_GROUPS.map(group => (
                      <div key={group.label} className="px-4 py-3">
                        <p className="text-xs font-semibold text-gray-400 uppercase tracking-wider mb-2">{group.label}</p>
                        <div className="grid sm:grid-cols-2 gap-2">
                          {group.perms.map(perm => {
                            const isEnabled = selectedRoleData.permissions[perm];
                            const isAdminPerm = selectedRole === 'admin' && (perm === 'manageTeam' || perm === 'addRemoveUsers' || perm === 'editCompanyProfile');
                            return (
                              <div key={perm} className={`flex items-center justify-between p-2.5 rounded-lg transition-colors
                                ${isEnabled ? 'bg-green-50 border border-green-100' : 'bg-gray-50 border border-gray-100'}`}>
                                <p className="text-xs text-gray-700">{PERMISSION_LABELS[perm]}</p>
                                <Toggle
                                  checked={isEnabled}
                                  onChange={v => updateRolePermission(selectedRole, perm, v)}
                                  disabled={isAdminPerm}
                                />
                              </div>
                            );
                          })}
                        </div>
                      </div>
                    ))}
                  </div>

                  {/* Users with this role */}
                  <div className="px-4 py-3 bg-gray-50 border-t border-gray-100">
                    <p className="text-xs text-gray-500 mb-1.5">Members with this role:</p>
                    <div className="flex flex-wrap gap-1.5">
                      {users.filter(u => u.roleId === selectedRole).map(u => (
                        <span key={u.id} className="flex items-center gap-1 text-xs bg-white border border-gray-200 rounded-full px-2 py-0.5 text-gray-700">
                          <span className="w-4 h-4 rounded-full bg-gray-100 flex items-center justify-center text-xs font-bold text-gray-500">{u.avatar[0]}</span>
                          {u.name.split(' ')[0]}
                        </span>
                      ))}
                      {users.filter(u => u.roleId === selectedRole).length === 0 && (
                        <span className="text-xs text-gray-400">No members with this role</span>
                      )}
                    </div>
                  </div>
                </div>
              )}
            </Card>
          )}
        </>
      )}

      {/* User modal */}
      <Modal open={userModal} onClose={() => setUserModal(false)} title={editUser ? 'Edit Team Member' : 'Add Team Member'} size="sm"
        footer={<><Button variant="ghost" onClick={() => setUserModal(false)}>Cancel</Button><Button variant="primary" onClick={saveUser}>{editUser ? 'Save Changes' : 'Add Member'}</Button></>}
      >
        <div className="space-y-3">
          <Input label="Full Name" value={userForm.name} onChange={e => setUserForm(f => ({ ...f, name: e.target.value }))} placeholder="e.g. Emeka Eze" />
          <Input label="Email" type="email" value={userForm.email} onChange={e => setUserForm(f => ({ ...f, email: e.target.value }))} placeholder="emeka@avescor.com.ng" />
          <Select label="Role" value={userForm.roleId} onChange={e => setUserForm(f => ({ ...f, roleId: e.target.value as RoleId }))} options={ROLE_OPTIONS} />
          <Toggle checked={userForm.isActive} onChange={v => setUserForm(f => ({ ...f, isActive: v }))} label="Active (can log in)" />
          {userForm.roleId && (
            <div className="p-3 bg-navy-50 rounded-xl border border-navy-100">
              <p className="text-xs font-semibold text-navy-700 mb-1">{roles[userForm.roleId as RoleId]?.label}</p>
              <p className="text-xs text-navy-500">{roles[userForm.roleId as RoleId]?.description}</p>
            </div>
          )}
        </div>
      </Modal>

      {/* Role label edit modal */}
      <Modal open={roleLabelModal} onClose={() => setRoleLabelModal(false)} title="Edit Role Label" size="sm"
        footer={<><Button variant="ghost" onClick={() => setRoleLabelModal(false)}>Cancel</Button><Button variant="primary" onClick={saveRoleLabel}>Save</Button></>}
      >
        <div className="space-y-3">
          <Input label="Role Label" value={roleLabelForm.label} onChange={e => setRoleLabelForm(f => ({ ...f, label: e.target.value }))} />
          <Input label="Description" value={roleLabelForm.description} onChange={e => setRoleLabelForm(f => ({ ...f, description: e.target.value }))} />
        </div>
      </Modal>

      {/* Confirm remove */}
      <Modal open={!!confirmRemove} onClose={() => setConfirmRemove(null)} title="Remove Team Member" size="sm"
        footer={<><Button variant="ghost" onClick={() => setConfirmRemove(null)}>Cancel</Button><Button variant="danger" onClick={() => { if (confirmRemove) removeUser(confirmRemove); setConfirmRemove(null); }}>Remove</Button></>}
      >
        <p className="text-sm text-gray-600">Are you sure you want to remove this team member? They will no longer be able to sign in.</p>
      </Modal>
    </div>
  );
};
