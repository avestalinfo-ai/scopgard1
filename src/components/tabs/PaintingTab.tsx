import React, { useState, useMemo } from 'react';
import { useStore } from '../../store';
import {
  calcPaintingCosts, calcDisciplineResourceCosts,
  calcSectionTotal, calcSystemCostPerM2, getIncludedScopeIds, filterCostsByIncludedScope,
} from '../../utils/calculations';
import { useApp } from '../../context/AppContext';
import { SplitLayout, PanelLabel } from '../layout/SplitLayout';
import { ScopeDefinitionCard } from '../shared/ScopeCard';
import { ProjectSetupPanel } from '../shared/ProjectSetupPanel';
import { DisciplineResourcesPanel } from '../shared/DisciplineResourcesPanel';
import { TabActionBar } from '../shared/TabActionBar';
import { PaintingSystemBuilder } from '../shared/PaintingSystemBuilder';
import { ExcelImportModal } from '../shared/ExcelImportModal';
import { InvoiceButton, InvoiceToolbar } from '../shared/InvoiceButton';
import { DetailedFinalCostCard } from '../shared/DetailedFinalCostCard';
import { SectionCard, Field, FieldRow, KpiCard, NumRaw } from '../FormField';
import { Button, Modal, EmptyState, Badge } from '../shared/UI';
import {
  GroupedBarChartCard, DonutChartCard, AreaChartCard,
  HorizontalBarCard, WaterfallChartCard, CHART_COLORS,
} from '../ChartContainer';
import type { PaintingItem } from '../../types';

const BLAST = ['Sa 2.5','Sa 3.0','St 3','Sa 2.0','SSPC-SP6','SSPC-SP10','Hand Tool (St 2)'];
const PAINT_EX = ['Internal Tank Coating','External Structural Steel','Pipeline Field Joints','Vessel Exteriors'];
const MAX_SYSTEMS = 30;

export const PaintingTab: React.FC<{ visibleSection?: 'all' | 'setup' | 'scope' | 'resources' | 'final' }> = ({ visibleSection = 'all' }) => {
  const { project, can, whatIf, addPaintingItem, updatePaintingItem, deletePaintingItem,
    deletePaintingSystem } = useStore();
  const { fmt, fmtArea, units } = useApp();
  const canEdit = can('editCalculations');
  const canPrices = can('editPricesOnly');
  const canImport = can('importExcel');

  const paintCosts = useMemo(()=>calcPaintingCosts(project,whatIf),[project,whatIf]);
  // Scope Card toggle fix: see InsulationTab.tsx for the full explanation —
  // same bug, same fix. Everything that aggregates cost below now goes
  // through these filtered arrays; the editable item table keeps showing
  // every item regardless of scope inclusion.
  const includedScopeIds = useMemo(()=>getIncludedScopeIds(project),[project]);
  const includedPaintingItems = useMemo(()=>project.paintingItems.filter(p=>includedScopeIds.has(p.scopeId)),[project.paintingItems,includedScopeIds]);
  const paintCostsIncluded = useMemo(()=>filterCostsByIncludedScope(paintCosts,project.paintingItems,includedScopeIds),[paintCosts,project.paintingItems,includedScopeIds]);
  const resCosts   = useMemo(()=>calcDisciplineResourceCosts(project,whatIf,'painting',includedScopeIds),[project,whatIf,includedScopeIds]);
  const paintSub   = paintCostsIncluded.reduce((s,c)=>s+c.total,0);
  const secTotal   = useMemo(()=>calcSectionTotal(paintSub+resCosts.total,project,whatIf),[paintSub,resCosts,project,whatIf]);
  const totMat     = paintCostsIncluded.reduce((s,c)=>s+c.materialCost,0);
  const totLab     = resCosts.labourCost;
  const totAbr     = paintCostsIncluded.reduce((s,c)=>s+c.abrasiveCost,0);
  const totArea    = includedPaintingItems.reduce((s,p)=>s+p.surfaceArea,0);
  const totLitres  = paintCostsIncluded.reduce((s,c)=>s+c.totalPaintLitres,0);
  const totAbrKg   = paintCostsIncluded.reduce((s,c)=>s+c.totalAbrasiveKg,0);
  const scopes     = project.scopes.filter(s=>s.tab==='painting');
  const scopeOpts  = scopes.map(s=>({value:s.id,label:s.name}));
  const sysOpts    = project.paintingSystems.map(s=>({value:s.id,label:s.name}));
  const paintTeamIds  = new Set(project.resourceTeams.filter(t=>t.discipline==='painting').map(t=>t.id));
  const totManDays    = project.teamMembers.filter(m=>paintTeamIds.has(m.teamId)).reduce((s,m)=>s+m.count*m.durationDays,0);
  // Only included scopes are listed so this table's own footer Total stays
  // consistent with TOTAL DUE — see InsulationTab.tsx's scopeSummary for
  // the same reasoning.
  const scopeSummary  = scopes.filter(sc=>includedScopeIds.has(sc.id)).map(sc=>{
    const items = project.paintingItems.filter(p=>p.scopeId===sc.id);
    const cost  = paintCosts.filter(c=>items.some(p=>p.id===c.itemId)).reduce((s,c)=>s+c.total,0);
    const area  = items.reduce((s,p)=>s+p.surfaceArea,0);
    return { name: sc.name, area, cost };
  });

  const barData  = useMemo(()=>includedPaintingItems.map(i=>{const c=paintCosts.find(x=>x.itemId===i.id);return{name:i.description.slice(0,16),Material:c?.materialCost??0,Labour:c?.labourCost??0}}),[includedPaintingItems,paintCosts]);
  const donut    = useMemo(()=>{const a:Record<string,number>={};includedPaintingItems.forEach(i=>{const sc=project.scopes.find(s=>s.id===i.scopeId)?.name??'Other';const c=paintCosts.find(x=>x.itemId===i.id);a[sc]=(a[sc]??0)+(c?.total??0)});return Object.entries(a).map(([name,value])=>({name,value}));},[includedPaintingItems,project.scopes,paintCosts]);
  const cumul    = useMemo(()=>{let r=0;return includedPaintingItems.map((_,i)=>{const c=paintCostsIncluded[i];r+=(c?.total??0);return{name:`#${i+1}`,value:r}});},[includedPaintingItems,paintCostsIncluded]);
  const sysCost  = useMemo(()=>{const a:Record<string,number>={};includedPaintingItems.forEach(i=>{const s=project.paintingSystems.find(x=>x.id===i.paintingSystemId)?.name.split('—')[0].trim()??'?';const c=paintCosts.find(x=>x.itemId===i.id);a[s]=(a[s]??0)+(c?.total??0)});return Object.entries(a).map(([name,value])=>({name,value})).sort((a,b)=>b.value-a.value).slice(0,6);},[includedPaintingItems,project.paintingSystems,paintCosts]);
  const waterfall= [{name:'Paint',value:totMat-totAbr},{name:'Abrasive',value:totAbr},{name:'Labour',value:totLab},{name:'Equipment',value:resCosts.equipmentCost},{name:'Overhead',value:secTotal.overhead},{name:'Profit',value:secTotal.profit},{name:'Contingency',value:secTotal.contingency},...(project.vatEnabled?[{name:`VAT ${project.vatPercent}%`,value:secTotal.vat}]:[]),{name:'TOTAL',value:secTotal.grandTotal,isTotal:true}];

  // painting item modal
  const mkPi=():Omit<PaintingItem,'id'>=>({scopeId:scopes[0]?.id??'',description:'',surfaceArea:0,paintingSystemId:project.paintingSystems[0]?.id??'',wastagePercent:0,labourRate:0,blastStandard:'Sa 2.5',notes:''});
  const [piModal,setPiModal]=useState(false);const [piEdit,setPiEdit]=useState<PaintingItem|null>(null);
  const [piForm,setPiForm]=useState<Omit<PaintingItem,'id'>>(mkPi());
  // Scope Surface Area is derived from the linked Scope's Surface Area (parsed
  // as a number, e.g. "4200" or "4,200 m²") rather than typed in per item.
  const parseScopeArea=(ref:string)=>{const n=parseFloat((ref||'').replace(/,/g,'').replace(/[^0-9.]/g,''));return isNaN(n)?0:n;};
  const scopeAreaFor=(scopeId:string)=>parseScopeArea(project.scopes.find(s=>s.id===scopeId)?.areaQtyRef??'');
  const openAddPi=()=>{setPiEdit(null);const f=mkPi();setPiForm({...f,surfaceArea:scopeAreaFor(f.scopeId)});setPiModal(true);};
  const openEditPi=(x:PaintingItem)=>{setPiEdit(x);setPiForm({scopeId:x.scopeId,description:x.description,surfaceArea:x.surfaceArea,paintingSystemId:x.paintingSystemId,wastagePercent:x.wastagePercent,labourRate:0,blastStandard:x.blastStandard,notes:x.notes});setPiModal(true);};
  const savePi=()=>{if(piEdit)updatePaintingItem(piEdit.id,piForm);else addPaintingItem(piForm);setPiModal(false);};

  // painting system builder
  const [sysBuilderOpen,setSysBuilderOpen]=useState(false);
  const [sysBuilderId,setSysBuilderId]=useState<string|null>(null);
  const openNewSystem=()=>{ if(project.paintingSystems.length>=MAX_SYSTEMS){alert(`Maximum ${MAX_SYSTEMS} Painting Systems per project.`);return;} setSysBuilderId(null);setSysBuilderOpen(true);};
  const openEditSystem=(id:string)=>{setSysBuilderId(id);setSysBuilderOpen(true);};
  const [copySystem,setCopySystem]=useState<any>(null);
  const loadTemplate=(sys:typeof project.paintingSystems[0])=>{
    if(project.paintingSystems.length>=MAX_SYSTEMS){alert(`Maximum ${MAX_SYSTEMS} Painting Systems per project.`);return;}
    setCopySystem({name:`Copy of ${sys.name}`,description:sys.description,surface:sys.surface,environment:sys.environment,layers:sys.layers.map(l=>({...l,id:Math.random().toString(36).slice(2,10)}))});
    setSysBuilderId(null);setSysBuilderOpen(true);
  };

  // Excel import
  const [excelModalOpen,setExcelModalOpen]=useState(false);

  const inp='w-full border border-gray-200 dark:border-navy-700 rounded-lg text-xs px-2.5 py-1.5 focus:outline-none focus:ring-2 focus:ring-navy-500 dark:focus:ring-teal-500 bg-white dark:bg-[var(--color-bg-input,#0d2359)] dark:text-navy-50 hover:border-gray-300 dark:hover:border-navy-600 transition-all';

  // Focused single-section views for the per-discipline guided pages (see
  // PaintingSetupStep/PaintingScopeStep/PaintingFinalStep) — same underlying
  // state/calculations as the full 'all' view below, just showing one part.
  if (visibleSection === 'setup') {
    return (
      <div className="h-full overflow-y-auto p-3">
        <ScopeDefinitionCard tab="painting" title="Painting Scopes" description="Define coating scopes" examples={PAINT_EX} />
      </div>
    );
  }

  if (visibleSection === 'scope') {
    return (
      <div className="h-full overflow-y-auto p-3">
        <SectionCard title="Final Cost Baseline" subtitle={`${project.paintingItems.length} items · ${fmtArea(totArea)}`} accent="teal"
          action={canEdit&&<Button variant="primary" size="xs" onClick={openAddPi} icon={<svg className="w-3 h-3" fill="none" viewBox="0 0 24 24" stroke="currentColor"><path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M12 4v16m8-8H4"/></svg>}>Add</Button>}>
          {project.paintingItems.length===0?<EmptyState title="No painting items" action={canEdit?<Button size="sm" onClick={openAddPi}>Add First Item</Button>:undefined}/>:
          <div className="overflow-x-auto"><table className="w-full min-w-[500px]">
            <thead><tr className="border-b border-gray-100 dark:border-navy-700">
              <th className="text-left py-1.5 text-xs font-semibold text-gray-400 dark:text-navy-400">Description</th>
              <th className="text-right py-1.5 text-xs font-semibold text-gray-400 dark:text-navy-400">Area({units.area})</th>
              <th className="text-left py-1.5 text-xs font-semibold text-gray-400 dark:text-navy-400 hidden md:table-cell">System</th>
              <th className="text-right py-1.5 text-xs font-semibold text-gray-400 dark:text-navy-400">Material</th>
              <th className="text-right py-1.5 text-xs font-semibold text-gray-400 dark:text-navy-400">Total</th>
              {canEdit&&<th className="w-8" />}
            </tr></thead>
            <tbody>{project.paintingItems.map(item=>{
              const c=paintCosts.find(x=>x.itemId===item.id);
              const sys=project.paintingSystems.find(s=>s.id===item.paintingSystemId);
              const included=includedScopeIds.has(item.scopeId);
              return <tr key={item.id} className={`border-t border-gray-50 dark:border-navy-700/50 hover:bg-gray-50 dark:hover:bg-navy-700/40 ${!included?'opacity-40':''}`}>
                <td className="py-1.5 text-xs text-gray-700 dark:text-navy-100">{item.description}</td>
                <td className="py-1.5 text-xs text-right font-mono">{fmtArea(item.surfaceArea)}</td>
                <td className="py-1.5 text-xs text-gray-500 dark:text-navy-300 hidden md:table-cell truncate max-w-[140px]">{sys?.name??'—'}</td>
                <td className="py-1.5 text-xs text-right font-mono text-blue-600">{fmt(c?.materialCost??0)}</td>
                <td className="py-1.5 text-xs text-right font-mono font-semibold">{fmt(c?.total??0)}</td>
                {canEdit&&<td><div className="flex gap-0.5">
                  <button onClick={()=>openEditPi(item)} className="p-1 text-gray-300 dark:text-navy-500 hover:text-navy-600 dark:hover:text-teal-400 rounded"><svg className="w-3 h-3" fill="none" viewBox="0 0 24 24" stroke="currentColor"><path strokeLinecap="round" strokeLinejoin="round" strokeWidth={1.5} d="M11 5H6a2 2 0 00-2 2v11a2 2 0 002 2h11a2 2 0 002-2v-5m-1.414-9.414a2 2 0 112.828 2.828L11.828 15H9v-2.828l8.586-8.586z"/></svg></button>
                  <button onClick={()=>deletePaintingItem(item.id)} className="p-1 text-gray-300 dark:text-navy-500 hover:text-red-500 rounded"><svg className="w-3 h-3" fill="none" viewBox="0 0 24 24" stroke="currentColor"><path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M6 18L18 6M6 6l12 12"/></svg></button>
                </div></td>}
              </tr>;
            })}</tbody>
            <tfoot><tr className="border-t-2 border-gray-200 dark:border-navy-600 bg-gray-50 dark:bg-navy-900">
              <td className="py-1.5 text-xs font-semibold text-gray-600 dark:text-navy-200">Totals</td>
              <td className="py-1.5 text-xs text-right font-mono font-semibold text-gray-600 dark:text-navy-200">{fmtArea(totArea)}</td>
              <td className="hidden md:table-cell"/>
              <td className="py-1.5 text-xs text-right font-mono font-bold text-blue-600">{fmt(totMat)}</td>
              <td className="py-1.5 text-xs text-right font-mono font-bold text-gray-800 dark:text-navy-50">{fmt(paintSub)}</td>
              {canEdit&&<td/>}
            </tr></tfoot>
          </table></div>}
        </SectionCard>
        <Modal open={piModal} onClose={()=>setPiModal(false)} title={piEdit?'Edit Scope Item':'Add Painting Item'} size="md"
          footer={<><Button variant="ghost" onClick={()=>setPiModal(false)}>Cancel</Button><Button variant="primary" onClick={savePi}>{piEdit?'Save':'Add'}</Button></>}>
          <div className="space-y-3">
            <Field label="Description" required><input className={inp} value={piForm.description} onChange={e=>setPiForm(f=>({...f,description:e.target.value}))} placeholder="e.g. Tank T-01 External"/></Field>
            <FieldRow>
              <Field label="Scope"><select className={inp} value={piForm.scopeId} onChange={e=>{const scopeId=e.target.value;setPiForm(f=>({...f,scopeId,surfaceArea:scopeAreaFor(scopeId)}));}}>{scopeOpts.length?scopeOpts.map(o=><option key={o.value} value={o.value}>{o.label}</option>):<option value="">Add a scope first</option>}</select></Field>
              <Field label="Blast Standard"><select className={inp} value={piForm.blastStandard} onChange={e=>setPiForm(f=>({...f,blastStandard:e.target.value}))}>{BLAST.map(b=><option key={b} value={b}>{b}</option>)}</select></Field>
            </FieldRow>
            <FieldRow>
              <Field label="Scope Surface Area" hint="Defaults from the linked Scope, but can be overridden for this item">
                <NumRaw className={inp} value={piForm.surfaceArea} min={0} step={0.01} onChange={v=>setPiForm(f=>({...f,surfaceArea:v}))}/>
              </Field>
              <Field label="Painting System"><select className={inp} value={piForm.paintingSystemId} onChange={e=>setPiForm(f=>({...f,paintingSystemId:e.target.value}))}>{sysOpts.map(o=><option key={o.value} value={o.value}>{o.label}</option>)}</select></Field>
            </FieldRow>
            <Field label="Item Wastage % Override" hint={`Leave 0 to use project default (${project.wastagePercent}%)`}><div className="relative flex items-center"><NumRaw className={`${inp} pr-6`} value={piForm.wastagePercent} min={0} max={50} step={1} onChange={v=>setPiForm(f=>({...f,wastagePercent:v}))}/><span className="absolute right-2 text-gray-400 dark:text-navy-400 text-xs">%</span></div></Field>
            <Field label="Notes"><input className={inp} value={piForm.notes} onChange={e=>setPiForm(f=>({...f,notes:e.target.value}))} placeholder="Optional"/></Field>
            {piForm.surfaceArea>0&&piForm.paintingSystemId&&(()=>{
              const sys=project.paintingSystems.find(s=>s.id===piForm.paintingSystemId);if(!sys)return null;
              const w=piForm.wastagePercent>0?piForm.wastagePercent:project.wastagePercent;
              const sc=calcSystemCostPerM2(sys,w);
              const mat=sc.totalMaterialCostPerM2*piForm.surfaceArea;
              return<div className="bg-teal-50 dark:bg-teal-500/10 rounded-lg p-3 border border-teal-100 dark:border-teal-500/30 grid grid-cols-2 gap-2"><div><p className="text-xs text-teal-600 dark:text-teal-300">Material</p><p className="text-sm font-bold font-mono text-teal-800 dark:text-teal-200">{fmt(mat)}</p></div><div><p className="text-xs text-teal-600 dark:text-teal-300">Total</p><p className="text-sm font-bold font-mono text-teal-800 dark:text-teal-200">{fmt(mat)}</p></div></div>;
            })()}
          </div>
        </Modal>
      </div>
    );
  }

  if (visibleSection === 'resources') {
    return (
      <div className="h-full overflow-y-auto p-3">
        <DisciplineResourcesPanel discipline="painting" scopeOptions={scopeOpts} defaultOpen/>
      </div>
    );
  }

  if (visibleSection === 'final') {
    return (
      <div className="h-full overflow-y-auto p-3 space-y-2.5">
        <p className="text-xs text-gray-400 dark:text-navy-400">Always shows the true project total (Lump Sum equivalent). Section Total = Paint + Abrasive material + crew Labour + Equipment, then Overhead/Profit/Contingency (+VAT if enabled). The Daily Rate / Per m² / Lump Sum toggle in Resources & Manpower only changes how that same total is <em>displayed</em> — it doesn't change the total itself.</p>
        <div className="grid grid-cols-2 xl:grid-cols-4 gap-2">
          <KpiCard label="Section Total" value={fmt(secTotal.grandTotal)} sub={project.vatEnabled?`incl. VAT ${project.vatPercent}%`:'excl. VAT'} color="teal"/>
          <KpiCard label="Paint + Abrasive" value={fmt(totMat)} sub={`${totLitres.toFixed(0)}L · ${totAbrKg.toFixed(0)}kg`} color="blue"/>
          <KpiCard label="Labour" value={fmt(totLab)} sub="from Resources & Manpower" color="green"/>
          <KpiCard label="Resources" value={fmt(resCosts.total)} sub="crew + equip" color="navy"/>
        </div>
        <WaterfallChartCard title="Painting Cost Build-Up" subtitle="Paint → Abrasive → Markup → Total" data={waterfall} height={250}/>
        {barData.length>0?<GroupedBarChartCard title="Material Cost per Item" data={barData} keys={[{key:'Material',label:'Material',color:CHART_COLORS.blue}]} height={220}/>:<div className="bg-white dark:bg-navy-800 rounded-xl border border-gray-100 dark:border-navy-700 p-8 text-center"><p className="text-xs text-gray-400 dark:text-navy-400">Add painting items to see charts</p></div>}
        <div className="grid grid-cols-1 xl:grid-cols-2 gap-3">
          <DonutChartCard title="Cost by Scope" data={donut.length>0?donut:[{name:'No data',value:1}]} height={200}/>
          <AreaChartCard title="Cumulative Cost" data={cumul.length>0?cumul:[{name:'—',value:0}]} color={CHART_COLORS.teal} height={200}/>
        </div>
        {sysCost.length>0&&<HorizontalBarCard title="Cost by Painting System" data={sysCost} color={CHART_COLORS.navy} height={Math.max(160,sysCost.length*34+80)}/>}
        <DetailedFinalCostCard
          title="Painting"
          invoiceNumber={project.meta.projectNumber}
          totalArea={totArea}
          totalManDays={totManDays}
          scopeRows={scopeSummary}
          showScopeSummary={false}
          lines={[
            { label: 'Paint', value: totMat - totAbr },
            { label: 'Abrasive', value: totAbr },
            { label: 'Labour', value: totLab },
            { label: 'Equipment', value: resCosts.equipmentCost },
            { label: 'Overhead', value: secTotal.overhead },
            { label: 'Profit', value: secTotal.profit },
            { label: 'Contingency', value: secTotal.contingency },
            ...(project.vatEnabled ? [{ label: `VAT ${project.vatPercent}%`, value: secTotal.vat }] : []),
            { label: 'TOTAL DUE', value: secTotal.grandTotal, emphasis: true, accent: true },
          ]}
          generateButton={<InvoiceButton section="painting" size="sm" variant="primary" label="Generate PDF"/>}
        />
      </div>
    );
  }

  const Left = <>
    <PanelLabel label="Painting & Coating — Input" right={<TabActionBar tab="painting" itemLabel="painting items"/>}/>
    <ProjectSetupPanel defaultOpen={false}/>
    <ScopeDefinitionCard tab="painting" title="Painting Scopes" description="Define coating scopes" examples={PAINT_EX}/>

    {/* Painting System Library */}
    <SectionCard title="Painting System Library" subtitle={`${project.paintingSystems.length}/${MAX_SYSTEMS} systems · up to 10 layers each`} accent="purple" collapsible defaultOpen={false}
      action={
        <div className="flex gap-1">
          {canImport && <Button variant="secondary" size="xs" onClick={()=>setExcelModalOpen(true)} icon={<svg className="w-3 h-3" fill="none" viewBox="0 0 24 24" stroke="currentColor"><path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M7 16a4 4 0 01-.88-7.903A5 5 0 1115.9 6L16 6a5 5 0 011 9.9M9 19l3 3m0 0l3-3m-3 3V10"/></svg>}>Import</Button>}
          {(canEdit||canPrices)&&<Button variant="primary" size="xs" onClick={openNewSystem} icon={<svg className="w-3 h-3" fill="none" viewBox="0 0 24 24" stroke="currentColor"><path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M12 4v16m8-8H4"/></svg>}>New System</Button>}
        </div>
      }>
      <div className="space-y-1.5 max-h-72 overflow-y-auto pr-1">
        {project.paintingSystems.map(sys=>{
          const sc=calcSystemCostPerM2(sys,project.wastagePercent);
          return <div key={sys.id} className="flex items-start justify-between gap-2 p-2 bg-gray-50 dark:bg-navy-900 rounded-lg border border-gray-100 dark:border-navy-700 hover:border-gray-200 dark:hover:border-navy-600">
            <div className="flex-1 min-w-0">
              <div className="flex items-center gap-1.5 flex-wrap">
                <p className="text-xs font-semibold text-gray-800 dark:text-navy-50">{sys.name}</p>
                {sys.isTemplate&&<Badge color="teal">Template</Badge>}
                <Badge color="gray">{sys.environment}</Badge>
                <Badge color="navy">{sys.layers.length} layers</Badge>
              </div>
              <p className="text-xs text-gray-400 dark:text-navy-400 mt-0.5">{sys.layers.map(l=>l.paintName||l.layerType).join(' → ')}</p>
              <p className="text-xs text-gray-500 dark:text-navy-300 mt-0.5">{fmt(sc.totalMaterialCostPerM2)}/m² material</p>
            </div>
            {(canEdit||canPrices)&&<div className="flex gap-1 flex-shrink-0">
              <button onClick={()=>loadTemplate(sys)} title="Copy as new" className="p-1 text-gray-300 dark:text-navy-500 hover:text-teal-600 dark:hover:text-teal-400 rounded"><svg className="w-3 h-3" fill="none" viewBox="0 0 24 24" stroke="currentColor"><path strokeLinecap="round" strokeLinejoin="round" strokeWidth={1.5} d="M8 16H6a2 2 0 01-2-2V6a2 2 0 012-2h8a2 2 0 012 2v2m-6 12h8a2 2 0 002-2v-8a2 2 0 00-2-2h-8a2 2 0 00-2 2v8a2 2 0 002 2z"/></svg></button>
              <button onClick={()=>openEditSystem(sys.id)} className="p-1 text-gray-300 dark:text-navy-500 hover:text-navy-600 dark:hover:text-teal-400 rounded"><svg className="w-3 h-3" fill="none" viewBox="0 0 24 24" stroke="currentColor"><path strokeLinecap="round" strokeLinejoin="round" strokeWidth={1.5} d="M11 5H6a2 2 0 00-2 2v11a2 2 0 002 2h11a2 2 0 002-2v-5m-1.414-9.414a2 2 0 112.828 2.828L11.828 15H9v-2.828l8.586-8.586z"/></svg></button>
              {!sys.isTemplate&&<button onClick={()=>deletePaintingSystem(sys.id)} className="p-1 text-gray-300 dark:text-navy-500 hover:text-red-500 rounded"><svg className="w-3 h-3" fill="none" viewBox="0 0 24 24" stroke="currentColor"><path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M6 18L18 6M6 6l12 12"/></svg></button>}
            </div>}
          </div>;
        })}
      </div>
    </SectionCard>

    {/* Resources embedded */}
    <DisciplineResourcesPanel discipline="painting" scopeOptions={scopeOpts}/>

    {/* Items table */}
    <SectionCard title="Painting Items" subtitle={`${project.paintingItems.length} items · ${fmtArea(totArea)}`} accent="teal"
      action={canEdit&&<Button variant="primary" size="xs" onClick={openAddPi} icon={<svg className="w-3 h-3" fill="none" viewBox="0 0 24 24" stroke="currentColor"><path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M12 4v16m8-8H4"/></svg>}>Add</Button>}>
      {project.paintingItems.length===0?<EmptyState title="No painting items" action={canEdit?<Button size="sm" onClick={openAddPi}>Add First Item</Button>:undefined}/>:
      <div className="overflow-x-auto"><table className="w-full min-w-[500px]">
        <thead><tr className="border-b border-gray-100 dark:border-navy-700">
          <th className="text-left py-1.5 text-xs font-semibold text-gray-400 dark:text-navy-400">Description</th>
          <th className="text-right py-1.5 text-xs font-semibold text-gray-400 dark:text-navy-400">Area({units.area})</th>
          <th className="text-left py-1.5 text-xs font-semibold text-gray-400 dark:text-navy-400 hidden md:table-cell">System</th>
          <th className="text-right py-1.5 text-xs font-semibold text-gray-400 dark:text-navy-400">Mat.</th>
          <th className="text-right py-1.5 text-xs font-semibold text-gray-400 dark:text-navy-400">Total</th>
          {canEdit&&<th className="w-12"/>}
        </tr></thead>
        <tbody>{project.paintingItems.map(item=>{
          const c=paintCosts.find(x=>x.itemId===item.id);
          const sc=project.scopes.find(s=>s.id===item.scopeId);
          return <tr key={item.id} className="border-t border-gray-50 dark:border-navy-700/50 hover:bg-gray-50 dark:hover:bg-navy-700/40">
            <td className="py-1.5 text-xs"><p className="font-medium text-gray-800 dark:text-navy-50 truncate max-w-[100px]">{item.description}</p><p className="text-gray-400">{sc?.name??'—'} · {item.blastStandard}</p></td>
            <td className="py-1.5 text-xs text-right font-mono text-gray-600 dark:text-navy-200">{fmtArea(item.surfaceArea)}</td>
            <td className="py-1.5 text-xs text-gray-500 dark:text-navy-300 hidden md:table-cell truncate max-w-[70px]">{project.paintingSystems.find(s=>s.id===item.paintingSystemId)?.name.split('—')[0].trim()??'—'}</td>
            <td className="py-1.5 text-xs text-right font-mono text-blue-600">{c?fmt(c.materialCost):'—'}</td>
            <td className="py-1.5 text-xs text-right font-mono font-semibold text-gray-800 dark:text-navy-50">{c?fmt(c.total):'—'}</td>
            {canEdit&&<td><div className="flex gap-0.5">
              <button onClick={()=>openEditPi(item)} className="p-1 text-gray-300 dark:text-navy-500 hover:text-navy-600 dark:hover:text-teal-400 rounded"><svg className="w-3 h-3" fill="none" viewBox="0 0 24 24" stroke="currentColor"><path strokeLinecap="round" strokeLinejoin="round" strokeWidth={1.5} d="M11 5H6a2 2 0 00-2 2v11a2 2 0 002 2h11a2 2 0 002-2v-5m-1.414-9.414a2 2 0 112.828 2.828L11.828 15H9v-2.828l8.586-8.586z"/></svg></button>
              <button onClick={()=>deletePaintingItem(item.id)} className="p-1 text-gray-300 dark:text-navy-500 hover:text-red-500 rounded"><svg className="w-3 h-3" fill="none" viewBox="0 0 24 24" stroke="currentColor"><path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M6 18L18 6M6 6l12 12"/></svg></button>
            </div></td>}
          </tr>;
        })}</tbody>
        <tfoot><tr className="border-t-2 border-gray-200 dark:border-navy-600 bg-gray-50 dark:bg-navy-900">
          <td className="py-1.5 text-xs font-semibold text-gray-600 dark:text-navy-200">Totals</td>
          <td className="py-1.5 text-xs text-right font-mono font-semibold text-gray-600 dark:text-navy-200">{fmtArea(totArea)}</td>
          <td className="hidden md:table-cell"/>
          <td className="py-1.5 text-xs text-right font-mono font-bold text-blue-600">{fmt(totMat)}</td>
          <td className="py-1.5 text-xs text-right font-mono font-bold text-gray-800 dark:text-navy-50">{fmt(paintSub)}</td>
          {canEdit&&<td/>}
        </tr></tfoot>
      </table></div>}
    </SectionCard>
  </>;

  const Right = <>
    <PanelLabel label="Live Results — Painting"/>
    <p className="text-xs text-gray-400 dark:text-navy-400 -mt-1">Always shows the true project total (Lump Sum equivalent). Section Total = Paint + Abrasive material + crew Labour + Equipment, then Overhead/Profit/Contingency (+VAT if enabled). The Daily Rate / Per m² / Lump Sum toggle in Resources & Manpower only changes how that same total is <em>displayed</em> — it doesn't change the total itself.</p>
    <div className="grid grid-cols-2 xl:grid-cols-4 gap-2">
      <KpiCard label="Section Total" value={fmt(secTotal.grandTotal)} sub={project.vatEnabled?`incl. VAT ${project.vatPercent}%`:'excl. VAT'} color="teal"/>
      <KpiCard label="Paint + Abrasive" value={fmt(totMat)} sub={`${totLitres.toFixed(0)}L · ${totAbrKg.toFixed(0)}kg`} color="blue"/>
      <KpiCard label="Labour" value={fmt(totLab)} sub="from Resources & Manpower" color="green"/>
      <KpiCard label="Resources" value={fmt(resCosts.total)} sub="crew + equip" color="navy"/>
    </div>
    <WaterfallChartCard title="Painting Cost Build-Up" subtitle="Paint → Abrasive → Markup → Total" data={waterfall} height={250}/>
    {barData.length>0?<GroupedBarChartCard title="Material Cost per Item" data={barData} keys={[{key:'Material',label:'Material',color:CHART_COLORS.blue}]} height={220}/>:<div className="bg-white dark:bg-navy-800 rounded-xl border border-gray-100 dark:border-navy-700 p-8 text-center"><p className="text-xs text-gray-400 dark:text-navy-400">Add painting items to see charts</p></div>}
    <div className="grid grid-cols-1 xl:grid-cols-2 gap-3">
      <DonutChartCard title="Cost by Scope" data={donut.length>0?donut:[{name:'No data',value:1}]} height={200}/>
      <AreaChartCard title="Cumulative Cost" data={cumul.length>0?cumul:[{name:'—',value:0}]} color={CHART_COLORS.teal} height={200}/>
    </div>
    {sysCost.length>0&&<HorizontalBarCard title="Cost by Painting System" data={sysCost} color={CHART_COLORS.navy} height={Math.max(160,sysCost.length*34+80)}/>}
    {/* Detailed Final Cost — Lump Sum / Per m² / Daily Rate always visible, plus Scope Summary */}
    <DetailedFinalCostCard
      title="Painting"
      invoiceNumber={project.meta.projectNumber}
      totalArea={totArea}
      totalManDays={totManDays}
      scopeRows={scopeSummary}
      showScopeSummary={false}
      lines={[
        { label: 'Paint', value: totMat - totAbr },
        { label: 'Abrasive', value: totAbr },
        { label: 'Labour', value: totLab },
        { label: 'Equipment', value: resCosts.equipmentCost },
        { label: 'Overhead', value: secTotal.overhead },
        { label: 'Profit', value: secTotal.profit },
        { label: 'Contingency', value: secTotal.contingency },
        ...(project.vatEnabled ? [{ label: `VAT ${project.vatPercent}%`, value: secTotal.vat }] : []),
        { label: 'TOTAL DUE', value: secTotal.grandTotal, emphasis: true, accent: true },
      ]}
      generateButton={<InvoiceButton section="painting" size="sm" variant="primary" label="Generate PDF"/>}
    />
  </>;

  return (<>
    <SplitLayout left={Left} right={Right} toolbar={<InvoiceToolbar section="painting"/>}/>
    {/* Painting item modal */}
    <Modal open={piModal} onClose={()=>setPiModal(false)} title={piEdit?'Edit Scope Item':'Add Painting Item'} size="md"
      footer={<><Button variant="ghost" onClick={()=>setPiModal(false)}>Cancel</Button><Button variant="primary" onClick={savePi}>{piEdit?'Save':'Add'}</Button></>}>
      <div className="space-y-3">
        <Field label="Description" required><input className={inp} value={piForm.description} onChange={e=>setPiForm(f=>({...f,description:e.target.value}))} placeholder="e.g. Tank T-01 External"/></Field>
        <FieldRow>
          <Field label="Scope"><select className={inp} value={piForm.scopeId} onChange={e=>{const scopeId=e.target.value;setPiForm(f=>({...f,scopeId,surfaceArea:scopeAreaFor(scopeId)}));}}>{scopeOpts.length?scopeOpts.map(o=><option key={o.value} value={o.value}>{o.label}</option>):<option value="">Add a scope first</option>}</select></Field>
          <Field label="Blast Standard"><select className={inp} value={piForm.blastStandard} onChange={e=>setPiForm(f=>({...f,blastStandard:e.target.value}))}>{BLAST.map(b=><option key={b} value={b}>{b}</option>)}</select></Field>
        </FieldRow>
        <FieldRow>
          <Field label="Scope Surface Area" hint="Defaults from the linked Scope, but can be overridden for this item">
            <NumRaw className={inp} value={piForm.surfaceArea} min={0} step={0.01} onChange={v=>setPiForm(f=>({...f,surfaceArea:v}))}/>
          </Field>
          <Field label="Painting System"><select className={inp} value={piForm.paintingSystemId} onChange={e=>setPiForm(f=>({...f,paintingSystemId:e.target.value}))}>{sysOpts.map(o=><option key={o.value} value={o.value}>{o.label}</option>)}</select></Field>
        </FieldRow>
        <Field label="Item Wastage % Override" hint={`Leave 0 to use project default (${project.wastagePercent}%)`}><div className="relative flex items-center"><NumRaw className={`${inp} pr-6`} value={piForm.wastagePercent} min={0} max={50} step={1} onChange={v=>setPiForm(f=>({...f,wastagePercent:v}))}/><span className="absolute right-2 text-gray-400 dark:text-navy-400 text-xs">%</span></div></Field>
        <Field label="Notes"><input className={inp} value={piForm.notes} onChange={e=>setPiForm(f=>({...f,notes:e.target.value}))} placeholder="Optional"/></Field>
        {piForm.surfaceArea>0&&piForm.paintingSystemId&&(()=>{
          const sys=project.paintingSystems.find(s=>s.id===piForm.paintingSystemId);if(!sys)return null;
          const w=piForm.wastagePercent>0?piForm.wastagePercent:project.wastagePercent;
          const sc=calcSystemCostPerM2(sys,w);
          const mat=sc.totalMaterialCostPerM2*piForm.surfaceArea;
          return<div className="bg-teal-50 dark:bg-teal-500/10 rounded-lg p-3 border border-teal-100 dark:border-teal-500/30 grid grid-cols-2 gap-2"><div><p className="text-xs text-teal-600 dark:text-teal-300">Material</p><p className="text-sm font-bold font-mono text-teal-800 dark:text-teal-200">{fmt(mat)}</p></div><div><p className="text-xs text-teal-600 dark:text-teal-300">Total</p><p className="text-sm font-bold font-mono text-teal-800 dark:text-teal-200">{fmt(mat)}</p></div></div>;
        })()}
      </div>
    </Modal>

    {/* Painting system builder */}
    <PaintingSystemBuilder open={sysBuilderOpen} onClose={()=>{setSysBuilderOpen(false);setCopySystem(null);}} systemId={sysBuilderId} initialSystem={copySystem??undefined}/>

    {/* Excel import */}
    <ExcelImportModal open={excelModalOpen} onClose={()=>setExcelModalOpen(false)} type="painting"/>
  </>);
};
