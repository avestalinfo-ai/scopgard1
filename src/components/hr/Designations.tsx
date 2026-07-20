import React, { useState } from 'react';
import { useStore } from '../../store';
import { Button, Input, Textarea, Badge, Card, Modal, EmptyState } from '../shared/UI';
import type { Designation } from '../../types';

const STATUS_COLOR: Record<Designation['status'], string> = {
  pending: 'amber', approved: 'green', rejected: 'red',
};

const blankForm = () => ({ title: '', department: '', level: 3, description: '' });

export const Designations: React.FC = () => {
  const { designations, users, can, proposeDesignation, decideDesignation, deleteDesignation } = useStore();
  const canPropose = can('manageDesignations');
  const canApprove = can('approveDesignations');
  const [modalOpen, setModalOpen] = useState(false);
  const [form, setForm] = useState(blankForm());
  const [rejectingId, setRejectingId] = useState<string | null>(null);
  const [rejectReason, setRejectReason] = useState('');

  const userName = (id?: string) => (id ? users.find(u => u.id === id)?.name ?? id : '—');

  const sorted = [...designations].sort((a, b) => {
    const order = { pending: 0, approved: 1, rejected: 2 };
    if (order[a.status] !== order[b.status]) return order[a.status] - order[b.status];
    return (a.level ?? 99) - (b.level ?? 99);
  });

  const save = () => {
    if (!form.title.trim()) return;
    proposeDesignation({
      title: form.title.trim(),
      department: form.department.trim() || undefined,
      level: form.level,
      description: form.description.trim() || undefined,
    });
    setForm(blankForm());
    setModalOpen(false);
  };

  const confirmReject = () => {
    if (!rejectingId) return;
    decideDesignation(rejectingId, 'rejected', rejectReason.trim() || undefined);
    setRejectingId(null);
    setRejectReason('');
  };

  return (
    <div className="p-4 space-y-4">
      <div className="flex items-center justify-between gap-3 flex-wrap">
        <div>
          <p className="text-sm font-semibold text-gray-700">Designations</p>
          <p className="text-xs text-gray-400 mt-0.5">
            Managed job titles used across Employee Directory. New designations from HR / a Field Supervisor
            need sign-off from a higher manager (Admin) before they're available.
          </p>
        </div>
        {canPropose && (
          <Button variant="primary" size="sm" onClick={() => setModalOpen(true)}>+ Add Designation</Button>
        )}
      </div>

      {!canPropose && (
        <p className="text-xs text-gray-400">You have read-only access to designations. Ask an admin or supervisor to add one.</p>
      )}

      {sorted.length === 0 ? (
        <EmptyState title="No designations yet" description="Add your first job designation to start building the org structure." />
      ) : (
        <div className="grid grid-cols-1 md:grid-cols-2 xl:grid-cols-3 gap-3">
          {sorted.map(d => (
            <Card key={d.id} className="border border-gray-100 bg-white">
              <div className="flex items-start justify-between gap-2">
                <div className="min-w-0">
                  <p className="text-sm font-semibold text-gray-800 truncate">{d.title}</p>
                  <p className="text-xs text-gray-400 truncate">{d.department || 'No department set'}{d.level ? ` · Level ${d.level}` : ''}</p>
                </div>
                <Badge color={STATUS_COLOR[d.status]}>{d.status}</Badge>
              </div>
              {d.description && <p className="text-xs text-gray-500 mt-2">{d.description}</p>}
              <p className="text-xs text-gray-300 mt-2">
                Proposed by {userName(d.createdBy)}
                {d.status !== 'pending' && d.approvedBy && ` · ${d.status === 'approved' ? 'Approved' : 'Rejected'} by ${userName(d.approvedBy)}`}
              </p>
              {d.status === 'rejected' && d.rejectionReason && (
                <p className="text-xs text-red-500 mt-1">Reason: {d.rejectionReason}</p>
              )}
              <div className="mt-3 flex gap-2 flex-wrap">
                {canApprove && d.status === 'pending' && (
                  <>
                    <Button size="xs" variant="success" onClick={() => decideDesignation(d.id, 'approved')}>Approve</Button>
                    <Button size="xs" variant="danger" onClick={() => setRejectingId(d.id)}>Reject</Button>
                  </>
                )}
                {canApprove && (
                  <Button size="xs" variant="ghost" className="text-red-600" onClick={() => deleteDesignation(d.id)}>Delete</Button>
                )}
              </div>
            </Card>
          ))}
        </div>
      )}

      <Modal open={modalOpen} onClose={() => setModalOpen(false)} title="Add Designation"
        footer={<>
          <Button variant="secondary" onClick={() => setModalOpen(false)}>Cancel</Button>
          <Button variant="primary" onClick={save} disabled={!form.title.trim()}>
            {canApprove ? 'Add (auto-approved)' : 'Submit for Approval'}
          </Button>
        </>}>
        <div className="grid grid-cols-2 gap-3">
          <Input label="Title" value={form.title} onChange={e => setForm(f => ({ ...f, title: e.target.value }))} placeholder="e.g. Senior Coating Inspector" />
          <Input label="Department" value={form.department} onChange={e => setForm(f => ({ ...f, department: e.target.value }))} />
          <Input label="Hierarchy level (1 = most senior)" type="number" min={1} max={10} value={form.level} onChange={e => setForm(f => ({ ...f, level: Number(e.target.value) || 3 }))} />
        </div>
        <div className="mt-3">
          <Textarea label="Notes (optional)" value={form.description} onChange={e => setForm(f => ({ ...f, description: e.target.value }))} />
        </div>
        {!canApprove && (
          <p className="text-xs text-amber-600 mt-3">
            This will be saved as <strong>pending</strong> until an admin approves it.
          </p>
        )}
      </Modal>

      <Modal open={!!rejectingId} onClose={() => setRejectingId(null)} title="Reject Designation"
        footer={<>
          <Button variant="secondary" onClick={() => setRejectingId(null)}>Cancel</Button>
          <Button variant="danger" onClick={confirmReject}>Reject</Button>
        </>}>
        <Textarea label="Reason (optional)" value={rejectReason} onChange={e => setRejectReason(e.target.value)} placeholder="Let the proposer know why this was rejected…" />
      </Modal>
    </div>
  );
};
