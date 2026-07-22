import React, { useState, useMemo } from 'react';
import { useStore } from '../../store';
import { useApp } from '../../context/AppContext';
import { calcResourceCosts, calcTotalScopeArea, calcTeamProductionRate, calcEstimatedProjectDuration, getIncludedScopeIds, isTeamIncluded, filterResourceCostsByIncludedScope } from '../../utils/calculations';
import { SectionCard, Field, FieldRow, NumRaw } from '../FormField';
import { Button, Modal, EmptyState } from '../shared/UI';
import { ALL_SCOPES } from '../../types';
import type { DisciplineId, ResourceTeam, TeamMember, Equipment, ConsumableResource } from '../../types';

interface Props {
  discipline: DisciplineId;
  scopeOptions: { value: string; label: string }[];
  /** Hide the Personnel table for disciplines where manpower is tracked
   *  elsewhere (e.g. the general "Resources" tab, which is for
   *  equipment/consumables not tied to a Painting/Insulation crew). */
  hidePersonnel?: boolean;
  /** Start expanded rather than collapsed — for when this panel is the only
   *  content on its own dedicated page (e.g. Painting's "Add Team" step),
   *  vs. embedded alongside other sections where collapsed-by-default is
   *  the right call. */
  defaultOpen?: boolean;
}

type RateView = 'daily' | 'per_m2' | 'lump_sum';

const TRADE_OPTIONS = [
  'Blaster', 'Painter (Spray)', 'Painter (Brush/Roller)', 'Scaffolder',
  'Insulation Fitter', 'Jacketer', 'Supervisor', 'QC Inspector',
  'Safety Officer', 'Helper / Labourer', 'Welder', 'Rigger', 'Crane Operator',
];

const EQUIP_CATEGORIES = [
  'Compressor', 'Blasting', 'Painting', 'Scaffold', 'Insulation Tools',
  'Lifting', 'Transport', 'Testing', 'Safety', 'General Tools',
];

const RESOURCE_UNITS = ['kg', 'litres', 'packs', 'rolls', 'boxes', 'sheets', 'bags', 'm', 'nr'];

export const DisciplineResourcesPanel: React.FC<Props> = ({ discipline, scopeOptions, hidePersonnel = false, defaultOpen = false }) => {
  const { project, can, whatIf, addResourceTeam, updateResourceTeam, deleteResourceTeam,
    addTeamMember, updateTeamMember, deleteTeamMember, addEquipment, updateEquipment, deleteEquipment,
    addConsumable, updateConsumable, deleteConsumable } = useStore();
  const { fmt, currencyConfig } = useApp();
  const canEdit = can('editCalculations');

  // Rate view toggle — Daily Rate / Per m² / Lump Sum. Purely a display mode;
  // underlying stored data is always Count × Rate/Day × Duration.
  const [rateView, setRateView] = useState<RateView>('daily');
  const includedScopeIds = useMemo(() => getIncludedScopeIds(project), [project]);
  const totalScopeArea = useMemo(() => calcTotalScopeArea(project, includedScopeIds), [project, includedScopeIds]);

  // Converts a line item's cost inputs into the value appropriate for the
  // selected rate view, using the TEAM's central Estimated Daily Production
  // Rate (derived from the scope(s) the team is linked to — see
  // calcTeamProductionRate) rather than a rate re-entered on every line.
  //   daily view    → Count × Rate/Day × Duration  (the real total cost)
  //   per_m2 view   → (Count × Rate/Day) ÷ Team's Estimated Daily Output
  //   lump_sum view → Per-m² Cost × Total Project Scope Area
  //
  // FIX: previously, when a team had no Estimated Daily Output set
  // (the common case — it's an optional field on the linked Scope), Per m²
  // and Lump Sum silently divided by zero and were guarded to show ₦0.00,
  // even though the Daily Rate total for that same line was non-zero. That
  // made every Per m² / Lump Sum column read zero across the whole table.
  // Now, when no production rate is set we fall back to spreading the
  // line's real total cost (Count × Rate/Day × Duration) evenly across the
  // total project scope area — the same "spread the actual cost" approach
  // already used elsewhere in the app (see RateModeCard) — so the figures
  // are always populated and mathematically consistent with the Daily Rate
  // total (Lump Sum reduces to that same total; Per m² is Total ÷ Area).
  const viewValue = (perDayCost: number, durationDays: number, teamProductionRate: number): { value: number; suffix: string } => {
    const totalCost = perDayCost * durationDays;
    if (rateView === 'daily') return { value: totalCost, suffix: '' };
    let perM2: number;
    if (teamProductionRate > 0) {
      perM2 = perDayCost / teamProductionRate;
    } else if (totalScopeArea > 0) {
      perM2 = totalCost / totalScopeArea; // fallback: spread actual cost over total scope area
    } else {
      perM2 = 0;
    }
    if (rateView === 'per_m2') return { value: perM2, suffix: '/m²' };
    return { value: teamProductionRate > 0 ? perM2 * totalScopeArea : totalCost, suffix: '' };
  };

  // Only show teams for this discipline
  const myTeams = useMemo(() =>
    project.resourceTeams.filter(t => t.discipline === discipline),
    [project.resourceTeams, discipline]);

  // Estimated Project Duration (days) = Surface Area ÷ Estimated Daily Output,
  // for whichever team a personnel/equipment/consumable line is being added
  // to. Used as the DEFAULT for the "Duration" field (Estimated Project
  // Duration ÷ Count) — still fully editable afterwards.
  const getEstProjectDuration = (teamId: string): number => {
    const team = project.resourceTeams.find(t => t.id === teamId);
    if (!team) return 0;
    return calcEstimatedProjectDuration(team, project);
  };

  const allCosts = useMemo(() => calcResourceCosts(project, whatIf), [project, whatIf]);
  // Scope Card toggle fix: this panel's own header subtitle ("3 teams ·
  // ₦1,234,000") previously always summed every team in this discipline
  // regardless of whether its linked scope was toggled off — inconsistent
  // with the parent tab's KPIs once those were fixed (see InsulationTab.tsx
  // for the full explanation). myTeams itself stays unfiltered below so the
  // team management list/dropdowns still show every team for editing.
  const includedMyTeams = useMemo(() => myTeams.filter(t => isTeamIncluded(t, project, includedScopeIds)), [myTeams, project, includedScopeIds]);
  const myCosts = useMemo(() =>
    filterResourceCostsByIncludedScope(allCosts, project, includedScopeIds).filter(c => myTeams.some(t => t.id === c.teamId)),
    [allCosts, myTeams, project, includedScopeIds]);

  const totalLabour = myCosts.reduce((s, c) => s + c.labourCost, 0);
  const totalEquip  = myCosts.reduce((s, c) => s + c.equipmentCost, 0);
  const totalCost   = myCosts.reduce((s, c) => s + c.total, 0);
  const totalHeads  = project.teamMembers
    .filter(m => includedMyTeams.some(t => t.id === m.teamId))
    .reduce((s, m) => s + m.count, 0);

  // Chart data
  const teamBarData = useMemo(() => includedMyTeams.map(team => {
    const c = myCosts.find(x => x.teamId === team.id);
    return { name: team.name.slice(0, 14), Labour: c?.labourCost ?? 0, Equipment: c?.equipmentCost ?? 0 };
  }), [includedMyTeams, myCosts]);

  const roleData = useMemo(() => {
    const acc: Record<string, number> = {};
    project.teamMembers
      .filter(m => includedMyTeams.some(t => t.id === m.teamId))
      .forEach(m => { acc[m.role] = (acc[m.role] ?? 0) + m.count; });
    return Object.entries(acc).map(([name, value]) => ({ name, value }))
      .sort((a, b) => b.value - a.value).slice(0, 8);
  }, [project.teamMembers, includedMyTeams]);

  // Team modal
  const [teamModal, setTeamModal] = useState(false);
  const [teamEdit, setTeamEdit] = useState<ResourceTeam | null>(null);
  const [teamForm, setTeamForm] = useState<{ scopeIds: string[]; name: string; description: string; discipline: DisciplineId }>({ scopeIds: [], name: '', description: '', discipline });

  const openAddTeam = () => {
    setTeamEdit(null);
    setTeamForm({ scopeIds: [], name: '', description: '', discipline });
    setTeamModal(true);
  };
  const openEditTeam = (t: ResourceTeam) => {
    setTeamEdit(t);
    const ids = t.scopeIds && t.scopeIds.length ? t.scopeIds : (t.scopeId ? [t.scopeId] : []);
    setTeamForm({ scopeIds: ids, name: t.name, description: t.description, discipline: t.discipline });
    setTeamModal(true);
  };
  const saveTeam = () => {
    if (teamEdit) updateResourceTeam(teamEdit.id, teamForm);
    else addResourceTeam({ ...teamForm, discipline });
    setTeamModal(false);
  };
  const toggleTeamScope = (id: string) => {
    setTeamForm(f => {
      if (id === ALL_SCOPES) return { ...f, scopeIds: f.scopeIds.includes(ALL_SCOPES) ? [] : [ALL_SCOPES] };
      const withoutAll = f.scopeIds.filter(s => s !== ALL_SCOPES);
      const has = withoutAll.includes(id);
      return { ...f, scopeIds: has ? withoutAll.filter(s => s !== id) : [...withoutAll, id] };
    });
  };

  // Member modal
  const [memberModal, setMemberModal] = useState(false);
  const [memberTeamId, setMemberTeamId] = useState('');
  const [memberEdit, setMemberEdit] = useState<TeamMember | null>(null);
  const [memberForm, setMemberForm] = useState({ teamId: '', role: '', trade: 'Painter (Spray)', count: 1, dailyRate: 15000, durationDays: 30 });

  const openAddMember = (teamId: string) => {
    setMemberTeamId(teamId); setMemberEdit(null);
    const estDuration = getEstProjectDuration(teamId);
    const defaultDuration = estDuration > 0 ? Math.max(1, Math.round(estDuration / 1)) : 30;
    setMemberForm({ teamId, role: '', trade: 'Painter (Spray)', count: 1, dailyRate: 15000, durationDays: defaultDuration });
    setMemberModal(true);
  };
  const openEditMember = (m: TeamMember) => {
    setMemberEdit(m);
    setMemberForm({ teamId: m.teamId, role: m.role, trade: m.trade, count: m.count, dailyRate: m.dailyRate, durationDays: m.durationDays });
    setMemberModal(true);
  };
  const saveMember = () => {
    if (memberEdit) updateTeamMember(memberEdit.id, memberForm);
    else addTeamMember(memberForm);
    setMemberModal(false);
  };
  const memberPerDayCost = memberForm.count * memberForm.dailyRate;
  const memberTeamRate = calcTeamProductionRate(
    project.resourceTeams.find(t => t.id === memberForm.teamId) ?? { scopeIds: [], discipline },
    project.scopes
  );
  const memberView = viewValue(memberPerDayCost, memberForm.durationDays, memberTeamRate);

  // Equipment modal
  const [equipModal, setEquipModal] = useState(false);
  const [equipEdit, setEquipEdit] = useState<Equipment | null>(null);
  const [equipForm, setEquipForm] = useState({ teamId: '', name: '', category: 'Compressor', count: 1, dailyRate: 25000, durationDays: 30 });

  const openAddEquip = (teamId: string) => {
    setEquipEdit(null);
    const estDuration = getEstProjectDuration(teamId);
    const defaultDuration = estDuration > 0 ? Math.max(1, Math.round(estDuration / 1)) : 30;
    setEquipForm({ teamId, name: '', category: 'Compressor', count: 1, dailyRate: 25000, durationDays: defaultDuration });
    setEquipModal(true);
  };
  const openEditEquip = (e: Equipment) => {
    setEquipEdit(e);
    setEquipForm({ teamId: e.teamId, name: e.name, category: e.category, count: e.count, dailyRate: e.dailyRate, durationDays: e.durationDays });
    setEquipModal(true);
  };
  const saveEquip = () => {
    if (equipEdit) updateEquipment(equipEdit.id, equipForm);
    else addEquipment(equipForm);
    setEquipModal(false);
  };
  const equipPerDayCost = equipForm.count * equipForm.dailyRate;
  const equipTeamRate = calcTeamProductionRate(
    project.resourceTeams.find(t => t.id === equipForm.teamId) ?? { scopeIds: [], discipline },
    project.scopes
  );
  const equipView = viewValue(equipPerDayCost, equipForm.durationDays, equipTeamRate);

  // Resource / consumable modal
  const [resModal, setResModal] = useState(false);
  const [resEdit, setResEdit] = useState<ConsumableResource | null>(null);
  const [resForm, setResForm] = useState({ teamId: '', itemName: '', unit: 'kg', quantityPerDay: 1, unitCost: 0, durationDays: 30 });

  const openAddRes = (teamId: string) => {
    setResEdit(null);
    const estDuration = getEstProjectDuration(teamId);
    const defaultDuration = estDuration > 0 ? Math.max(1, Math.round(estDuration / 1)) : 30;
    setResForm({ teamId, itemName: '', unit: 'kg', quantityPerDay: 1, unitCost: 0, durationDays: defaultDuration });
    setResModal(true);
  };
  const openEditRes = (r: ConsumableResource) => {
    setResEdit(r);
    setResForm({ teamId: r.teamId, itemName: r.itemName, unit: r.unit, quantityPerDay: r.quantityPerDay, unitCost: r.unitCost, durationDays: r.durationDays });
    setResModal(true);
  };
  const saveRes = () => {
    if (resEdit) updateConsumable(resEdit.id, resForm);
    else addConsumable(resForm);
    setResModal(false);
  };
  const resPerDayCost = resForm.quantityPerDay * resForm.unitCost;
  const resTeamRate = calcTeamProductionRate(
    project.resourceTeams.find(t => t.id === resForm.teamId) ?? { scopeIds: [], discipline },
    project.scopes
  );
  const resView = viewValue(resPerDayCost, resForm.durationDays, resTeamRate);

  const inp = `w-full border border-gray-200 rounded-lg text-xs px-2.5 py-1.5 focus:outline-none focus:ring-2 focus:ring-navy-500`;

  return (
    <>
      <SectionCard
        title={hidePersonnel ? 'Equipment & Consumables' : 'Resources & Manpower'}
        subtitle={hidePersonnel
          ? `${myTeams.length} teams · ${fmt(totalCost)}`
          : `${totalHeads} personnel · ${myTeams.length} teams · ${fmt(totalCost)}`}
        accent="green"
        collapsible
        defaultOpen={defaultOpen}
        icon={
          <svg className="w-3.5 h-3.5" fill="none" viewBox="0 0 24 24" stroke="currentColor">
            <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={1.5}
              d="M17 20h5v-2a3 3 0 00-5.356-1.857M17 20H7m10 0v-2c0-.656-.126-1.283-.356-1.857M7 20H2v-2a3 3 0 015.356-1.857M7 20v-2c0-.656.126-1.283.356-1.857m0 0a5.002 5.002 0 019.288 0M15 7a3 3 0 11-6 0 3 3 0 016 0z" />
          </svg>
        }
        action={canEdit && (
          <Button variant="primary" size="xs" onClick={openAddTeam}
            icon={<svg className="w-3 h-3" fill="none" viewBox="0 0 24 24" stroke="currentColor"><path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M12 4v16m8-8H4" /></svg>}
          >Add Team</Button>
        )}
      >
        {/* Rate view toggle */}
        {myTeams.length > 0 && (
          <div className="flex items-center gap-1 mb-1 bg-gray-100 p-1 rounded-lg w-fit">
            {(['daily','per_m2','lump_sum'] as RateView[]).map(v => (
              <button key={v} onClick={() => setRateView(v)}
                className={`px-2.5 py-1 text-xs font-medium rounded-md transition-all ${rateView === v ? 'bg-white shadow-sm text-navy-700' : 'text-gray-500 hover:text-gray-700'}`}>
                {v === 'daily' ? 'Daily Rate' : v === 'per_m2' ? 'Per m²' : 'Lump Sum'}
              </button>
            ))}
            {rateView !== 'daily' && (
              <span className="text-xs text-gray-400 pl-1.5 pr-1">
                {rateView === 'per_m2' ? '(uses each team\u2019s Estimated Daily Output)' : `(× ${totalScopeArea.toLocaleString('en-US',{minimumFractionDigits:2,maximumFractionDigits:2})} m² total scope)`}
              </span>
            )}
          </div>
        )}
        {myTeams.length > 0 && (
          <p className="text-xs text-gray-400 mb-3">
            {rateView==='daily'
              ? 'Daily Rate = actual crew/equipment cost — Count × Rate/Day × Duration.'
              : rateView==='per_m2'
              ? 'Per m² = (Count × Rate/Day) ÷ the team\u2019s Estimated Daily Output (derived from its linked Scope\u2019s Surface Area production rate).'
              : 'Lump Sum = Per m² rate × total project scope area, for teams whose production rate is set.'}
          </p>
        )}

        {/* Summary KPIs — react to the selected rate view so figures always match the table below */}
        {myTeams.length > 0 && (() => {
          const labourView = myTeams.reduce((sum, team) => {
            const rate = calcTeamProductionRate(team, project.scopes);
            const mem = project.teamMembers.filter(m => m.teamId === team.id);
            return sum + mem.reduce((s,m)=>s+viewValue(m.count*m.dailyRate,m.durationDays,rate).value,0);
          }, 0);
          const equipView = myTeams.reduce((sum, team) => {
            const rate = calcTeamProductionRate(team, project.scopes);
            const eq = project.equipment.filter(e => e.teamId === team.id);
            const rs = (project.consumables ?? []).filter(r => r.teamId === team.id);
            return sum + eq.reduce((s,e)=>s+viewValue(e.count*e.dailyRate,e.durationDays,rate).value,0)
                       + rs.reduce((s,r)=>s+viewValue(r.quantityPerDay*r.unitCost,r.durationDays,rate).value,0);
          }, 0);
          const suffix = rateView==='per_m2' ? '/m²' : '';
          return (
            <div className={`grid ${hidePersonnel ? 'grid-cols-2' : 'grid-cols-3'} gap-1.5 mb-3`}>
              {!hidePersonnel && <div className="bg-green-50 rounded-lg p-2 border border-green-100 text-center">
                <p className="text-xs text-green-600">Labour</p>
                <p className="text-xs font-bold font-mono text-green-800">{fmt(labourView)}{suffix}</p>
              </div>}
              <div className="bg-blue-50 rounded-lg p-2 border border-blue-100 text-center">
                <p className="text-xs text-blue-600">Equipment & Consumables</p>
                <p className="text-xs font-bold font-mono text-blue-800">{fmt(equipView)}{suffix}</p>
              </div>
              <div className="bg-navy-50 rounded-lg p-2 border border-navy-100 text-center">
                <p className="text-xs text-navy-600">Total</p>
                <p className="text-xs font-bold font-mono text-navy-800">{fmt(labourView+equipView)}{suffix}</p>
              </div>
            </div>
          );
        })()}

        {myTeams.length === 0 ? (
          <EmptyState title="No resource teams" description={`Add teams for this ${discipline} discipline.`}
            action={canEdit ? <Button size="xs" onClick={openAddTeam}>Add First Team</Button> : undefined} />
        ) : (
          myTeams.map(team => {
            const members = project.teamMembers.filter(m => m.teamId === team.id);
            const equip   = project.equipment.filter(e => e.teamId === team.id);
            const resources = project.consumables ?? [];
            const cost    = myCosts.find(c => c.teamId === team.id);
            const teamRate = calcTeamProductionRate(team, project.scopes);
            return (
              <div key={team.id} className="border border-gray-100 rounded-xl overflow-hidden mb-2">
                {/* Team header */}
                <div className="flex items-center justify-between px-3 py-2 bg-gray-50 border-b border-gray-100">
                  <div>
                    <p className="text-xs font-semibold text-gray-800">{team.name}</p>
                    <p className="text-xs text-gray-400">
                      {members.reduce((s, m) => s + m.count, 0)} personnel · {equip.length} equipment · {resources.filter(r=>r.teamId===team.id).length} resources
                      {cost && <span className="ml-2 font-mono font-semibold text-navy-600">{fmt(cost.total)}</span>}
                    </p>
                  </div>
                  {canEdit && (
                    <div className="flex gap-1">
                      <button onClick={() => openEditTeam(team)} className="p-1 text-gray-300 hover:text-navy-600 rounded">
                        <svg className="w-3 h-3" fill="none" viewBox="0 0 24 24" stroke="currentColor"><path strokeLinecap="round" strokeLinejoin="round" strokeWidth={1.5} d="M11 5H6a2 2 0 00-2 2v11a2 2 0 002 2h11a2 2 0 002-2v-5m-1.414-9.414a2 2 0 112.828 2.828L11.828 15H9v-2.828l8.586-8.586z" /></svg>
                      </button>
                      <button onClick={() => deleteResourceTeam(team.id)} className="p-1 text-gray-300 hover:text-red-500 rounded">
                        <svg className="w-3 h-3" fill="none" viewBox="0 0 24 24" stroke="currentColor"><path strokeLinecap="round" strokeLinejoin="round" strokeWidth={1.5} d="M19 7l-.867 12.142A2 2 0 0116.138 21H7.862a2 2 0 01-1.995-1.858L5 7m5 4v6m4-6v6m1-10V4a1 1 0 00-1-1h-4a1 1 0 00-1 1v3M4 7h16" /></svg>
                      </button>
                    </div>
                  )}
                </div>

                {/* Central Estimated Daily Output — derived from the scope(s)
                    this team is linked to; the single source of truth for every
                    Per m² / Lump Sum figure below (personnel, equipment, resources).
                    Sticky so the team's identity (name + rate) stays visible as a
                    permanent section tag while scrolling through the Personnel /
                    Equipment / Resources tables underneath it. */}
                <div className="sticky top-0 z-10 shadow-sm">
                  <div className="px-3 py-1.5 bg-gray-50 border-b border-gray-100 flex items-center justify-between">
                    <p className="text-xs font-semibold text-gray-800 truncate">{team.name}</p>
                    {cost && <span className="font-mono font-semibold text-navy-600 text-xs flex-shrink-0 ml-2">{fmt(cost.total)}</span>}
                  </div>
                  <div className={`px-3 py-1.5 text-xs font-semibold text-center ${teamRate>0?'bg-amber-100 text-amber-800':'bg-gray-100 text-gray-400'}`}>
                    Estimated Daily Output: {teamRate>0?`${teamRate.toLocaleString()} m²/day`:'not set — using total project scope area as a fallback'}
                  </div>
                </div>

                <div className="p-2.5 space-y-3">
                  {/* Personnel table — hidden for disciplines (e.g. the general
                      "Resources" tab) where manpower is tracked in a Painting/
                      Insulation tab instead, so this panel shows only Equipment
                      & Consumables. */}
                  {!hidePersonnel && <div>
                    <div className="flex items-center justify-between mb-1">
                      <p className="text-xs font-semibold text-gray-400 uppercase tracking-wider">Personnel</p>
                      {canEdit && <Button variant="ghost" size="xs" onClick={() => openAddMember(team.id)}>+ Add</Button>}
                    </div>
                    {members.length === 0 ? <p className="text-xs text-gray-300">None added</p> : (
                      <table className="w-full">
                        <thead>
                          <tr className="border-b border-gray-100">
                            <th className="text-left py-1 text-xs text-gray-400">Role</th>
                            <th className="text-right py-1 text-xs text-gray-400">No.</th>
                            <th className="text-right py-1 text-xs text-gray-400">Rate/Day</th>
                            <th className="text-right py-1 text-xs text-gray-400">Days</th>
                            <th className="text-right py-1 text-xs text-gray-400 text-green-600">Total</th>
                            {canEdit && <th className="w-8" />}
                          </tr>
                        </thead>
                        <tbody>
                          {members.map(m => {
                            const mv = viewValue(m.count * m.dailyRate, m.durationDays, teamRate);
                            return (
                            <tr key={m.id} className="border-t border-gray-50 hover:bg-gray-50">
                              <td className="py-1 text-xs text-gray-700">{m.role}</td>
                              <td className="py-1 text-xs text-right font-mono">{m.count}</td>
                              <td className="py-1 text-xs text-right font-mono text-gray-600">{fmt(m.dailyRate)}</td>
                              <td className="py-1 text-xs text-right text-gray-500">{m.durationDays}d</td>
                              <td className="py-1 text-xs text-right font-mono font-semibold text-green-700">{fmt(mv.value)}{mv.suffix}</td>
                              {canEdit && (
                                <td className="py-1">
                                  <div className="flex gap-0.5">
                                    <button onClick={() => openEditMember(m)} className="p-0.5 text-gray-300 hover:text-navy-600 rounded"><svg className="w-3 h-3" fill="none" viewBox="0 0 24 24" stroke="currentColor"><path strokeLinecap="round" strokeLinejoin="round" strokeWidth={1.5} d="M11 5H6a2 2 0 00-2 2v11a2 2 0 002 2h11a2 2 0 002-2v-5m-1.414-9.414a2 2 0 112.828 2.828L11.828 15H9v-2.828l8.586-8.586z" /></svg></button>
                                    <button onClick={() => deleteTeamMember(m.id)} className="p-0.5 text-gray-300 hover:text-red-500 rounded"><svg className="w-3 h-3" fill="none" viewBox="0 0 24 24" stroke="currentColor"><path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M6 18L18 6M6 6l12 12" /></svg></button>
                                  </div>
                                </td>
                              )}
                            </tr>
                          );})}
                        </tbody>
                        <tfoot>
                          <tr className="border-t border-gray-200 bg-green-50">
                            <td colSpan={4} className="py-1 text-xs font-semibold text-gray-500 pl-1">Labour subtotal{rateView!=='daily'&&<span className="font-normal opacity-70"> ({rateView==='per_m2'?'combined per m²':'lump sum, total scope area'})</span>}</td>
                            <td className="py-1 text-right text-xs font-bold font-mono text-green-700">
                              {(() => { const v = members.reduce((s,m)=>s+viewValue(m.count*m.dailyRate,m.durationDays,teamRate).value,0); return <>{fmt(v)}{rateView==='per_m2'?'/m²':''}</>; })()}
                            </td>
                            {canEdit && <td />}
                          </tr>
                        </tfoot>
                      </table>
                    )}
                  </div>}

                  {/* Equipment table */}
                  <div>
                    <div className="flex items-center justify-between mb-1">
                      <p className="text-xs font-semibold text-gray-400 uppercase tracking-wider">Equipment & Plant</p>
                      {canEdit && <Button variant="ghost" size="xs" onClick={() => openAddEquip(team.id)}>+ Add</Button>}
                    </div>
                    {equip.length === 0 ? <p className="text-xs text-gray-300">None added</p> : (
                      <table className="w-full">
                        <thead>
                          <tr className="border-b border-gray-100">
                            <th className="text-left py-1 text-xs text-gray-400">Equipment</th>
                            <th className="text-right py-1 text-xs text-gray-400">No.</th>
                            <th className="text-right py-1 text-xs text-gray-400">Rate/Day</th>
                            <th className="text-right py-1 text-xs text-gray-400">Days</th>
                            <th className="text-right py-1 text-xs text-gray-400 text-blue-600">Total</th>
                            {canEdit && <th className="w-8" />}
                          </tr>
                        </thead>
                        <tbody>
                          {equip.map(e => {
                            const ev = viewValue(e.count * e.dailyRate, e.durationDays, teamRate);
                            return (
                            <tr key={e.id} className="border-t border-gray-50 hover:bg-gray-50">
                              <td className="py-1 text-xs text-gray-700">{e.name}</td>
                              <td className="py-1 text-xs text-right font-mono">{e.count}</td>
                              <td className="py-1 text-xs text-right font-mono text-gray-600">{fmt(e.dailyRate)}</td>
                              <td className="py-1 text-xs text-right text-gray-500">{e.durationDays}d</td>
                              <td className="py-1 text-xs text-right font-mono font-semibold text-blue-700">{fmt(ev.value)}{ev.suffix}</td>
                              {canEdit && (
                                <td className="py-1">
                                  <div className="flex gap-0.5">
                                    <button onClick={() => openEditEquip(e)} className="p-0.5 text-gray-300 hover:text-navy-600 rounded"><svg className="w-3 h-3" fill="none" viewBox="0 0 24 24" stroke="currentColor"><path strokeLinecap="round" strokeLinejoin="round" strokeWidth={1.5} d="M11 5H6a2 2 0 00-2 2v11a2 2 0 002 2h11a2 2 0 002-2v-5m-1.414-9.414a2 2 0 112.828 2.828L11.828 15H9v-2.828l8.586-8.586z" /></svg></button>
                                    <button onClick={() => deleteEquipment(e.id)} className="p-0.5 text-gray-300 hover:text-red-500 rounded"><svg className="w-3 h-3" fill="none" viewBox="0 0 24 24" stroke="currentColor"><path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M6 18L18 6M6 6l12 12" /></svg></button>
                                  </div>
                                </td>
                              )}
                            </tr>
                          );})}
                        </tbody>
                        <tfoot>
                          <tr className="border-t border-gray-200 bg-blue-50">
                            <td colSpan={4} className="py-1 text-xs font-semibold text-gray-500 pl-1">Equipment subtotal{rateView!=='daily'&&<span className="font-normal opacity-70"> ({rateView==='per_m2'?'combined per m²':'lump sum, total scope area'})</span>}</td>
                            <td className="py-1 text-right text-xs font-bold font-mono text-blue-700">
                              {(() => { const v = equip.reduce((s,e)=>s+viewValue(e.count*e.dailyRate,e.durationDays,teamRate).value,0); return <>{fmt(v)}{rateView==='per_m2'?'/m²':''}</>; })()}
                            </td>
                            {canEdit && <td />}
                          </tr>
                        </tfoot>
                      </table>
                    )}
                  </div>

                  {/* Consumables table */}
                  <div>
                    <div className="flex items-center justify-between mb-1">
                      <p className="text-xs font-semibold text-gray-400 uppercase tracking-wider">Consumables</p>
                      {canEdit && <Button variant="ghost" size="xs" onClick={() => openAddRes(team.id)}>+ Add</Button>}
                    </div>
                    {resources.filter(r => r.teamId === team.id).length === 0 ? <p className="text-xs text-gray-300">None added</p> : (
                      <table className="w-full">
                        <thead>
                          <tr className="border-b border-gray-100">
                            <th className="text-left py-1 text-xs text-gray-400">Item</th>
                            <th className="text-right py-1 text-xs text-gray-400">Qty/Day</th>
                            <th className="text-right py-1 text-xs text-gray-400">Unit Cost</th>
                            <th className="text-right py-1 text-xs text-gray-400">Days</th>
                            <th className="text-right py-1 text-xs text-gray-400 text-amber-600">Total</th>
                            {canEdit && <th className="w-8" />}
                          </tr>
                        </thead>
                        <tbody>
                          {resources.filter(r => r.teamId === team.id).map(r => {
                            const rv = viewValue(r.quantityPerDay * r.unitCost, r.durationDays, teamRate);
                            return (
                            <tr key={r.id} className="border-t border-gray-50 hover:bg-gray-50">
                              <td className="py-1 text-xs text-gray-700">{r.itemName}</td>
                              <td className="py-1 text-xs text-right font-mono">{r.quantityPerDay} {r.unit}</td>
                              <td className="py-1 text-xs text-right font-mono text-gray-600">{fmt(r.unitCost)}</td>
                              <td className="py-1 text-xs text-right text-gray-500">{r.durationDays}d</td>
                              <td className="py-1 text-xs text-right font-mono font-semibold text-amber-700">{fmt(rv.value)}{rv.suffix}</td>
                              {canEdit && (
                                <td className="py-1">
                                  <div className="flex gap-0.5">
                                    <button onClick={() => openEditRes(r)} className="p-0.5 text-gray-300 hover:text-navy-600 rounded"><svg className="w-3 h-3" fill="none" viewBox="0 0 24 24" stroke="currentColor"><path strokeLinecap="round" strokeLinejoin="round" strokeWidth={1.5} d="M11 5H6a2 2 0 00-2 2v11a2 2 0 002 2h11a2 2 0 002-2v-5m-1.414-9.414a2 2 0 112.828 2.828L11.828 15H9v-2.828l8.586-8.586z" /></svg></button>
                                    <button onClick={() => deleteConsumable(r.id)} className="p-0.5 text-gray-300 hover:text-red-500 rounded"><svg className="w-3 h-3" fill="none" viewBox="0 0 24 24" stroke="currentColor"><path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M6 18L18 6M6 6l12 12" /></svg></button>
                                  </div>
                                </td>
                              )}
                            </tr>
                          );})}
                        </tbody>
                        <tfoot>
                          <tr className="border-t border-gray-200 bg-amber-50">
                            <td colSpan={4} className="py-1 text-xs font-semibold text-gray-500 pl-1">Consumables subtotal{rateView!=='daily'&&<span className="font-normal opacity-70"> ({rateView==='per_m2'?'combined per m²':'lump sum, total scope area'})</span>}</td>
                            <td className="py-1 text-right text-xs font-bold font-mono text-amber-700">
                              {(() => { const v = resources.filter(r=>r.teamId===team.id).reduce((s,r)=>s+viewValue(r.quantityPerDay*r.unitCost,r.durationDays,teamRate).value,0); return <>{fmt(v)}{rateView==='per_m2'?'/m²':''}</>; })()}
                            </td>
                            {canEdit && <td />}
                          </tr>
                        </tfoot>
                      </table>
                    )}
                  </div>
                </div>
              </div>
            );
          })
        )}
      </SectionCard>

      {/* Team modal */}
      <Modal open={teamModal} onClose={() => setTeamModal(false)} title={teamEdit ? 'Edit Team' : 'Add Team'} size="sm"
        footer={<><Button variant="ghost" onClick={() => setTeamModal(false)}>Cancel</Button><Button variant="primary" onClick={saveTeam}>{teamEdit ? 'Save' : 'Add'}</Button></>}>
        <div className="space-y-3">
          <Field label="Team Name" required><input className={inp} value={teamForm.name} onChange={e => setTeamForm(f => ({ ...f, name: e.target.value }))} placeholder={`e.g. ${discipline === 'painting' ? 'Blasting & Painting Crew' : 'Insulation & Jacketing Team'}`} /></Field>
          <Field label="Description"><input className={inp} value={teamForm.description} onChange={e => setTeamForm(f => ({ ...f, description: e.target.value }))} /></Field>
          <Field label="Linked Scope(s)" hint="Link this team to one, several, or all scopes — its Estimated Daily Output is derived from whichever scope(s) you pick">
            <div className="space-y-1 max-h-40 overflow-y-auto border border-gray-200 rounded-lg p-2">
              <label className="flex items-center gap-2 text-xs text-gray-700 py-0.5 font-semibold border-b border-gray-100 pb-1 mb-1">
                <input type="checkbox" checked={teamForm.scopeIds.includes(ALL_SCOPES)} onChange={() => toggleTeamScope(ALL_SCOPES)} />
                Link to All Scopes
              </label>
              {scopeOptions.length === 0 ? <p className="text-xs text-gray-400">No scopes defined</p> : scopeOptions.map(o => (
                <label key={o.value} className={`flex items-center gap-2 text-xs py-0.5 ${teamForm.scopeIds.includes(ALL_SCOPES) ? 'text-gray-300' : 'text-gray-700'}`}>
                  <input type="checkbox" disabled={teamForm.scopeIds.includes(ALL_SCOPES)}
                    checked={teamForm.scopeIds.includes(o.value)} onChange={() => toggleTeamScope(o.value)} />
                  {o.label}
                </label>
              ))}
            </div>
          </Field>
        </div>
      </Modal>

      {/* Member modal */}
      <Modal open={memberModal} onClose={() => setMemberModal(false)} title={memberEdit ? 'Edit Personnel' : 'Add Personnel'} size="sm"
        footer={<><Button variant="ghost" onClick={() => setMemberModal(false)}>Cancel</Button><Button variant="primary" onClick={saveMember}>{memberEdit ? 'Save' : 'Add'}</Button></>}>
        <div className="space-y-3">
          <Field label="Trade / Position">
            <select className={inp} value={TRADE_OPTIONS.includes(memberForm.trade) ? memberForm.trade : '__custom__'}
              onChange={e => {
                const v = e.target.value;
                if (v === '__custom__') { setMemberForm(f => ({ ...f, trade: '', role: f.role })); return; }
                setMemberForm(f => ({ ...f, trade: v, role: v }));
              }}>
              {TRADE_OPTIONS.map(t => <option key={t} value={t}>{t}</option>)}
              <option value="__custom__">Other / User-defined…</option>
            </select>
          </Field>
          {!TRADE_OPTIONS.includes(memberForm.trade) && (
            <Field label="Custom Trade Name"><input className={inp} value={memberForm.trade} onChange={e => setMemberForm(f => ({ ...f, trade: e.target.value, role: f.role || e.target.value }))} placeholder="e.g. Grit Blaster Nozzleman" /></Field>
          )}
          <Field label="Role Description (optional)"><input className={inp} value={memberForm.role} onChange={e => setMemberForm(f => ({ ...f, role: e.target.value }))} placeholder="Custom description…" /></Field>
          <FieldRow cols={3}>
            <Field label="Count"><NumRaw className={inp} value={memberForm.count} onChange={v => {
              const count = v || 1;
              setMemberForm(f => {
                const estDuration = getEstProjectDuration(f.teamId);
                const autoDuration = estDuration > 0 ? Math.max(1, Math.round(estDuration / count)) : f.durationDays;
                // Only auto-adjust duration while adding (not editing an existing line) —
                // once a line exists its duration is a deliberate user choice.
                return { ...f, count, durationDays: memberEdit ? f.durationDays : autoDuration };
              });
            }} min={1} integer /></Field>
            <Field label={`Rate/Day (${currencyConfig.symbol})`}><NumRaw className={inp} value={memberForm.dailyRate} onChange={v => setMemberForm(f => ({ ...f, dailyRate: v }))} min={0} /></Field>
            <Field label="Duration (days)"><NumRaw className={inp} value={memberForm.durationDays} onChange={v => setMemberForm(f => ({ ...f, durationDays: v||1 }))} min={1} integer /></Field>
          </FieldRow>
          <div className="bg-green-50 p-2 rounded-lg border border-green-100 text-xs text-green-700 space-y-0.5">
            <p>Daily Labour Cost: <strong className="font-mono">{fmt(memberPerDayCost)}</strong>/day</p>
            <p>Per m² Labour Cost: <strong className="font-mono">{fmt(memberTeamRate > 0 ? memberPerDayCost / memberTeamRate : 0)}</strong> / m² <span className="opacity-70">(team rate: {memberTeamRate>0?`${memberTeamRate} m²/day`:'not set — set on the linked Scope'})</span></p>
            <p>Lump Sum Labour Cost: <strong className="font-mono">{fmt(memberTeamRate > 0 ? (memberPerDayCost / memberTeamRate) * totalScopeArea : 0)}</strong> (based on total project area)</p>
            <p className="pt-1 border-t border-green-100 mt-1">Total over duration: <strong className="font-mono">{fmt(memberPerDayCost * memberForm.durationDays)}</strong></p>
          </div>
        </div>
      </Modal>

      {/* Equipment modal */}
      <Modal open={equipModal} onClose={() => setEquipModal(false)} title={equipEdit ? 'Edit Equipment' : 'Add Equipment'} size="sm"
        footer={<><Button variant="ghost" onClick={() => setEquipModal(false)}>Cancel</Button><Button variant="primary" onClick={saveEquip}>{equipEdit ? 'Save' : 'Add'}</Button></>}>
        <div className="space-y-3">
          <Field label="Equipment Name" required><input className={inp} value={equipForm.name} onChange={e => setEquipForm(f => ({ ...f, name: e.target.value }))} placeholder="e.g. Air Compressor 375 CFM" /></Field>
          <Field label="Category">
            <select className={inp} value={equipForm.category} onChange={e => setEquipForm(f => ({ ...f, category: e.target.value }))}>
              {EQUIP_CATEGORIES.map(c => <option key={c} value={c}>{c}</option>)}
            </select>
          </Field>
          <FieldRow cols={3}>
            <Field label="Count"><NumRaw className={inp} value={equipForm.count} onChange={v => {
              const count = v || 1;
              setEquipForm(f => {
                const estDuration = getEstProjectDuration(f.teamId);
                const autoDuration = estDuration > 0 ? Math.max(1, Math.round(estDuration / count)) : f.durationDays;
                return { ...f, count, durationDays: equipEdit ? f.durationDays : autoDuration };
              });
            }} min={1} integer /></Field>
            <Field label={`Rate/Day (${currencyConfig.symbol})`}><NumRaw className={inp} value={equipForm.dailyRate} onChange={v => setEquipForm(f => ({ ...f, dailyRate: v }))} min={0} /></Field>
            <Field label="Duration (days)"><NumRaw className={inp} value={equipForm.durationDays} onChange={v => setEquipForm(f => ({ ...f, durationDays: v||1 }))} min={1} integer /></Field>
          </FieldRow>
          <div className="bg-blue-50 p-2 rounded-lg border border-blue-100 text-xs text-blue-700 space-y-0.5">
            <p>Daily Cost: <strong className="font-mono">{fmt(equipPerDayCost)}</strong>/day</p>
            <p>Per m² Cost: <strong className="font-mono">{fmt(equipTeamRate > 0 ? equipPerDayCost / equipTeamRate : 0)}</strong> / m² <span className="opacity-70">(team rate: {equipTeamRate>0?`${equipTeamRate} m²/day`:'not set — set on the linked Scope'})</span></p>
            <p>Lump Sum Cost: <strong className="font-mono">{fmt(equipTeamRate > 0 ? (equipPerDayCost / equipTeamRate) * totalScopeArea : 0)}</strong> (based on total project area)</p>
            <p className="pt-1 border-t border-blue-100 mt-1">Total over duration: <strong className="font-mono">{fmt(equipPerDayCost * equipForm.durationDays)}</strong></p>
          </div>
        </div>
      </Modal>

      {/* Resource / consumable modal */}
      <Modal open={resModal} onClose={() => setResModal(false)} title={resEdit ? 'Edit Consumable' : 'Add Consumable'} size="sm"
        footer={<><Button variant="ghost" onClick={() => setResModal(false)}>Cancel</Button><Button variant="primary" onClick={saveRes}>{resEdit ? 'Save' : 'Add'}</Button></>}>
        <div className="space-y-3">
          <Field label="Item Name" required><input className={inp} value={resForm.itemName} onChange={e => setResForm(f => ({ ...f, itemName: e.target.value }))} placeholder="e.g. Steel Grit Abrasive" /></Field>
          <FieldRow cols={2}>
            <Field label="Unit">
              <select className={inp} value={resForm.unit} onChange={e => setResForm(f => ({ ...f, unit: e.target.value }))}>
                {RESOURCE_UNITS.map(u => <option key={u} value={u}>{u}</option>)}
              </select>
            </Field>
            <Field label="Quantity / Day"><NumRaw className={inp} value={resForm.quantityPerDay} onChange={v => setResForm(f => ({ ...f, quantityPerDay: v }))} min={0} /></Field>
          </FieldRow>
          <FieldRow cols={2}>
            <Field label={`Unit Cost (${currencyConfig.symbol})`}><NumRaw className={inp} value={resForm.unitCost} onChange={v => setResForm(f => ({ ...f, unitCost: v }))} min={0} /></Field>
            <Field label="Duration (days)"><NumRaw className={inp} value={resForm.durationDays} onChange={v => setResForm(f => ({ ...f, durationDays: v||1 }))} min={1} integer /></Field>
          </FieldRow>
          <div className="bg-amber-50 p-2 rounded-lg border border-amber-100 text-xs text-amber-700 space-y-0.5">
            <p>Daily Cost: <strong className="font-mono">{fmt(resPerDayCost)}</strong>/day</p>
            <p>Per m² Cost: <strong className="font-mono">{fmt(resTeamRate > 0 ? resPerDayCost / resTeamRate : 0)}</strong> / m² <span className="opacity-70">(team rate: {resTeamRate>0?`${resTeamRate} m²/day`:'not set — set on the linked Scope'})</span></p>
            <p>Lump Sum Cost: <strong className="font-mono">{fmt(resTeamRate > 0 ? (resPerDayCost / resTeamRate) * totalScopeArea : 0)}</strong> (based on total project area)</p>
            <p className="pt-1 border-t border-amber-100 mt-1">Total over duration: <strong className="font-mono">{fmt(resPerDayCost * resForm.durationDays)}</strong></p>
          </div>
        </div>
      </Modal>
    </>
  );
};
