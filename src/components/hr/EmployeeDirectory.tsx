import React, { useState } from 'react';
import { useStore } from '../../store';
import { Button, Input, Select, Badge, Card, Modal, EmptyState } from '../shared/UI';
import type { Employee, RoleId } from '../../types';
import { inviteEmployeeToScopgard } from '../../lib/supabase/inviteService';

const ROLE_OPTIONS: { value: RoleId; label: string }[] = [
  { value: 'admin', label: 'Admin / PM' },
  { value: 'senior_estimator', label: 'Senior Estimator' },
  { value: 'estimator', label: 'Estimator' },
  { value: 'accountant', label: 'Accountant' },
  { value: 'procurement', label: 'Procurement' },
  { value: 'hse', label: 'HSE Officer' },
  { value: 'viewer', label: 'Viewer' },
  { value: 'field_tracker', label: 'Field Tracker' },
  { value: 'field_operator', label: 'Field Operator' },
  { value: 'field_supervisor', label: 'Field Supervisor' },
  { value: 'quality_inspector', label: 'Quality Inspector' },
  { value: 'risk_manager', label: 'Risk Manager' },
  { value: 'inventory_manager', label: 'Inventory Manager' },
];

const STATUS_COLOR: Record<Employee['status'], string> = {
  active: 'green', on_leave: 'amber', suspended: 'orange', terminated: 'red',
};

const blankEmployee = (): Omit<Employee, 'id' | 'createdAt'> => ({
  name: '', email: '', phone: '', jobTitle: '', department: '', roleId: 'field_operator',
  employmentType: 'full_time', status: 'active', hireDate: new Date().toISOString().slice(0, 10),
  siteLocation: '', avatar: '',
});

export const EmployeeDirectory: React.FC = () => {
  const { employees, roles, designations, addEmployee, updateEmployee, removeEmployee, can, currentUser, isCloudMode, logEvent, hydrateHRFromCloud } = useStore();
  const [query, setQuery] = useState('');
  const [modalOpen, setModalOpen] = useState(false);
  const [editingId, setEditingId] = useState<string | null>(null);
  const [form, setForm] = useState<Omit<Employee, 'id' | 'createdAt'>>(blankEmployee());
  const [inviteStatus, setInviteStatus] = useState<Record<string, { loading: boolean; message?: string; kind?: 'success' | 'error' }>>({});

  const canManage = can('manageHR');
  const canViewAll = can('viewHR') || canManage;
  const cloud = isCloudMode();
  const approvedTitles = designations.filter(d => d.status === 'approved').map(d => d.title);
  const supervisorOptions = [
    { value: '', label: 'No manager (top level)' },
    ...employees
      .filter(e => e.status !== 'terminated' && e.id !== editingId)
      .map(e => ({ value: e.id, label: `${e.name} — ${e.jobTitle || roles[e.roleId]?.label || e.roleId}` })),
  ];

  const invite = async (e: Employee) => {
    setInviteStatus(s => ({ ...s, [e.id]: { loading: true } }));
    const result = await inviteEmployeeToScopgard(e.id, e.email, e.name);
    if (result.ok) {
      const msg = result.action === 'linked'
        ? `Linked to an existing Scopgard account.`
        : `Invite email sent to ${e.email}.`;
      setInviteStatus(s => ({ ...s, [e.id]: { loading: false, message: msg, kind: 'success' } }));
      logEvent('employee_invited', { employeeId: e.id, action: result.action });
      // The employees row itself (user_id) only changes once the invite is
      // accepted (or immediately for the "linked" case, via the Edge
      // Function's own service-role update) — re-hydrate so the directory
      // reflects a "linked" outcome right away instead of waiting for the
      // next full page load.
      await hydrateHRFromCloud();
    } else {
      setInviteStatus(s => ({ ...s, [e.id]: { loading: false, message: result.error, kind: 'error' } }));
    }
  };

  const visible = canViewAll
    ? employees
    : employees.filter(e => e.userId === currentUser?.id);

  const filtered = visible.filter(e =>
    !query || `${e.name} ${e.email} ${e.jobTitle} ${e.department}`.toLowerCase().includes(query.toLowerCase())
  );

  const openAdd = () => { setEditingId(null); setForm(blankEmployee()); setModalOpen(true); };
  const openEdit = (e: Employee) => {
    setEditingId(e.id);
    setForm({ ...e });
    setModalOpen(true);
  };

  const save = () => {
    const avatar = form.name.split(' ').map(p => p[0]).join('').slice(0, 2).toUpperCase() || 'EE';
    if (editingId) updateEmployee(editingId, { ...form, avatar });
    else addEmployee({ ...form, avatar });
    setModalOpen(false);
  };

  return (
    <div className="p-4 space-y-4">
      <div className="flex items-center justify-between gap-3 flex-wrap">
        <div className="flex items-center gap-2 flex-1 min-w-[200px]">
          <Input placeholder="Search name, email, title, department…" value={query} onChange={e => setQuery(e.target.value)} />
        </div>
        {canManage && <Button variant="primary" size="sm" onClick={openAdd}>+ Add Employee</Button>}
      </div>

      {!canViewAll && (
        <p className="text-xs text-gray-400">You're viewing your own employee record. Ask an admin or supervisor for directory access.</p>
      )}

      {filtered.length === 0 ? (
        <EmptyState title="No employees found" description="Try a different search, or add your first employee record." />
      ) : (
        <div className="grid grid-cols-1 md:grid-cols-2 xl:grid-cols-3 gap-3">
          {filtered.map(e => (
            <Card key={e.id} className="border border-gray-100 bg-white">
              <div className="flex items-start gap-3">
                <div className="w-10 h-10 rounded-xl bg-navy-50 text-navy-700 flex items-center justify-center text-sm font-bold flex-shrink-0">{e.avatar}</div>
                <div className="min-w-0 flex-1">
                  <p className="text-sm font-semibold text-gray-800 truncate">{e.name}</p>
                  <p className="text-xs text-gray-400 truncate">{e.jobTitle || roles[e.roleId]?.label}</p>
                  <p className="text-xs text-gray-400 truncate">{e.email}</p>
                  {e.supervisorId && (
                    <p className="text-xs text-gray-300 truncate">
                      Reports to {employees.find(m => m.id === e.supervisorId)?.name ?? '—'}
                    </p>
                  )}
                </div>
                <Badge color={STATUS_COLOR[e.status]}>{e.status.replace('_', ' ')}</Badge>
              </div>
              <div className="mt-3 flex items-center justify-between">
                <Badge color={roles[e.roleId]?.color ?? 'gray'}>{roles[e.roleId]?.label ?? e.roleId}</Badge>
                <span className="text-xs text-gray-400">{e.siteLocation}</span>
              </div>
              {canManage && cloud && (
                <div className="mt-2">
                  {e.userId ? (
                    <Badge color="green">Has login access</Badge>
                  ) : (
                    <div className="flex items-center gap-2">
                      <Button size="xs" variant="secondary" disabled={inviteStatus[e.id]?.loading} onClick={() => invite(e)}>
                        {inviteStatus[e.id]?.loading ? 'Sending…' : 'Invite to Scopgard'}
                      </Button>
                    </div>
                  )}
                  {inviteStatus[e.id]?.message && (
                    <p className={`text-xs mt-1 ${inviteStatus[e.id]?.kind === 'error' ? 'text-red-600' : 'text-teal-600'}`}>
                      {inviteStatus[e.id]?.message}
                    </p>
                  )}
                </div>
              )}
              {canManage && (
                <div className="mt-3 flex gap-2">
                  <Button size="xs" variant="ghost" onClick={() => openEdit(e)}>Edit</Button>
                  <Button size="xs" variant="ghost" className="text-red-600" onClick={() => removeEmployee(e.id)}>Remove</Button>
                </div>
              )}
            </Card>
          ))}
        </div>
      )}

      <Modal open={modalOpen} onClose={() => setModalOpen(false)} title={editingId ? 'Edit Employee' : 'Add Employee'}
        footer={<>
          <Button variant="secondary" onClick={() => setModalOpen(false)}>Cancel</Button>
          <Button variant="primary" onClick={save} disabled={!form.name || !form.email}>Save</Button>
        </>}>
        <div className="grid grid-cols-2 gap-3">
          <Input label="Full name" value={form.name} onChange={e => setForm(f => ({ ...f, name: e.target.value }))} />
          <Input label="Email" type="email" value={form.email} onChange={e => setForm(f => ({ ...f, email: e.target.value }))} />
          <Input label="Phone" value={form.phone} onChange={e => setForm(f => ({ ...f, phone: e.target.value }))} />
          <Input label="Job title" value={form.jobTitle} onChange={e => setForm(f => ({ ...f, jobTitle: e.target.value }))}
            list="designation-suggestions" hint={approvedTitles.length ? 'Pick an approved designation, or type a new one (Designations tab)' : undefined} />
          <datalist id="designation-suggestions">
            {approvedTitles.map(t => <option key={t} value={t} />)}
          </datalist>
          <Input label="Department" value={form.department} onChange={e => setForm(f => ({ ...f, department: e.target.value }))} />
          <Select label="Role" value={form.roleId} options={ROLE_OPTIONS} onChange={e => setForm(f => ({ ...f, roleId: e.target.value as RoleId }))} />
          <Select label="Reports to" value={form.supervisorId ?? ''} options={supervisorOptions}
            onChange={e => setForm(f => ({ ...f, supervisorId: e.target.value || undefined }))} />
          <Select label="Employment type" value={form.employmentType} options={[
            { value: 'full_time', label: 'Full-time' }, { value: 'contract', label: 'Contract' }, { value: 'temporary', label: 'Temporary' },
          ]} onChange={e => setForm(f => ({ ...f, employmentType: e.target.value as Employee['employmentType'] }))} />
          <Select label="Status" value={form.status} options={[
            { value: 'active', label: 'Active' }, { value: 'on_leave', label: 'On leave' },
            { value: 'suspended', label: 'Suspended' }, { value: 'terminated', label: 'Terminated' },
          ]} onChange={e => setForm(f => ({ ...f, status: e.target.value as Employee['status'] }))} />
          <Input label="Hire date" type="date" value={form.hireDate} onChange={e => setForm(f => ({ ...f, hireDate: e.target.value }))} />
          <Input label="Site location" value={form.siteLocation} onChange={e => setForm(f => ({ ...f, siteLocation: e.target.value }))} />
        </div>
      </Modal>
    </div>
  );
};
