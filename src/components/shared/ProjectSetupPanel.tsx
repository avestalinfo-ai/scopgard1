import React from 'react';
import { useStore } from '../../store';
import { useApp, CURRENCIES } from '../../context/AppContext';
import { SectionCard, Field, FieldRow, NumRaw } from '../FormField';
import { Toggle } from '../shared/UI';

const STATUSES = [
  { value: 'draft',     label: 'Draft' },
  { value: 'review',    label: 'In Review' },
  { value: 'approved',  label: 'Approved' },
  { value: 'submitted', label: 'Submitted' },
];

interface Props {
  defaultOpen?: boolean;
}

export const ProjectSetupPanel: React.FC<Props> = ({ defaultOpen = false }) => {
  const { project, updateSetup, can } = useStore();
  const { units, currency, setCurrency } = useApp();
  const canEdit = can('editCalculations');
  const s = project.setup;

  const inp = (className = '') =>
    `w-full border rounded-lg text-xs px-2.5 py-1.5 focus:outline-none focus:ring-2 focus:ring-navy-500 transition-all
    ${canEdit
      ? 'border-gray-200 bg-white hover:border-gray-300 text-gray-800'
      : 'border-gray-100 bg-gray-50 text-gray-500 cursor-default'
    } ${className}`;

  return (
    <SectionCard
      title="Project Setup"
      subtitle={`${s.clientName} · ${s.projectNumber}`}
      accent="navy"
      collapsible
      defaultOpen={defaultOpen}
      icon={
        <svg className="w-3.5 h-3.5" fill="none" viewBox="0 0 24 24" stroke="currentColor">
          <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={1.5}
            d="M9 12h6m-6 4h6m2 5H7a2 2 0 01-2-2V5a2 2 0 012-2h5.586a1 1 0 01.707.293l5.414 5.414a1 1 0 01.293.707V19a2 2 0 01-2 2z" />
        </svg>
      }
    >
      {/* Row 1 — Project name + client */}
      <FieldRow cols={2}>
        <Field label="Project Name" required>
          <input className={inp()} value={s.name} readOnly={!canEdit}
            onChange={e => updateSetup({ name: e.target.value })} placeholder="Project name" />
        </Field>
        <Field label="Client Name" required>
          <input className={inp()} value={s.clientName} readOnly={!canEdit}
            onChange={e => updateSetup({ clientName: e.target.value })} placeholder="Client name" />
        </Field>
      </FieldRow>

      {/* Row 2 — Ref + Location */}
      <FieldRow cols={2}>
        <Field label="Project Ref No." required>
          <input className={inp()} value={s.projectNumber} readOnly={!canEdit}
            onChange={e => updateSetup({ projectNumber: e.target.value })} placeholder="AVC-2024-001" />
        </Field>
        <Field label="Location">
          <input className={inp()} value={s.location} readOnly={!canEdit}
            onChange={e => updateSetup({ location: e.target.value })} placeholder="Site location" />
        </Field>
      </FieldRow>

      {/* Row 3 — Dates + Engineer */}
      <FieldRow cols={3}>
        <Field label="Start Date">
          <input type="date" className={inp()} value={s.startDate} readOnly={!canEdit}
            onChange={e => updateSetup({ startDate: e.target.value })} />
        </Field>
        <Field label="End Date">
          <input type="date" className={inp()} value={s.endDate} readOnly={!canEdit}
            onChange={e => updateSetup({ endDate: e.target.value })} />
        </Field>
        <Field label="Lead Engineer">
          <input className={inp()} value={s.engineer} readOnly={!canEdit}
            onChange={e => updateSetup({ engineer: e.target.value })} placeholder="Name" />
        </Field>
      </FieldRow>

      {/* Row 4 — Status + USD rate */}
      <FieldRow cols={2}>
        <Field label="Status">
          <select className={inp()} value={s.status} disabled={!canEdit}
            onChange={e => updateSetup({ status: e.target.value as any })}>
            {STATUSES.map(o => <option key={o.value} value={o.value}>{o.label}</option>)}
          </select>
        </Field>
        <Field label="Currency" hint="All figures are entered directly in this currency — no conversion applied">
          <select className={inp()} value={currency} disabled={!canEdit}
            onChange={e => setCurrency(e.target.value as any)}>
            {Object.values(CURRENCIES).map(c => (
              <option key={c.code} value={c.code}>{c.symbol} {c.code} — {c.name}</option>
            ))}
          </select>
        </Field>
      </FieldRow>

      {/* Row 5 — Markup: Overhead + Profit + Contingency */}
      <div className="border-t border-gray-100 pt-2 mt-1">
        <p className="text-xs font-semibold text-gray-400 uppercase tracking-wider mb-1.5">Markup Rates</p>
        <FieldRow cols={3}>
          <Field label="Overhead %" hint="Applied to subtotal">
            <div className="relative flex items-center">
              <NumRaw className={inp('pr-7')} value={s.overheadPercent} readOnly={!canEdit}
                onChange={v => updateSetup({ overheadPercent: v })}
                min={0} max={50} step={0.5} />
              <span className="absolute right-2 text-gray-400 text-xs">%</span>
            </div>
          </Field>
          <Field label="Profit Margin %" hint="Applied after overhead">
            <div className="relative flex items-center">
              <NumRaw className={inp('pr-7')} value={s.profitPercent} readOnly={!canEdit}
                onChange={v => updateSetup({ profitPercent: v })}
                min={0} max={50} step={0.5} />
              <span className="absolute right-2 text-gray-400 text-xs">%</span>
            </div>
          </Field>
          <Field label="Contingency %" hint="Applied after profit">
            <div className="relative flex items-center">
              <NumRaw className={inp('pr-7')} value={s.contingencyPercent} readOnly={!canEdit}
                onChange={v => updateSetup({ contingencyPercent: v })}
                min={0} max={30} step={0.5} />
              <span className="absolute right-2 text-gray-400 text-xs">%</span>
            </div>
          </Field>
        </FieldRow>

        {/* VAT row */}
        <div className="flex items-center gap-3 mt-2 p-2 bg-amber-50 rounded-lg border border-amber-100">
          <Toggle
            checked={s.vatEnabled}
            onChange={v => updateSetup({ vatEnabled: v })}
            disabled={!canEdit}
          />
          <span className="text-xs text-amber-800 font-medium">VAT</span>
          <Field label="" className="flex-1">
            <div className="relative flex items-center">
              <NumRaw className={`w-full border rounded-lg text-xs px-2.5 py-1 focus:outline-none focus:ring-2 focus:ring-amber-500 transition-all
                ${s.vatEnabled && canEdit ? 'border-amber-300 bg-white' : 'border-gray-100 bg-gray-50 text-gray-400'}
                `}
                value={s.vatPercent}
                readOnly={!canEdit || !s.vatEnabled}
                onChange={v => updateSetup({ vatPercent: v })}
                min={0} max={30} step={0.5}
              />
              <span className="absolute right-2 text-gray-400 text-xs">%</span>
            </div>
          </Field>
          <span className="text-xs text-amber-600">
            {s.vatEnabled ? `Applied after contingency` : 'Off'}
          </span>
        </div>
      </div>
    </SectionCard>
  );
};
