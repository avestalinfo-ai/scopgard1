import React, { useState } from 'react';
import { useStore } from '../../store';
import { Button, Input, Select, Textarea, Badge, Card, Modal, EmptyState } from '../shared/UI';
import type { LeaveType } from '../../types';

const LEAVE_TYPES: { value: LeaveType; label: string }[] = [
  { value: 'annual', label: 'Annual' }, { value: 'sick', label: 'Sick' },
  { value: 'compassionate', label: 'Compassionate' }, { value: 'unpaid', label: 'Unpaid' }, { value: 'other', label: 'Other' },
];

const STATUS_COLOR: Record<string, string> = { pending: 'amber', approved: 'green', rejected: 'red', cancelled: 'gray' };

const daysBetween = (start: string, end: string) => {
  const s = new Date(start).getTime(), e = new Date(end).getTime();
  return Math.max(1, Math.round((e - s) / 86400000) + 1);
};

export const LeaveManagement: React.FC = () => {
  const { leaveRequests, employees, currentUser, submitLeaveRequest, decideLeaveRequest, can } = useStore();
  const [modalOpen, setModalOpen] = useState(false);
  const [form, setForm] = useState({ leaveType: 'annual' as LeaveType, startDate: '', endDate: '', reason: '' });

  const myEmployee = employees.find(e => e.userId === currentUser?.id);
  const canApprove = can('approveLeave');
  const canRequest = can('requestLeave') && !!myEmployee;
  // Approving/rejecting writes decidedBy into a column whose FK points at
  // employees(id) — an auth User.id is a different kind of identifier and
  // would silently fail the cloud write (or worse, get accepted against the
  // wrong table shape locally). If the approver has no linked employee
  // record, the Approve/Reject buttons below are disabled rather than
  // falling back to the wrong ID.

  const visible = canApprove ? leaveRequests : leaveRequests.filter(l => l.employeeId === myEmployee?.id);
  const nameOf = (id: string) => employees.find(e => e.id === id)?.name ?? 'Unknown';

  const submit = () => {
    if (!myEmployee || !form.startDate || !form.endDate) return;
    submitLeaveRequest({
      employeeId: myEmployee.id, leaveType: form.leaveType, startDate: form.startDate,
      endDate: form.endDate, daysRequested: daysBetween(form.startDate, form.endDate), reason: form.reason,
    });
    setModalOpen(false);
    setForm({ leaveType: 'annual', startDate: '', endDate: '', reason: '' });
  };

  return (
    <div className="p-4 space-y-4">
      <div className="flex items-center justify-between">
        <p className="text-sm font-semibold text-gray-700">Leave Requests</p>
        {canRequest && <Button variant="primary" size="sm" onClick={() => setModalOpen(true)}>+ Request Leave</Button>}
      </div>

      {!canRequest && !canApprove && (
        <p className="text-xs text-gray-400">Your account isn't linked to an employee record yet — ask an admin to link it in the Employee Directory.</p>
      )}
      {canApprove && !myEmployee && (
        <p className="text-xs text-amber-600">Link your account to an employee record to approve requests.</p>
      )}

      {visible.length === 0 ? (
        <EmptyState title="No leave requests" description="Submitted leave requests will appear here." />
      ) : (
        <div className="space-y-2">
          {visible.map(l => (
            <Card key={l.id} className="border border-gray-100 bg-white flex items-center justify-between gap-3 flex-wrap">
              <div className="min-w-0">
                <p className="text-sm font-semibold text-gray-800">{nameOf(l.employeeId)} <span className="text-xs text-gray-400 font-normal">· {LEAVE_TYPES.find(t => t.value === l.leaveType)?.label}</span></p>
                <p className="text-xs text-gray-400">{l.startDate} → {l.endDate} ({l.daysRequested} day{l.daysRequested > 1 ? 's' : ''})</p>
                {l.reason && <p className="text-xs text-gray-500 mt-1">{l.reason}</p>}
              </div>
              <div className="flex items-center gap-2">
                <Badge color={STATUS_COLOR[l.status]}>{l.status}</Badge>
                {canApprove && myEmployee && l.status === 'pending' && (
                  <>
                    <Button size="xs" variant="success" onClick={() => decideLeaveRequest(l.id, 'approved', myEmployee.id)}>Approve</Button>
                    <Button size="xs" variant="danger" onClick={() => decideLeaveRequest(l.id, 'rejected', myEmployee.id)}>Reject</Button>
                  </>
                )}
              </div>
            </Card>
          ))}
        </div>
      )}

      <Modal open={modalOpen} onClose={() => setModalOpen(false)} title="Request Leave"
        footer={<>
          <Button variant="secondary" onClick={() => setModalOpen(false)}>Cancel</Button>
          <Button variant="primary" onClick={submit} disabled={!form.startDate || !form.endDate}>Submit Request</Button>
        </>}>
        <div className="space-y-3">
          <Select label="Leave type" value={form.leaveType} options={LEAVE_TYPES} onChange={e => setForm(f => ({ ...f, leaveType: e.target.value as LeaveType }))} />
          <div className="grid grid-cols-2 gap-3">
            <Input label="Start date" type="date" value={form.startDate} onChange={e => setForm(f => ({ ...f, startDate: e.target.value }))} />
            <Input label="End date" type="date" value={form.endDate} onChange={e => setForm(f => ({ ...f, endDate: e.target.value }))} />
          </div>
          <Textarea label="Reason (optional)" value={form.reason} onChange={e => setForm(f => ({ ...f, reason: e.target.value }))} />
        </div>
      </Modal>
    </div>
  );
};
