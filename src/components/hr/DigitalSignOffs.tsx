import React, { useState } from 'react';
import { useStore } from '../../store';
import { Button, Input, Select, Textarea, Badge, Card, Modal, EmptyState } from '../shared/UI';
import type { SignOffType } from '../../types';

const TYPE_OPTIONS: { value: SignOffType; label: string }[] = [
  { value: 'daily_progress', label: 'Daily Progress' }, { value: 'quality_inspection', label: 'Quality Inspection' },
  { value: 'safety_checklist', label: 'Safety Checklist' }, { value: 'material_receipt', label: 'Material Receipt' },
  { value: 'timesheet', label: 'Timesheet' },
];

const STATUS_COLOR: Record<string, string> = { submitted: 'amber', countersigned: 'green', flagged: 'red' };

export const DigitalSignOffs: React.FC = () => {
  const { signOffs, employees, currentUser, submitSignOff, countersignSignOff, can } = useStore();
  const [modalOpen, setModalOpen] = useState(false);
  const [form, setForm] = useState({ type: 'daily_progress' as SignOffType, title: '', description: '' });

  const myEmployee = employees.find(e => e.userId === currentUser?.id);
  const canSign = can('signOff') && !!myEmployee;
  const canReview = can('reviewSignOffs');

  const submit = () => {
    if (!myEmployee || !form.title) return;
    submitSignOff({
      type: form.type, title: form.title, description: form.description,
      signedByEmployeeId: myEmployee.id, signedByName: myEmployee.name, signedByRole: myEmployee.roleId,
    });
    setModalOpen(false);
    setForm({ type: 'daily_progress', title: '', description: '' });
  };

  return (
    <div className="p-4 space-y-4">
      <div className="flex items-center justify-between">
        <div>
          <p className="text-sm font-semibold text-gray-700">Digital Sign-offs</p>
          <p className="text-xs text-gray-400">Client-side attestations for daily progress, QA inspections, and safety checklists — not a legally-binding e-signature.</p>
        </div>
        {canSign && <Button variant="primary" size="sm" onClick={() => setModalOpen(true)}>+ New Sign-off</Button>}
      </div>

      {canReview && !myEmployee && (
        <p className="text-xs text-amber-600">Link your account to an employee record to approve requests.</p>
      )}

      {signOffs.length === 0 ? (
        <EmptyState title="No sign-offs yet" description="Field records signed off by crew and countersigned by supervisors/QA will appear here." />
      ) : (
        <div className="space-y-2">
          {signOffs.map(s => (
            <Card key={s.id} className="border border-gray-100 bg-white flex items-center justify-between gap-3 flex-wrap">
              <div className="min-w-0">
                <p className="text-sm font-semibold text-gray-800">{s.title} <span className="text-xs text-gray-400 font-normal">· {TYPE_OPTIONS.find(t => t.value === s.type)?.label}</span></p>
                {s.description && <p className="text-xs text-gray-500 mt-0.5">{s.description}</p>}
                <p className="text-xs text-gray-400 mt-1">Signed by {s.signedByName} ({s.signedByRole}) · {new Date(s.createdAt).toLocaleString()}</p>
                {s.countersignedAt && <p className="text-xs text-teal-600 mt-0.5">Countersigned {new Date(s.countersignedAt).toLocaleString()}</p>}
              </div>
              <div className="flex items-center gap-2">
                <Badge color={STATUS_COLOR[s.status]}>{s.status}</Badge>
                {canReview && s.status === 'submitted' && myEmployee && (
                  <Button size="xs" variant="success" onClick={() => countersignSignOff(s.id, myEmployee.id)}>Countersign</Button>
                )}
              </div>
            </Card>
          ))}
        </div>
      )}

      <Modal open={modalOpen} onClose={() => setModalOpen(false)} title="New Sign-off"
        footer={<>
          <Button variant="secondary" onClick={() => setModalOpen(false)}>Cancel</Button>
          <Button variant="primary" onClick={submit} disabled={!form.title}>Submit</Button>
        </>}>
        <div className="space-y-3">
          <Select label="Type" value={form.type} options={TYPE_OPTIONS} onChange={e => setForm(f => ({ ...f, type: e.target.value as SignOffType }))} />
          <Input label="Title" value={form.title} onChange={e => setForm(f => ({ ...f, title: e.target.value }))} placeholder="e.g. Crew A — 4 July daily progress" />
          <Textarea label="Description" value={form.description} onChange={e => setForm(f => ({ ...f, description: e.target.value }))} />
        </div>
      </Modal>
    </div>
  );
};
