import React, { useMemo } from 'react';
import { useStore } from '../../store';
import { calcResourceCosts, calcSectionTotal, calcTotalScopeArea, getIncludedScopeIds, filterResourceCostsByIncludedScope, isTeamIncluded } from '../../utils/calculations';
import { useApp } from '../../context/AppContext';
import { SplitLayout, PanelLabel } from '../layout/SplitLayout';
import { ScopeDefinitionCard } from '../shared/ScopeCard';
import { ProjectSetupPanel } from '../shared/ProjectSetupPanel';
import { DisciplineResourcesPanel } from '../shared/DisciplineResourcesPanel';
import { TabActionBar } from '../shared/TabActionBar';
import { InvoiceButton, InvoiceToolbar } from '../shared/InvoiceButton';
import { DetailedFinalCostCard } from '../shared/DetailedFinalCostCard';
import { KpiCard } from '../FormField';
import { StackedBarChartCard, DonutChartCard, HorizontalBarCard, WaterfallChartCard, CHART_COLORS } from '../ChartContainer';

const RESOURCE_EXAMPLES = ['HSE / Safety Team','Project Management','Site Cleaners','QA/QC Inspection','Transport & Logistics'];

export const ResourcesTab: React.FC = () => {
  const { project, whatIf } = useStore();
  const { fmt } = useApp();

  // This tab only owns "general" discipline resources — teams not tied to
  // Painting or Insulation (e.g. HSE, PM, Cleaners). Painting/Insulation crews
  // stay in their own tabs and are intentionally excluded here.
  const generalTeams = useMemo(() => project.resourceTeams.filter(t => t.discipline === 'general'), [project.resourceTeams]);
  const generalTeamIds = useMemo(() => new Set(generalTeams.map(t => t.id)), [generalTeams]);

  const allCosts = useMemo(()=>calcResourceCosts(project,whatIf),[project,whatIf]);
  // Scope Card toggle fix: same bug as Painting/Insulation tabs (see
  // InsulationTab.tsx) — teams whose linked scope(s) are toggled off in the
  // Scope Card previously still counted toward every total/chart here.
  const includedScopeIds = useMemo(()=>getIncludedScopeIds(project),[project]);
  const includedGeneralTeams = useMemo(()=>generalTeams.filter(t=>isTeamIncluded(t,project,includedScopeIds)),[generalTeams,project,includedScopeIds]);
  const generalCosts = useMemo(() => filterResourceCostsByIncludedScope(allCosts,project,includedScopeIds).filter(c => generalTeamIds.has(c.teamId)), [allCosts, generalTeamIds, project, includedScopeIds]);
  const totalLab = generalCosts.reduce((s,c)=>s+c.labourCost,0);
  const totalEq  = generalCosts.reduce((s,c)=>s+c.equipmentCost,0);
  const totalRes = generalCosts.reduce((s,c)=>s+c.total,0);
  const secTotal = useMemo(()=>calcSectionTotal(totalRes,project,whatIf),[totalRes,project,whatIf]);
  const totalHeads = useMemo(()=>project.teamMembers.filter(m=>includedGeneralTeams.some(t=>t.id===m.teamId)).reduce((s,m)=>s+m.count,0),[project.teamMembers,includedGeneralTeams]);
  const totalManDays = useMemo(()=>project.teamMembers.filter(m=>includedGeneralTeams.some(t=>t.id===m.teamId)).reduce((s,m)=>s+m.count*m.durationDays,0),[project.teamMembers,includedGeneralTeams]);
  const includedGeneralEquip = useMemo(()=>project.equipment.filter(e=>includedGeneralTeams.some(t=>t.id===e.teamId)),[project.equipment,includedGeneralTeams]);

  const scopes = project.scopes.filter(s => s.tab === 'resources');
  const scopeOpts = scopes.map(s => ({ value: s.id, label: s.name }));
  const totalProjectArea = calcTotalScopeArea(project, includedScopeIds); // Per m² divisor — Resources aren't tied to their own area
  // Only included scopes are listed so this table's own footer Total stays
  // consistent with TOTAL DUE — see InsulationTab.tsx's scopeSummary.
  const scopeSummary = scopes.filter(sc=>includedScopeIds.has(sc.id)).map(sc => {
    const teams = generalTeams.filter(t => {
      const ids = t.scopeIds && t.scopeIds.length ? t.scopeIds : (t.scopeId ? [t.scopeId] : []);
      return ids.includes(sc.id);
    });
    const cost = generalCosts.filter(c => teams.some(t => t.id === c.teamId)).reduce((s, c) => s + c.total, 0);
    return { name: sc.name, cost };
  });

  const teamBar = useMemo(()=>includedGeneralTeams.map(t=>{
    const c=generalCosts.find(x=>x.teamId===t.id);
    return{name:t.name.slice(0,14),Labour:c?.labourCost??0,Equipment:c?.equipmentCost??0};
  }),[includedGeneralTeams,generalCosts]);

  const roleBar = useMemo(()=>{
    const a:Record<string,number>={};
    const includedMembers = project.teamMembers.filter(m=>includedGeneralTeams.some(t=>t.id===m.teamId));
    includedMembers.forEach(m=>{a[m.role]=(a[m.role]??0)+m.count;});
    return Object.entries(a).map(([name,value])=>({name,value})).sort((a,b)=>b.value-a.value).slice(0,8);
  },[project.teamMembers,includedGeneralTeams]);

  const equipBar = useMemo(()=>includedGeneralEquip.map(e=>({
    name:e.name.slice(0,20),value:e.count*e.dailyRate*e.durationDays
  })).sort((a,b)=>b.value-a.value).slice(0,8),[includedGeneralEquip]);

  const waterfall=[{name:'Labour',value:totalLab},{name:'Equipment',value:totalEq},{name:'Overhead',value:secTotal.overhead},{name:'Profit',value:secTotal.profit},{name:'Contingency',value:secTotal.contingency},...(project.vatEnabled?[{name:`VAT ${project.vatPercent}%`,value:secTotal.vat}]:[]),{name:'TOTAL',value:secTotal.grandTotal,isTotal:true}];

  const Left = <>
    <PanelLabel label="Input — General Resources" right={<TabActionBar tab="resources" itemLabel="general resources"/>}/>
    <ProjectSetupPanel defaultOpen={false}/>
    <ScopeDefinitionCard tab="resources" title="Resource Scopes" description="General resource scopes not tied to a discipline" examples={RESOURCE_EXAMPLES}/>
    <div className="bg-blue-50 border border-blue-100 rounded-xl p-3 text-xs text-blue-700">
      <p className="font-semibold mb-1">ℹ Discipline-specific resources</p>
      <p>Painting crews are managed in the <strong>Painting tab → Resources & Manpower</strong> section.</p>
      <p className="mt-1">Insulation crews are managed in the <strong>Insulation tab → Resources & Manpower</strong> section.</p>
      <p className="mt-1">This tab is for resources <strong>not directly tied</strong> to Painting or Insulation — e.g. HSE, PM, Cleaners.</p>
    </div>
    <DisciplineResourcesPanel discipline="general" scopeOptions={scopeOpts} hidePersonnel/>
  </>;

  const Right = <>
    <PanelLabel label="Live Results — All Resources"/>
    <div className="grid grid-cols-2 xl:grid-cols-4 gap-2">
      <KpiCard label="Resources Total" value={fmt(secTotal.grandTotal)} sub={project.vatEnabled?`incl VAT`:'excl VAT'} color="teal"/>
      <KpiCard label="Labour" value={fmt(totalLab)} sub={`${totalHeads} personnel`} color="green"/>
      <KpiCard label="Equipment" value={fmt(totalEq)} sub={`${includedGeneralEquip.length} items`} color="blue"/>
      <KpiCard label="Man-Days" value={totalManDays.toLocaleString()} sub="total duration" color="navy"/>
    </div>
    <WaterfallChartCard title="Resources Cost Build-Up" data={waterfall} height={220}/>
    {teamBar.length>0?<StackedBarChartCard title="Labour vs Equipment by Team" data={teamBar} keys={[{key:'Labour',label:'Labour',color:CHART_COLORS.green},{key:'Equipment',label:'Equipment',color:CHART_COLORS.blue}]} height={220}/>:<div className="bg-white rounded-xl border border-gray-100 p-8 text-center"><p className="text-xs text-gray-400">No resource teams defined</p></div>}
    <div className="grid grid-cols-1 xl:grid-cols-2 gap-3">
      <DonutChartCard title="Labour vs Equipment Split" data={[{name:'Labour',value:totalLab},{name:'Equipment',value:totalEq}].filter(d=>d.value>0)} height={200} innerRadius={50}/>
      {roleBar.length>0&&<HorizontalBarCard title="Headcount by Role" data={roleBar} formatter={v=>`${v} pax`} color={CHART_COLORS.teal} height={Math.max(160,roleBar.length*32+80)}/>}
    </div>
    {equipBar.length>0&&<HorizontalBarCard title="Equipment Cost Ranking" data={equipBar} color={CHART_COLORS.amber} height={Math.max(160,equipBar.length*32+80)}/>}
    {/* Detailed Final Cost — Lump Sum / Per m² / Daily Rate always visible, plus Scope Summary */}
    <DetailedFinalCostCard
      title="Resources"
      invoiceNumber={project.meta.projectNumber}
      totalArea={totalProjectArea}
      totalManDays={totalManDays}
      scopeRows={scopeSummary}
      lines={[
        { label: 'Labour Total', value: totalLab },
        { label: 'Equipment Total', value: totalEq },
        { label: 'Overhead', value: secTotal.overhead },
        { label: 'Profit', value: secTotal.profit },
        { label: 'Contingency', value: secTotal.contingency },
        ...(project.vatEnabled ? [{ label: `VAT ${project.vatPercent}%`, value: secTotal.vat }] : []),
        { label: 'TOTAL DUE', value: secTotal.grandTotal, emphasis: true, accent: true },
      ]}
      generateButton={<InvoiceButton section="resources" size="sm" variant="primary" label="Generate PDF"/>}
    />
  </>;

  return <SplitLayout left={Left} right={Right} toolbar={<InvoiceToolbar section="resources"/>}/>;
};
