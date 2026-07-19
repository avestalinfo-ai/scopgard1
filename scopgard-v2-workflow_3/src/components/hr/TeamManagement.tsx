import React, { useState } from 'react';
import { useStore } from '../../store';
import { Button, Input, Select, Badge, Card, Modal, EmptyState } from '../shared/UI';
import type { TeamRecord } from '../../types';

const DISCIPLINE_OPTIONS = [
  { value: 'painting', label: 'Painting' }, { value: 'insulation', label: 'Insulation' },
  { value: 'scaffolding', label: 'Scaffolding' }, { value: 'qa', label: 'QA' },
  { value: 'hse', label: 'HSE' }, { value: 'mixed', label: 'Mixed' },
];

const blankTeam = (): Omit<TeamRecord, 'id' | 'createdAt'> => ({
  name: '', disciplineArea: 'painting', supervisorId: '', memberIds: [],
});

export const TeamManagement: React.FC = () => {
  const { teams, employees, addTeamRecord, updateTeamRecord, deleteTeamRecord, can } = useStore();
  const [modalOpen, setModalOpen] = useState(false);
  const [editingId, setEditingId] = useState<string | null>(null);
  const [form, setForm] = useState<Omit<TeamRecord, 'id' | 'createdAt'>>(blankTeam());
  const canManage = can('manageTeam') || can('manageHR');

  const supervisors = employees.filter(e => e.roleId === 'field_supervisor' || e.roleId === 'admin');
  const nameOf = (id: string) => employees.find(e => e.id === id)?.name ?? 'Unknown';

  const openAdd = () => { setEditingId(null); setForm(blankTeam()); setModalOpen(true); };
  const openEdit = (t: TeamRecord) => { setEditingId(t.id); setForm({ ...t }); setModalOpen(true); };

  const save = () => {
    if (editingId) updateTeamRecord(editingId, form);
    else addTeamRecord(form);
    setModalOpen(false);
  };

  const toggleMember = (id: string) => {
    setForm(f => ({
      ...f,
      memberIds: f.memberIds.includes(id) ? f.memberIds.filter(m => m !== id) : [...f.memberIds, id],
    }));
  };

  return (
    <div className="p-4 space-y-4">
      <div className="flex items-center justify-between">
        <p className="text-sm font-semibold text-gray-700">Field Crews & Teams</p>
        {canManage && <Button variant="primary" size="sm" onClick={openAdd}>+ New Team</Button>}
      </div>

      {teams.length === 0 ? (
        <EmptyState title="No teams yet" description="Group field employees into crews with a supervisor and members." />
      ) : (
        <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
          {teams.map(t => (
            <Card key={t.id} className="border border-gray-100 bg-white">
              <div className="flex items-center justify-between">
                <p className="text-sm font-semibold text-gray-800">{t.name}</p>
                <Badge color="teal">{DISCIPLINE_OPTIONS.find(d => d.value === t.disciplineArea)?.label}</Badge>
              </div>
              <p className="text-xs text-gray-400 mt-1">Supervisor: <span className="text-gray-600 font-medium">{nameOf(t.supervisorId)}</span></p>
              <div className="mt-2 flex flex-wrap gap-1">
                {t.memberIds.length === 0 && <span className="text-xs text-gray-300">No members assigned</span>}
                {t.memberIds.map(id => <Badge key={id} color="gray">{nameOf(id)}</Badge>)}
              </div>
              {canManage && (
                <div className="mt-3 flex gap-2">
                  <Button size="xs" variant="ghost" onClick={() => openEdit(t)}>Edit</Button>
                  <Button size="xs" variant="ghost" className="text-red-600" onClick={() => deleteTeamRecord(t.id)}>Delete</Button>
                </div>
              )}
            </Card>
          ))}
        </div>
      )}

      <Modal open={modalOpen} onClose={() => setModalOpen(false)} title={editingId ? 'Edit Team' : 'New Team'}
        footer={<>
          <Button variant="secondary" onClick={() => setModalOpen(false)}>Cancel</Button>
          <Button variant="primary" onClick={save} disabled={!form.name || !form.supervisorId}>Save</Button>
        </>}>
        <div className="space-y-3">
          <Input label="Team name" value={form.name} onChange={e => setForm(f => ({ ...f, name: e.target.value }))} />
          <Select label="Discipline area" value={form.disciplineArea} options={DISCIPLINE_OPTIONS}
            onChange={e => setForm(f => ({ ...f, disciplineArea: e.target.value as TeamRecord['disciplineArea'] }))} />
          <Select label="Supervisor" value={form.supervisorId}
            options={[{ value: '', label: 'Select a supervisor…' }, ...supervisors.map(s => ({ value: s.id, label: s.name }))]}
            onChange={e => setForm(f => ({ ...f, supervisorId: e.target.value }))} />
          <div>
            <label className="text-xs font-medium text-gray-600 uppercase tracking-wide">Members</label>
            <div className="mt-1 max-h-48 overflow-y-auto border border-gray-200 rounded-lg divide-y divide-gray-100">
              {employees.filter(e => e.id !== form.supervisorId).map(e => (
                <label key={e.id} className="flex items-center gap-2 px-3 py-2 text-sm cursor-pointer hover:bg-gray-50">
                  <input type="checkbox" checked={form.memberIds.includes(e.id)} onChange={() => toggleMember(e.id)} />
                  {e.name} <span className="text-xs text-gray-400">({e.jobTitle})</span>
                </label>
              ))}
            </div>
          </div>
        </div>
      </Modal>
    </div>
  );
};
