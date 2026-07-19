import React, { useState } from 'react';
import { useStore } from '../../store';
import { Badge, Button, Toggle, Modal, Input, Select, Textarea } from '../shared/UI';
import type { ScopeTab, ScopeItem } from '../../types';

const COLOR_OPTIONS = [
  { value: 'blue', label: 'Blue' }, { value: 'teal', label: 'Teal' },
  { value: 'green', label: 'Green' }, { value: 'purple', label: 'Purple' },
  { value: 'orange', label: 'Orange' }, { value: 'amber', label: 'Amber' },
  { value: 'red', label: 'Red' }, { value: 'gray', label: 'Gray' },
];

const DOT_COLORS: Record<string, string> = {
  blue: 'bg-blue-400', teal: 'bg-teal-400', green: 'bg-green-400',
  purple: 'bg-purple-400', orange: 'bg-orange-400', amber: 'bg-amber-400',
  red: 'bg-red-400', gray: 'bg-gray-400',
};

interface ScopeCardProps {
  tab: ScopeTab;
  title: string;
  description: string;
  examples: string[];
}

interface ScopeFormState {
  name: string; description: string; areaQtyRef: string; color: string; included: boolean;
  estimatedDailyProductionRate: number;
}

const EMPTY_FORM: ScopeFormState = { name: '', description: '', areaQtyRef: '', color: 'blue', included: true, estimatedDailyProductionRate: 0 };

export const ScopeDefinitionCard: React.FC<ScopeCardProps> = ({ tab, title, description, examples }) => {
  const { project, addScope, updateScope, deleteScope, toggleScope, can } = useStore();
  const [modalOpen, setModalOpen] = useState(false);
  const [editingId, setEditingId] = useState<string | null>(null);
  const [form, setForm] = useState<ScopeFormState>(EMPTY_FORM);
  const [collapsed, setCollapsed] = useState(false);

  const canEdit = can('defineScope');
  const scopes = project.scopes.filter(s => s.tab === tab);

  const openAdd = () => {
    setEditingId(null);
    setForm(EMPTY_FORM);
    setModalOpen(true);
  };

  const openEdit = (scope: ScopeItem) => {
    setEditingId(scope.id);
    setForm({ name: scope.name, description: scope.description, areaQtyRef: scope.areaQtyRef, color: scope.color, included: scope.included, estimatedDailyProductionRate: scope.estimatedDailyProductionRate ?? 0 });
    setModalOpen(true);
  };

  const handleSave = () => {
    if (!form.name.trim()) return;
    if (editingId) {
      updateScope(editingId, form);
    } else {
      addScope({ ...form, tab });
    }
    setModalOpen(false);
  };

  const setF = (k: keyof ScopeFormState, v: string | boolean | number) => setForm(f => ({ ...f, [k]: v }));

  return (
    <div className="bg-gradient-to-r from-navy-50 to-slate-50 border border-navy-100 rounded-xl mb-5">
      {/* Header */}
      <div className="flex items-center justify-between px-4 py-3">
        <button className="flex items-center gap-2 text-left" onClick={() => setCollapsed(c => !c)}>
          <svg className={`w-3.5 h-3.5 text-navy-400 transition-transform ${collapsed ? '-rotate-90' : ''}`} fill="none" viewBox="0 0 24 24" stroke="currentColor">
            <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M19 9l-7 7-7-7" />
          </svg>
          <div>
            <p className="text-xs font-semibold text-navy-700">{title}</p>
            <p className="text-xs text-navy-400">{description}</p>
          </div>
        </button>
        <div className="flex items-center gap-2">
          <span className="text-xs text-navy-400">{scopes.filter(s => s.included).length}/{scopes.length} active</span>
          {canEdit && (
            <Button variant="primary" size="xs" onClick={openAdd}
              icon={<svg className="w-3 h-3" fill="none" viewBox="0 0 24 24" stroke="currentColor"><path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M12 4v16m8-8H4" /></svg>}
            >
              Add Scope
            </Button>
          )}
        </div>
      </div>

      {/* Scope list */}
      {!collapsed && (
        <div className="px-4 pb-3">
          {scopes.length === 0 ? (
            <div className="py-4 text-center">
              <p className="text-xs text-navy-300 mb-1">No scopes defined yet</p>
              <p className="text-xs text-navy-200">Examples: {examples.join(' · ')}</p>
            </div>
          ) : (
            <div className="flex flex-wrap gap-2">
              {scopes.map(scope => (
                <div
                  key={scope.id}
                  className={`flex items-center gap-2 bg-white border rounded-xl px-3 py-2 transition-all
                    ${scope.included ? 'border-gray-200 shadow-sm' : 'border-dashed border-gray-200 opacity-60'}`}
                >
                  <span className={`w-2 h-2 rounded-full flex-shrink-0 ${DOT_COLORS[scope.color] ?? 'bg-gray-400'}`} />
                  <div className="min-w-0">
                    <p className="text-xs font-semibold text-gray-700 leading-none">{scope.name}</p>
                    {scope.areaQtyRef && <p className="text-xs text-gray-400 leading-none mt-0.5">{scope.areaQtyRef}</p>}
                  </div>
                  {canEdit && (
                    <div className="flex items-center gap-1 ml-1">
                      <Toggle checked={scope.included} onChange={() => toggleScope(scope.id)} />
                      <button onClick={() => openEdit(scope)} className="text-gray-300 hover:text-gray-500 p-0.5">
                        <svg className="w-3.5 h-3.5" fill="none" viewBox="0 0 24 24" stroke="currentColor"><path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M11 5H6a2 2 0 00-2 2v11a2 2 0 002 2h11a2 2 0 002-2v-5m-1.414-9.414a2 2 0 112.828 2.828L11.828 15H9v-2.828l8.586-8.586z" /></svg>
                      </button>
                      <button onClick={() => deleteScope(scope.id)} className="text-gray-300 hover:text-red-400 p-0.5">
                        <svg className="w-3.5 h-3.5" fill="none" viewBox="0 0 24 24" stroke="currentColor"><path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M19 7l-.867 12.142A2 2 0 0116.138 21H7.862a2 2 0 01-1.995-1.858L5 7m5 4v6m4-6v6m1-10V4a1 1 0 00-1-1h-4a1 1 0 00-1 1v3M4 7h16" /></svg>
                      </button>
                    </div>
                  )}
                  {!canEdit && (
                    <Badge color={scope.color} dot>{scope.included ? 'Active' : 'Excluded'}</Badge>
                  )}
                </div>
              ))}
            </div>
          )}
        </div>
      )}

      {/* Add/Edit modal */}
      <Modal
        open={modalOpen}
        onClose={() => setModalOpen(false)}
        title={editingId ? 'Edit Scope' : 'Add Scope'}
        size="sm"
        footer={
          <>
            <Button variant="ghost" onClick={() => setModalOpen(false)}>Cancel</Button>
            <Button variant="primary" onClick={handleSave}>
              {editingId ? 'Save Changes' : 'Add Scope'}
            </Button>
          </>
        }
      >
        <div className="space-y-3">
          <Input label="Scope Name" value={form.name} onChange={e => setF('name', e.target.value)} placeholder="e.g. External Tank Shell Coating" />
          <Textarea label="Description" value={form.description} onChange={e => setF('description', e.target.value)} placeholder="Brief description of this scope…" />
          <Input label="Surface Area" value={form.areaQtyRef} onChange={e => setF('areaQtyRef', e.target.value)} placeholder="e.g. ~4,200 m² or Lump Sum" />
          {(tab === 'painting' || tab === 'insulation') && (
            <Input
              label="Estimated Daily Output (m²/day)"
              type="number" min={0} step={1}
              hint="Central rate used by Resources & Manpower to derive Per m² / Lump Sum costs for teams linked to this scope"
              value={form.estimatedDailyProductionRate}
              onChange={e => setF('estimatedDailyProductionRate', Number(e.target.value) || 0)}
            />
          )}
          <Select
            label="Badge Color"
            value={form.color}
            onChange={e => setF('color', e.target.value)}
            options={COLOR_OPTIONS}
          />
          <Toggle checked={form.included} onChange={v => setF('included', v)} label="Include in grand total" />
        </div>
      </Modal>
    </div>
  );
};
