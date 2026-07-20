import React, { useState } from 'react';
import { useStore } from '../../store';
import { Button, Input, Select, Badge, Card, Modal, EmptyState } from '../shared/UI';
import type { Certification, CertificationStatus, CertificationCategory, RoleId } from '../../types';
import { deriveCertificationStatus } from '../../utils/complianceEngine';

const STATUS_COLOR: Record<CertificationStatus, string> = {
  valid: 'green', expiring_soon: 'amber', expired: 'red',
};

const CATEGORY_OPTIONS: { value: CertificationCategory; label: string }[] = [
  { value: 'NACE', label: 'NACE' }, { value: 'NDT', label: 'NDT' },
  { value: 'welding', label: 'Welding' }, { value: 'rigging', label: 'Rigging' },
  { value: 'ISO', label: 'ISO' }, { value: 'HSE', label: 'HSE' }, { value: 'other', label: 'Other' },
];

const ALL_ROLES: { value: RoleId; label: string }[] = [
  { value: 'field_operator', label: 'Field Operator' }, { value: 'field_supervisor', label: 'Field Supervisor' },
  { value: 'quality_inspector', label: 'Quality Inspector' }, { value: 'risk_manager', label: 'Risk Manager' },
  { value: 'inventory_manager', label: 'Inventory Manager' }, { value: 'senior_estimator', label: 'Senior Estimator' },
  { value: 'estimator', label: 'Estimator' }, { value: 'hse', label: 'HSE Officer' }, { value: 'admin', label: 'Admin / PM' },
];

const deriveStatus = deriveCertificationStatus;

const blankCert = (): Omit<Certification, 'id' | 'status'> => ({
  employeeId: '', name: '', category: 'other', issuingBody: '', certificateNumber: '',
  issueDate: new Date().toISOString().slice(0, 10), expiryDate: null,
});

const blankTemplate = (): Omit<Certification, 'id' | 'status'> => ({
  employeeId: null, name: '', category: 'other', issuingBody: '', certificateNumber: '',
  issueDate: '', expiryDate: null, requiredForRoles: [],
});

export const SkillsCertifications: React.FC = () => {
  const { certifications, employees, currentUser, addCertification, updateCertification, deleteCertification, can } = useStore();
  const [modalOpen, setModalOpen] = useState(false);
  const [templateModalOpen, setTemplateModalOpen] = useState(false);
  const [editingId, setEditingId] = useState<string | null>(null);
  const [form, setForm] = useState<Omit<Certification, 'id' | 'status'>>(blankCert());
  const [templateForm, setTemplateForm] = useState<Omit<Certification, 'id' | 'status'>>(blankTemplate());
  const [filter, setFilter] = useState<'all' | CertificationStatus>('all');

  const canManage = can('manageCertifications');
  const myEmployee = employees.find(e => e.userId === currentUser?.id);

  const instances = certifications.filter(c => c.employeeId !== null);
  const templates = certifications.filter(c => c.employeeId === null);

  const visible = canManage ? instances : instances.filter(c => c.employeeId === myEmployee?.id);
  // Filter/display use the live-derived status, not the stored `status` column,
  // which is only refreshed server-side once a day — see deriveCertificationStatus.
  const filtered = filter === 'all' ? visible : visible.filter(c => deriveCertificationStatus(c.expiryDate) === filter);
  const nameOf = (id: string | null) => employees.find(e => e.id === id)?.name ?? 'Unknown';

  const openAdd = () => { setEditingId(null); setForm(blankCert()); setModalOpen(true); };
  const openEdit = (c: Certification) => { setEditingId(c.id); setForm({ ...c }); setModalOpen(true); };

  const save = () => {
    const status = deriveStatus(form.expiryDate);
    if (editingId) updateCertification(editingId, { ...form, status });
    else addCertification({ ...form, status });
    setModalOpen(false);
  };

  const saveTemplate = () => {
    addCertification({ ...templateForm, status: 'valid' });
    setTemplateModalOpen(false);
    setTemplateForm(blankTemplate());
  };

  const toggleTemplateRole = (role: RoleId) => {
    setTemplateForm(f => ({
      ...f,
      requiredForRoles: f.requiredForRoles?.includes(role)
        ? f.requiredForRoles.filter(r => r !== role)
        : [...(f.requiredForRoles ?? []), role],
    }));
  };

  return (
    <div className="p-4 space-y-5">
      {/* Requirement templates — what's mandatory per role */}
      {canManage && (
        <div>
          <div className="flex items-center justify-between mb-2">
            <div>
              <p className="text-sm font-semibold text-gray-700">Role Requirements</p>
              <p className="text-xs text-gray-400">Certifications mandatory for a role — drives the Compliance Dashboard.</p>
            </div>
            <Button size="sm" variant="secondary" onClick={() => setTemplateModalOpen(true)}>+ New Requirement</Button>
          </div>
          {templates.length === 0 ? (
            <p className="text-xs text-gray-300">No role requirements defined yet.</p>
          ) : (
            <div className="flex flex-wrap gap-2">
              {templates.map(t => (
                <Card key={t.id} noPad className="border border-gray-100 bg-gray-50 p-2.5">
                  <div className="flex items-center gap-2">
                    <Badge color="indigo">{t.category}</Badge>
                    <p className="text-xs font-semibold text-gray-700">{t.name}</p>
                  </div>
                  <div className="flex flex-wrap gap-1 mt-1.5">
                    {t.requiredForRoles?.map(r => <Badge key={r} color="gray">{r.replace('_', ' ')}</Badge>)}
                  </div>
                  <button onClick={() => deleteCertification(t.id)} className="text-xs text-red-500 mt-1.5 hover:underline">Remove</button>
                </Card>
              ))}
            </div>
          )}
        </div>
      )}

      {/* Employee certifications */}
      <div className="flex items-center justify-between gap-3 flex-wrap">
        <div className="flex gap-1.5">
          {(['all', 'valid', 'expiring_soon', 'expired'] as const).map(f => (
            <button key={f} onClick={() => setFilter(f)}
              className={`text-xs font-medium px-2.5 py-1 rounded-full border ${filter === f ? 'bg-navy-700 text-white border-navy-700' : 'bg-white text-gray-500 border-gray-200 hover:bg-gray-50'}`}>
              {f === 'all' ? 'All' : f.replace('_', ' ')}
            </button>
          ))}
        </div>
        {canManage && <Button variant="primary" size="sm" onClick={openAdd}>+ Add Certification</Button>}
      </div>

      {filtered.length === 0 ? (
        <EmptyState title="No certifications" description="Track NACE, NEBOSH, IRATA, and other trade certifications with expiry alerts here." />
      ) : (
        <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
          {filtered.map(c => (
            <Card key={c.id} className="border border-gray-100 bg-white">
              <div className="flex items-center justify-between">
                <p className="text-sm font-semibold text-gray-800">{c.name}</p>
                <div className="flex items-center gap-1.5">
                  <Badge color="indigo">{c.category}</Badge>
                  <Badge color={STATUS_COLOR[deriveCertificationStatus(c.expiryDate)]}>{deriveCertificationStatus(c.expiryDate).replace('_', ' ')}</Badge>
                </div>
              </div>
              <p className="text-xs text-gray-400 mt-1">{nameOf(c.employeeId)} · {c.issuingBody}</p>
              <p className="text-xs text-gray-400">Cert #{c.certificateNumber} · Issued {c.issueDate}{c.expiryDate ? ` · Expires ${c.expiryDate}` : ' · No expiry'}</p>
              {canManage && (
                <div className="mt-3 flex gap-2">
                  <Button size="xs" variant="ghost" onClick={() => openEdit(c)}>Edit</Button>
                  <Button size="xs" variant="ghost" className="text-red-600" onClick={() => deleteCertification(c.id)}>Delete</Button>
                </div>
              )}
            </Card>
          ))}
        </div>
      )}

      {/* Add/edit employee certification */}
      <Modal open={modalOpen} onClose={() => setModalOpen(false)} title={editingId ? 'Edit Certification' : 'Add Certification'}
        footer={<>
          <Button variant="secondary" onClick={() => setModalOpen(false)}>Cancel</Button>
          <Button variant="primary" onClick={save} disabled={!form.employeeId || !form.name}>Save</Button>
        </>}>
        <div className="grid grid-cols-2 gap-3">
          <Select label="Employee" value={form.employeeId ?? ''}
            options={[{ value: '', label: 'Select employee…' }, ...employees.map(e => ({ value: e.id, label: e.name }))]}
            onChange={e => setForm(f => ({ ...f, employeeId: e.target.value }))} />
          <Select label="Category" value={form.category} options={CATEGORY_OPTIONS}
            onChange={e => setForm(f => ({ ...f, category: e.target.value as CertificationCategory }))} />
          <Input label="Certification name" value={form.name} onChange={e => setForm(f => ({ ...f, name: e.target.value }))} />
          <Input label="Issuing body" value={form.issuingBody} onChange={e => setForm(f => ({ ...f, issuingBody: e.target.value }))} />
          <Input label="Certificate number" value={form.certificateNumber} onChange={e => setForm(f => ({ ...f, certificateNumber: e.target.value }))} />
          <Input label="Issue date" type="date" value={form.issueDate} onChange={e => setForm(f => ({ ...f, issueDate: e.target.value }))} />
          <Input label="Expiry date (blank = never)" type="date" value={form.expiryDate ?? ''} onChange={e => setForm(f => ({ ...f, expiryDate: e.target.value || null }))} />
        </div>
      </Modal>

      {/* New role requirement template */}
      <Modal open={templateModalOpen} onClose={() => setTemplateModalOpen(false)} title="New Role Requirement"
        footer={<>
          <Button variant="secondary" onClick={() => setTemplateModalOpen(false)}>Cancel</Button>
          <Button variant="primary" onClick={saveTemplate} disabled={!templateForm.name || !templateForm.requiredForRoles?.length}>Save</Button>
        </>}>
        <div className="space-y-3">
          <Input label="Certification name" value={templateForm.name} placeholder="e.g. NACE CIP Level 2"
            onChange={e => setTemplateForm(f => ({ ...f, name: e.target.value }))} />
          <Select label="Category" value={templateForm.category} options={CATEGORY_OPTIONS}
            onChange={e => setTemplateForm(f => ({ ...f, category: e.target.value as CertificationCategory }))} />
          <div>
            <label className="text-xs font-medium text-gray-600 uppercase tracking-wide">Required for roles</label>
            <div className="mt-1 max-h-40 overflow-y-auto border border-gray-200 rounded-lg divide-y divide-gray-100">
              {ALL_ROLES.map(r => (
                <label key={r.value} className="flex items-center gap-2 px-3 py-2 text-sm cursor-pointer hover:bg-gray-50">
                  <input type="checkbox" checked={templateForm.requiredForRoles?.includes(r.value) ?? false} onChange={() => toggleTemplateRole(r.value)} />
                  {r.label}
                </label>
              ))}
            </div>
          </div>
        </div>
      </Modal>
    </div>
  );
};
