import React, { useState, useMemo } from 'react';
import { useStore } from '../../store';
import { calcInsulationCosts, calcDisciplineResourceCosts, calcSectionTotal, fromDisplayArea, toDisplayArea, getIncludedScopeIds, filterCostsByIncludedScope } from '../../utils/calculations';
import { useApp } from '../../context/AppContext';
import { SplitLayout, PanelLabel } from '../layout/SplitLayout';
import { ScopeDefinitionCard } from '../shared/ScopeCard';
import { ProjectSetupPanel } from '../shared/ProjectSetupPanel';
import { DisciplineResourcesPanel } from '../shared/DisciplineResourcesPanel';
import { TabActionBar } from '../shared/TabActionBar';
import { InvoiceButton, InvoiceToolbar } from '../shared/InvoiceButton';
import { DetailedFinalCostCard } from '../shared/DetailedFinalCostCard';
import { SectionCard, Field, FieldRow, KpiCard, NumRaw } from '../FormField';
import { Button, Modal, EmptyState, Badge } from '../shared/UI';
import { GroupedBarChartCard, DonutChartCard, HorizontalBarCard, WaterfallChartCard, CHART_COLORS } from '../ChartContainer';
import type { InsulationItem, InsulationSpec } from '../../types';

const MATERIALS = [
  { value:'rock_wool',        label:'Rock Wool',         logic:'fibrous' },
  { value:'fibreglass',       label:'Fibreglass',        logic:'fibrous' },
  { value:'pu_foam',          label:'PU Foam',           logic:'foam' },
  { value:'calcium_silicate', label:'Calcium Silicate',  logic:'foam' },
  { value:'aerogel',          label:'Aerogel',           logic:'fibrous' },
  { value:'other',            label:'Other / Custom',    logic:'fibrous' },
];
const JACKETING = ['Aluminium 0.9mm','Aluminium 1.2mm','SS 304 0.6mm','SS 316 0.6mm','Galvanised Steel','PVC Cladding','HDPE'];
const ITEM_TYPES = [{value:'pipe',label:'Pipe'},{value:'vessel',label:'Vessel'},{value:'tank',label:'Tank'},{value:'duct',label:'Duct'},{value:'equipment',label:'Equipment'}];
const TYPE_ICON: Record<string,string> = {pipe:'🔩',vessel:'🫙',tank:'🛢',duct:'📦',equipment:'⚙️'};
const INS_EX = ['Hot Service Piping','Cold Service Vessels','Tank Roof Insulation','Cryogenic Lines'];

export const InsulationTab: React.FC<{ visibleSection?: 'all' | 'setup' | 'system' | 'scope' | 'resources' | 'final' }> = ({ visibleSection = 'all' }) => {
  const { project, can, whatIf, addInsulationItem, updateInsulationItem, deleteInsulationItem, addInsulationSpec, updateInsulationSpec, deleteInsulationSpec } = useStore();
  const { fmt, fmtArea, units, currencyConfig } = useApp();
  const canEdit = can('editCalculations');

  const insCosts = useMemo(()=>calcInsulationCosts(project,whatIf),[project,whatIf]);

  // Scope Card toggle fix: previously every total/chart in this tab summed
  // ALL insulation items regardless of whether their Scope was toggled off,
  // so excluding a scope changed the overall Grand Total (calcGrandTotal
  // already filtered correctly) but had NO visible effect anywhere on this
  // tab. Everything below that aggregates cost now goes through these
  // filtered arrays instead of the raw ones. The editable item table further
  // down intentionally still shows every item (including excluded-scope
  // ones) so users don't lose visibility into what they've entered.
  const includedScopeIds = useMemo(()=>getIncludedScopeIds(project),[project]);
  const includedInsulationItems = useMemo(()=>project.insulationItems.filter(i=>includedScopeIds.has(i.scopeId)),[project.insulationItems,includedScopeIds]);
  const insCostsIncluded = useMemo(()=>filterCostsByIncludedScope(insCosts,project.insulationItems,includedScopeIds),[insCosts,project.insulationItems,includedScopeIds]);
  const resCosts = useMemo(()=>calcDisciplineResourceCosts(project,whatIf,'insulation',includedScopeIds),[project,whatIf,includedScopeIds]);
  const insSub   = insCostsIncluded.reduce((s,c)=>s+c.total,0);
  const secTotal = useMemo(()=>calcSectionTotal(insSub+resCosts.total,project,whatIf),[insSub,resCosts,project,whatIf]);
  const totMat   = insCostsIncluded.reduce((s,c)=>s+c.materialCost,0);
  const totLab   = insCostsIncluded.reduce((s,c)=>s+c.labourCost,0);
  const totInsulMat = insCostsIncluded.reduce((s,c)=>s+c.insulationMaterialCost,0);
  const totConvection = insCostsIncluded.reduce((s,c)=>s+c.convectionLayerCost,0);
  const totSealant = insCostsIncluded.reduce((s,c)=>s+c.sealantCost,0);
  const totClad  = insCostsIncluded.reduce((s,c)=>s+c.claddingCost,0);
  const totBand  = insCostsIncluded.reduce((s,c)=>s+c.bandingCost,0);
  const totFast  = insCostsIncluded.reduce((s,c)=>s+c.fastenercost,0);
  const totArea  = includedInsulationItems.reduce((s,i)=>s+i.surfaceArea,0);
  const avgRate  = totArea>0?insSub/totArea:0;
  const insTeamIds = new Set(project.resourceTeams.filter(t=>t.discipline==='insulation').map(t=>t.id));
  const totManDays = project.teamMembers.filter(m=>insTeamIds.has(m.teamId)).reduce((s,m)=>s+m.count*m.durationDays,0);

  const insScopes = project.scopes.filter(s=>s.tab==='insulation');
  const scopeOpts = insScopes.map(s=>({value:s.id,label:s.name}));
  // Only included scopes are listed here so this table's own footer Total
  // stays consistent with TOTAL DUE below — an excluded scope's would-be
  // cost is visible on the Scope Card itself (Active/Excluded badge), not
  // duplicated here with a figure that no longer feeds into the total.
  const scopeSummary = insScopes.filter(sc=>includedScopeIds.has(sc.id)).map(sc=>{
    const items = project.insulationItems.filter(i=>i.scopeId===sc.id);
    const cost  = insCosts.filter(c=>items.some(i=>i.id===c.itemId)).reduce((s,c)=>s+c.total,0);
    const area  = items.reduce((s,i)=>s+i.surfaceArea,0);
    return { name: sc.name, area, cost };
  });

  const barData  = useMemo(()=>includedInsulationItems.map(i=>{const c=insCosts.find(x=>x.itemId===i.id);return{name:i.description.slice(0,16),Material:c?.materialCost??0,Labour:c?.labourCost??0}}),[includedInsulationItems,insCosts]);
  const byMat    = useMemo(()=>{const a:Record<string,number>={};includedInsulationItems.forEach(i=>{const label=MATERIALS.find(m=>m.value===i.insulationMaterial)?.label??i.customMaterial;const c=insCosts.find(x=>x.itemId===i.id);a[label]=(a[label]??0)+(c?.total??0)});return Object.entries(a).map(([name,value])=>({name,value}));},[includedInsulationItems,insCosts]);
  const byType   = useMemo(()=>{const a:Record<string,number>={};includedInsulationItems.forEach(i=>{const k=i.itemType.charAt(0).toUpperCase()+i.itemType.slice(1);const c=insCosts.find(x=>x.itemId===i.id);a[k]=(a[k]??0)+(c?.total??0)});return Object.entries(a).map(([name,value])=>({name,value}));},[includedInsulationItems,insCosts]);
  const costSplit= [{name:'Insulation Material',value:totInsulMat},{name:'Convection Layer',value:totConvection},{name:'Cladding',value:totClad},{name:'Banding',value:totBand},{name:'Fasteners',value:totFast},{name:'Sealant',value:totSealant},{name:'Labour',value:totLab}].filter(d=>d.value>0);
  const waterfall= [
    ...(totInsulMat>0?[{name:'Insulation Material',value:totInsulMat}]:[]),
    ...(totConvection>0?[{name:'Convection Layer',value:totConvection}]:[]),
    {name:'Cladding',value:totClad},{name:'Banding',value:totBand},{name:'Fasteners',value:totFast},
    ...(totSealant>0?[{name:'Sealant',value:totSealant}]:[]),
    {name:'Labour',value:totLab},{name:'Resources',value:resCosts.total},{name:'Overhead',value:secTotal.overhead},{name:'Profit',value:secTotal.profit},{name:'Contingency',value:secTotal.contingency},...(project.vatEnabled?[{name:`VAT ${project.vatPercent}%`,value:secTotal.vat}]:[]),{name:'TOTAL',value:secTotal.grandTotal,isTotal:true}];

  // Item modal
  const mkItem=():Omit<InsulationItem,'id'>=>({scopeId:insScopes[0]?.id??'',description:'',itemType:'pipe',surfaceArea:0,thickness:75,insulationMaterial:'rock_wool',customMaterial:'',materialCostPerM2:0,jacketing:'Aluminium 0.9mm',convectionLayerEnabled:false,convectionLayerCostPerM2:0,claddingSheetCost:8500,claddingSheetCoverage:2.5,bandingSpacingMm:450,bandingCostPerMetre:850,boltWasherQty:4,boltWasherUnitCost:120,sealantCostPerM2:0,labourCostPerM2:2800,operatingTemp:150,notes:''});
  const [modal,setModal]=useState(false);const [editItem,setEditItem]=useState<InsulationItem|null>(null);const [form,setForm]=useState<Omit<InsulationItem,'id'>>(mkItem());const [areaDisp,setAreaDisp]=useState(0);
  const openAdd=()=>{setEditItem(null);setForm(mkItem());setAreaDisp(0);setModal(true);};
  const openEdit=(x:InsulationItem)=>{setEditItem(x);setForm({scopeId:x.scopeId,description:x.description,itemType:x.itemType,surfaceArea:x.surfaceArea,thickness:x.thickness,insulationMaterial:x.insulationMaterial,customMaterial:x.customMaterial,materialCostPerM2:x.materialCostPerM2??0,jacketing:x.jacketing,convectionLayerEnabled:x.convectionLayerEnabled??false,convectionLayerCostPerM2:x.convectionLayerCostPerM2??0,claddingSheetCost:x.claddingSheetCost,claddingSheetCoverage:x.claddingSheetCoverage,bandingSpacingMm:x.bandingSpacingMm,bandingCostPerMetre:x.bandingCostPerMetre,boltWasherQty:x.boltWasherQty,boltWasherUnitCost:x.boltWasherUnitCost,sealantCostPerM2:x.sealantCostPerM2??0,labourCostPerM2:x.labourCostPerM2,operatingTemp:x.operatingTemp,notes:x.notes});setAreaDisp(toDisplayArea(x.surfaceArea,units.areaFactor));setModal(true);};
  const save=()=>{const s={...form,surfaceArea:fromDisplayArea(areaDisp,units.areaFactor)};if(editItem)updateInsulationItem(editItem.id,s);else addInsulationItem(s);setModal(false);};

  const loadSpec=(spec:InsulationSpec)=>{
    const matMap:Record<string,string>={'Calcium Silicate':'calcium_silicate','Mineral Wool':'rock_wool','PIR Foam':'pu_foam','PUR Foam':'pu_foam','Aerogel':'aerogel'};
    setEditItem(null);
    // Previously this only copied insulationMaterial/jacketing/thickness/
    // labourCostPerM2 — materialCostPerM2 was silently discarded because
    // InsulationItem had no field to receive it. Now carries across the
    // real material cost plus the convection layer and sealant allowances.
    setForm(f=>({...f,insulationMaterial:(matMap[spec.insulationMaterial]??'other') as any,customMaterial:spec.insulationMaterial,jacketing:spec.jacketing,thickness:spec.thickness,materialCostPerM2:spec.materialCostPerM2,labourCostPerM2:spec.labourCostPerM2,convectionLayerEnabled:spec.convectionLayerEnabled??false,convectionLayerCostPerM2:spec.convectionLayerCostPerM2??0,sealantCostPerM2:spec.sealantCostPerM2??0}));
    setModal(true);
  };

  const currentLogic = MATERIALS.find(m=>m.value===form.insulationMaterial)?.logic ?? 'fibrous';

  // ── Spec Library: Add / Edit / Delete / Upload / Download ─────────────────
  // "Choose Material" is deliberately the first field in this modal — the
  // Gold Standard pattern requested for the Spec Library, since every other
  // spec property (jacketing, temp range, cost) is meaningless without it.
  const mkSpec = (): Omit<InsulationSpec,'id'> => ({
    name: '', insulationMaterial: 'Rock Wool', jacketing: 'Aluminium 0.9mm',
    thickness: 75, materialCostPerM2: 0, labourCostPerM2: 2800,
    convectionLayerEnabled: false, convectionLayerCostPerM2: 0, sealantCostPerM2: 0,
    minTemp: 0, maxTemp: 150, isTemplate: false,
  });
  const [specModal, setSpecModal] = useState(false);
  const [specEdit, setSpecEdit] = useState<InsulationSpec | null>(null);
  const [specForm, setSpecForm] = useState<Omit<InsulationSpec,'id'>>(mkSpec());
  const specMaterialOptions = ['Rock Wool','Fibreglass','PU Foam','PIR Foam','Calcium Silicate','Aerogel','Mineral Wool','Other / Custom'];

  const openAddSpec = () => { setSpecEdit(null); setSpecForm(mkSpec()); setSpecModal(true); };
  const openEditSpec = (sp: InsulationSpec) => {
    setSpecEdit(sp);
    setSpecForm({ name: sp.name, insulationMaterial: sp.insulationMaterial, jacketing: sp.jacketing,
      thickness: sp.thickness, materialCostPerM2: sp.materialCostPerM2, labourCostPerM2: sp.labourCostPerM2,
      convectionLayerEnabled: sp.convectionLayerEnabled??false, convectionLayerCostPerM2: sp.convectionLayerCostPerM2??0, sealantCostPerM2: sp.sealantCostPerM2??0,
      minTemp: sp.minTemp, maxTemp: sp.maxTemp, isTemplate: sp.isTemplate });
    setSpecModal(true);
  };
  const saveSpec = () => {
    if (!specForm.name.trim()) return;
    if (specEdit) updateInsulationSpec(specEdit.id, specForm);
    else addInsulationSpec(specForm);
    setSpecModal(false);
  };

  // Download a sample/guide template — a small JSON file the user can edit
  // and re-upload, matching the exact shape the importer expects.
  const downloadSampleTemplate = () => {
    const sample = [{
      name: 'CaSi Hot — 75mm (sample)', insulationMaterial: 'Calcium Silicate', jacketing: 'Aluminium 0.9mm',
      thickness: 75, materialCostPerM2: 9500, labourCostPerM2: 3200,
      convectionLayerEnabled: false, convectionLayerCostPerM2: 0, sealantCostPerM2: 350,
      minTemp: 120, maxTemp: 650, isTemplate: true,
    }];
    const blob = new Blob([JSON.stringify(sample, null, 2)], { type: 'application/json' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url; a.download = 'Scopgard_Insulation_Spec_Template.json'; a.click();
    URL.revokeObjectURL(url);
  };

  // Upload one or more specs from a JSON file (array or single object),
  // matching the sample template's shape.
  const specFileInputRef = React.useRef<HTMLInputElement>(null);
  const uploadSpecs = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    const reader = new FileReader();
    reader.onload = () => {
      try {
        const parsed = JSON.parse(String(reader.result));
        const list: any[] = Array.isArray(parsed) ? parsed : [parsed];
        list.forEach(item => {
          if (!item || !item.name || !item.insulationMaterial) return;
          addInsulationSpec({
            name: String(item.name),
            insulationMaterial: String(item.insulationMaterial),
            jacketing: String(item.jacketing ?? 'Aluminium 0.9mm'),
            thickness: Number(item.thickness) || 75,
            materialCostPerM2: Number(item.materialCostPerM2) || 0,
            labourCostPerM2: Number(item.labourCostPerM2) || 0,
            convectionLayerEnabled: Boolean(item.convectionLayerEnabled),
            convectionLayerCostPerM2: Number(item.convectionLayerCostPerM2) || 0,
            sealantCostPerM2: Number(item.sealantCostPerM2) || 0,
            minTemp: Number(item.minTemp) || 0,
            maxTemp: Number(item.maxTemp) || 0,
            isTemplate: Boolean(item.isTemplate),
          });
        });
      } catch {
        alert('Could not read that file — please upload a valid Spec Library JSON export (see "Download Sample Template").');
      }
    };
    reader.readAsText(file);
    e.target.value = '';
  };

  const inp='w-full border border-gray-200 dark:border-navy-700 rounded-lg text-xs px-2.5 py-1.5 focus:outline-none focus:ring-2 focus:ring-navy-500 dark:focus:ring-teal-500 bg-white dark:bg-[var(--color-bg-input,#0d2359)] dark:text-navy-50 hover:border-gray-300 dark:hover:border-navy-600 transition-all';

  // Focused single-section views for the Insulation guided hub (see
  // InsulationHub.tsx) — same underlying state/calculations as the full
  // 'all' view below, just showing one part. Mirrors PaintingTab's pattern.
  if (visibleSection === 'setup') {
    return (
      <div className="h-full overflow-y-auto p-3">
        <ScopeDefinitionCard tab="insulation" title="Insulation Scopes" description="Define insulation work scopes" examples={INS_EX}/>
      </div>
    );
  }

  if (visibleSection === 'system') {
    return (
      <div className="h-full overflow-y-auto p-3">
        <SectionCard title="Insulation Spec Library" subtitle={`${project.insulationSpecs.length} specs · click Load to apply`} accent="purple"
          action={canEdit&&<Button variant="primary" size="xs" onClick={openAddSpec} icon={<svg className="w-3 h-3" fill="none" viewBox="0 0 24 24" stroke="currentColor"><path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M12 4v16m8-8H4"/></svg>}>Add Spec</Button>}>
          {canEdit&&(
            <div className="flex gap-1.5 mb-2">
              <input ref={specFileInputRef} type="file" accept="application/json" className="hidden" onChange={uploadSpecs}/>
              <button onClick={()=>specFileInputRef.current?.click()} className="flex-1 px-2 py-1.5 text-xs bg-gray-50 text-gray-700 hover:bg-gray-100 rounded-lg border border-gray-200 font-medium">⬆ Upload Template(s)</button>
              <button onClick={downloadSampleTemplate} className="flex-1 px-2 py-1.5 text-xs bg-gray-50 text-gray-700 hover:bg-gray-100 rounded-lg border border-gray-200 font-medium">⬇ Download Sample</button>
            </div>
          )}
          <div className="space-y-1.5">
            {project.insulationSpecs.length===0 && <p className="text-xs text-gray-300 py-2 text-center">No specs yet — add one or upload a template.</p>}
            {project.insulationSpecs.map(sp=><div key={sp.id} className="flex items-start justify-between gap-2 p-2 bg-gray-50 rounded-lg border border-gray-100 hover:border-gray-200">
              <div className="flex-1 min-w-0">
                <div className="flex items-center gap-1.5"><p className="text-xs font-semibold text-gray-800">{sp.name}</p>{sp.isTemplate&&<Badge color="teal">Template</Badge>}</div>
                <p className="text-xs text-gray-400 mt-0.5">{sp.insulationMaterial} · {sp.jacketing}</p>
                <p className="text-xs text-gray-500 mt-0.5">{sp.thickness}mm · {sp.minTemp}°C to {sp.maxTemp}°C</p>
              </div>
              <div className="flex gap-1 flex-shrink-0">
                {canEdit&&<button onClick={()=>loadSpec(sp)} title="Load into new item" className="px-2 py-1 text-xs bg-teal-50 text-teal-700 hover:bg-teal-100 rounded-lg border border-teal-200 font-medium">Load</button>}
                {canEdit&&<button onClick={()=>openEditSpec(sp)} title="Edit spec" className="p-1 text-gray-300 hover:text-navy-600 rounded"><svg className="w-3 h-3" fill="none" viewBox="0 0 24 24" stroke="currentColor"><path strokeLinecap="round" strokeLinejoin="round" strokeWidth={1.5} d="M11 5H6a2 2 0 00-2 2v11a2 2 0 002 2h11a2 2 0 002-2v-5m-1.414-9.414a2 2 0 112.828 2.828L11.828 15H9v-2.828l8.586-8.586z"/></svg></button>}
                {canEdit&&<button onClick={()=>deleteInsulationSpec(sp.id)} title="Delete spec" className="p-1 text-gray-300 hover:text-red-500 rounded"><svg className="w-3 h-3" fill="none" viewBox="0 0 24 24" stroke="currentColor"><path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M6 18L18 6M6 6l12 12"/></svg></button>}
              </div>
            </div>)}
          </div>
        </SectionCard>
        <Modal open={specModal} onClose={()=>setSpecModal(false)} title={specEdit?'Edit Spec':'Add Spec'} size="sm"
          footer={<><Button variant="ghost" onClick={()=>setSpecModal(false)}>Cancel</Button><Button variant="primary" onClick={saveSpec}>{specEdit?'Save':'Add'}</Button></>}>
          <div className="space-y-3">
            <FieldRow>
              <Field label="Spec Name" required><input className={inp} value={specForm.name} onChange={e=>setSpecForm(f=>({...f,name:e.target.value}))} placeholder="e.g. CaSi Hot — 75mm"/></Field>
              <Field label="Insulation Material" required><select className={inp} value={specForm.insulationMaterial} onChange={e=>setSpecForm(f=>({...f,insulationMaterial:e.target.value}))}>{specMaterialOptions.map(m=><option key={m} value={m}>{m}</option>)}</select></Field>
            </FieldRow>
            <FieldRow>
              <Field label="Jacketing"><select className={inp} value={specForm.jacketing} onChange={e=>setSpecForm(f=>({...f,jacketing:e.target.value}))}>{JACKETING.map(j=><option key={j} value={j}>{j}</option>)}</select></Field>
              <Field label="Thickness (mm)"><NumRaw className={inp} value={specForm.thickness} min={10} step={5} onChange={v=>setSpecForm(f=>({...f,thickness:v}))}/></Field>
            </FieldRow>
            <FieldRow>
              <Field label={`Material Cost (${currencyConfig.symbol}/${units.area})`}><NumRaw className={inp} value={specForm.materialCostPerM2} min={0} onChange={v=>setSpecForm(f=>({...f,materialCostPerM2:v}))}/></Field>
              <Field label={`Labour Cost (${currencyConfig.symbol}/${units.area})`}><NumRaw className={inp} value={specForm.labourCostPerM2} min={0} onChange={v=>setSpecForm(f=>({...f,labourCostPerM2:v}))}/></Field>
            </FieldRow>
            <FieldRow>
              <Field label="Min Temp (°C)"><NumRaw className={inp} value={specForm.minTemp} step={10} onChange={v=>setSpecForm(f=>({...f,minTemp:v}))}/></Field>
              <Field label="Max Temp (°C)"><NumRaw className={inp} value={specForm.maxTemp} step={10} onChange={v=>setSpecForm(f=>({...f,maxTemp:v}))}/></Field>
            </FieldRow>
          </div>
        </Modal>
      </div>
    );
  }

  if (visibleSection === 'resources') {
    return (
      <div className="h-full overflow-y-auto p-3">
        <DisciplineResourcesPanel discipline="insulation" scopeOptions={scopeOpts} defaultOpen/>
      </div>
    );
  }

  if (visibleSection === 'scope') {
    return (
      <div className="h-full overflow-y-auto p-3">
        <SectionCard title="Final Cost Baseline" subtitle={`${project.insulationItems.length} items · ${fmtArea(totArea)}`} accent="teal"
          action={canEdit&&<Button variant="primary" size="xs" onClick={openAdd} icon={<svg className="w-3 h-3" fill="none" viewBox="0 0 24 24" stroke="currentColor"><path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M12 4v16m8-8H4"/></svg>}>Add</Button>}>
          {project.insulationItems.length===0?<EmptyState title="No insulation items" action={canEdit?<Button size="sm" onClick={openAdd}>Add First Item</Button>:undefined}/>:
          <div className="overflow-x-auto"><table className="w-full min-w-[520px]">
            <thead><tr className="border-b border-gray-100">
              <th className="text-left py-1.5 text-xs font-semibold text-gray-400">Description</th>
              <th className="py-1.5 text-xs font-semibold text-gray-400">Type</th>
              <th className="text-right py-1.5 text-xs font-semibold text-gray-400">Area({units.area})</th>
              <th className="text-left py-1.5 text-xs font-semibold text-gray-400 hidden md:table-cell">Material</th>
              <th className="text-right py-1.5 text-xs font-semibold text-gray-400">Mat.</th>
              <th className="text-right py-1.5 text-xs font-semibold text-gray-400">Labour</th>
              <th className="text-right py-1.5 text-xs font-semibold text-gray-400">Total</th>
              {canEdit&&<th className="w-12"/>}
            </tr></thead>
            <tbody>{project.insulationItems.map(item=>{
              const c=insCosts.find(x=>x.itemId===item.id);
              const sc=project.scopes.find(s=>s.id===item.scopeId);
              const matLabel=MATERIALS.find(m=>m.value===item.insulationMaterial)?.label??item.customMaterial;
              return <tr key={item.id} className="border-t border-gray-50 hover:bg-gray-50">
                <td className="py-1.5 text-xs"><p className="font-medium text-gray-800 truncate max-w-[100px]">{item.description}</p><p className="text-gray-400">{sc?.name??'—'} · {item.thickness}mm · {item.operatingTemp}°C</p></td>
                <td className="py-1.5 text-lg text-center">{TYPE_ICON[item.itemType]}</td>
                <td className="py-1.5 text-xs text-right font-mono text-gray-600">{fmtArea(item.surfaceArea)}</td>
                <td className="py-1.5 text-xs text-gray-500 hidden md:table-cell"><p>{matLabel}</p><p className="text-gray-400">{item.jacketing.split(' ')[0]}</p></td>
                <td className="py-1.5 text-xs text-right font-mono text-blue-600">{c?fmt(c.materialCost):'—'}</td>
                <td className="py-1.5 text-xs text-right font-mono text-green-600">{c?fmt(c.labourCost):'—'}</td>
                <td className="py-1.5 text-xs text-right font-mono font-semibold text-gray-800">{c?fmt(c.total):'—'}</td>
                {canEdit&&<td><div className="flex gap-0.5">
                  <button onClick={()=>openEdit(item)} className="p-1 text-gray-300 hover:text-navy-600 rounded"><svg className="w-3 h-3" fill="none" viewBox="0 0 24 24" stroke="currentColor"><path strokeLinecap="round" strokeLinejoin="round" strokeWidth={1.5} d="M11 5H6a2 2 0 00-2 2v11a2 2 0 002 2h11a2 2 0 002-2v-5m-1.414-9.414a2 2 0 112.828 2.828L11.828 15H9v-2.828l8.586-8.586z"/></svg></button>
                  <button onClick={()=>deleteInsulationItem(item.id)} className="p-1 text-gray-300 hover:text-red-500 rounded"><svg className="w-3 h-3" fill="none" viewBox="0 0 24 24" stroke="currentColor"><path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M6 18L18 6M6 6l12 12"/></svg></button>
                </div></td>}
              </tr>;
            })}</tbody>
            <tfoot><tr className="border-t-2 border-gray-200 bg-gray-50">
              <td colSpan={2} className="py-1.5 text-xs font-semibold text-gray-600">Totals</td>
              <td className="py-1.5 text-xs text-right font-mono font-semibold">{fmtArea(totArea)}</td>
              <td className="hidden md:table-cell"/>
              <td className="py-1.5 text-xs text-right font-mono font-bold text-blue-600">{fmt(totMat)}</td>
              <td className="py-1.5 text-xs text-right font-mono font-bold text-green-600">{fmt(totLab)}</td>
              <td className="py-1.5 text-xs text-right font-mono font-bold text-gray-800">{fmt(insSub)}</td>
              {canEdit&&<td/>}
            </tr></tfoot>
          </table></div>}
        </SectionCard>
        <Modal open={modal} onClose={()=>setModal(false)} title={editItem?'Edit Item':'Add Insulation Item'} size="md"
          footer={<><Button variant="ghost" onClick={()=>setModal(false)}>Cancel</Button><Button variant="primary" onClick={save}>{editItem?'Save':'Add'}</Button></>}>
          <div className="space-y-3">
            <p className="text-xs font-semibold text-gray-400 uppercase tracking-wider">Insulation Material</p>
            <FieldRow>
              <Field label="Insulation Material" required><select className={inp} value={form.insulationMaterial} onChange={e=>setForm(f=>({...f,insulationMaterial:e.target.value as any}))}>{MATERIALS.map(m=><option key={m.value} value={m.value}>{m.label}</option>)}</select></Field>
              <Field label="Jacketing"><select className={inp} value={form.jacketing} onChange={e=>setForm(f=>({...f,jacketing:e.target.value}))}>{JACKETING.map(j=><option key={j} value={j}>{j}</option>)}</select></Field>
            </FieldRow>
            {form.insulationMaterial==='other'&&<Field label="Custom Material Name"><input className={inp} value={form.customMaterial} onChange={e=>setForm(f=>({...f,customMaterial:e.target.value}))} placeholder="Name your material"/></Field>}
            <Field label={`Material Cost (${currencyConfig.symbol}/${units.area})`} hint="Cost of the insulation material itself — separate from cladding/banding/fasteners below">
              <div className="relative flex items-center"><span className="absolute left-2 text-gray-400 text-xs">{currencyConfig.symbol}</span><NumRaw className={`${inp} pl-5`} value={form.materialCostPerM2} min={0} onChange={v=>setForm(f=>({...f,materialCostPerM2:v}))}/></div>
            </Field>
            <Field label="Description" required><input className={inp} value={form.description} onChange={e=>setForm(f=>({...f,description:e.target.value}))} placeholder="e.g. Process Piping 6&quot; Hot"/></Field>
            <FieldRow>
              <Field label="Scope"><select className={inp} value={form.scopeId} onChange={e=>setForm(f=>({...f,scopeId:e.target.value}))}>{scopeOpts.length?scopeOpts.map(o=><option key={o.value} value={o.value}>{o.label}</option>):<option value="">Add a scope first</option>}</select></Field>
              <Field label="Item Type"><select className={inp} value={form.itemType} onChange={e=>setForm(f=>({...f,itemType:e.target.value as any}))}>{ITEM_TYPES.map(t=><option key={t.value} value={t.value}>{t.label}</option>)}</select></Field>
            </FieldRow>
            <FieldRow>
              <Field label={`Surface Area (${units.area})`} hint="Stored in m²">
                <div className="relative flex items-center"><NumRaw className={`${inp} pr-8`} value={areaDisp} min={0} step={10} onChange={v=>setAreaDisp(v)}/><span className="absolute right-2 text-gray-400 text-xs">{units.area}</span></div>
              </Field>
              <Field label="Thickness (mm)"><div className="relative flex items-center"><NumRaw className={`${inp} pr-9`} value={form.thickness} min={10} step={5} onChange={v=>setForm(f=>({...f,thickness:v}))}/><span className="absolute right-2 text-gray-400 text-xs">mm</span></div></Field>
            </FieldRow>
            <div className={`p-2 rounded-lg border text-xs ${currentLogic==='foam'?'bg-purple-50 border-purple-100 text-purple-700':'bg-blue-50 border-blue-100 text-blue-700'}`}>
              {currentLogic==='foam' ? '🧪 Foam/powdery material — cladding sheets sized by coverage area, banding less critical' : '🧵 Fibrous material — cladding + banding + fasteners required for retention'}
            </div>
            <p className="text-xs font-semibold text-gray-400 uppercase tracking-wider pt-1">Cladding Sheets</p>
            <FieldRow>
              <Field label={`Cost per Sheet (${currencyConfig.symbol})`}><div className="relative flex items-center"><span className="absolute left-2 text-gray-400 text-xs">{currencyConfig.symbol}</span><NumRaw className={`${inp} pl-5`} value={form.claddingSheetCost} min={0} onChange={v=>setForm(f=>({...f,claddingSheetCost:v}))}/></div></Field>
              <Field label="Coverage per Sheet (m²)"><NumRaw className={inp} value={form.claddingSheetCoverage} min={0.1} step={0.1} onChange={v=>setForm(f=>({...f,claddingSheetCoverage:v}))}/></Field>
            </FieldRow>
            <p className="text-xs font-semibold text-gray-400 uppercase tracking-wider pt-1">Banding</p>
            <FieldRow>
              <Field label="Band Spacing (mm)"><NumRaw className={inp} value={form.bandingSpacingMm} min={50} step={50} onChange={v=>setForm(f=>({...f,bandingSpacingMm:v}))}/></Field>
              <Field label={`Banding Cost/Metre (${currencyConfig.symbol})`}><div className="relative flex items-center"><span className="absolute left-2 text-gray-400 text-xs">{currencyConfig.symbol}</span><NumRaw className={`${inp} pl-5`} value={form.bandingCostPerMetre} min={0} onChange={v=>setForm(f=>({...f,bandingCostPerMetre:v}))}/></div></Field>
            </FieldRow>
            <p className="text-xs font-semibold text-gray-400 uppercase tracking-wider pt-1">Bolts / Washers</p>
            <FieldRow>
              <Field label="Qty per m²"><NumRaw className={inp} value={form.boltWasherQty} min={0} onChange={v=>setForm(f=>({...f,boltWasherQty:v}))}/></Field>
              <Field label={`Unit Cost (${currencyConfig.symbol})`}><div className="relative flex items-center"><span className="absolute left-2 text-gray-400 text-xs">{currencyConfig.symbol}</span><NumRaw className={`${inp} pl-5`} value={form.boltWasherUnitCost} min={0} onChange={v=>setForm(f=>({...f,boltWasherUnitCost:v}))}/></div></Field>
            </FieldRow>
            <p className="text-xs font-semibold text-gray-400 uppercase tracking-wider pt-1">Convection / Vapor-Barrier Layer</p>
            <FieldRow>
              <Field label="Include this layer?">
                <label className="flex items-center gap-2 h-9 text-xs text-gray-600">
                  <input type="checkbox" checked={form.convectionLayerEnabled} onChange={e=>setForm(f=>({...f,convectionLayerEnabled:e.target.checked}))} className="rounded border-gray-300"/>
                  Foil / mastic / vapor barrier under cladding
                </label>
              </Field>
              <Field label={`Layer Cost (${currencyConfig.symbol}/${units.area})`}>
                <div className="relative flex items-center"><span className="absolute left-2 text-gray-400 text-xs">{currencyConfig.symbol}</span><NumRaw className={`${inp} pl-5`} value={form.convectionLayerCostPerM2} min={0} disabled={!form.convectionLayerEnabled} onChange={v=>setForm(f=>({...f,convectionLayerCostPerM2:v}))}/></div>
              </Field>
            </FieldRow>
            <p className="text-xs font-semibold text-gray-400 uppercase tracking-wider pt-1">Sealant</p>
            <Field label={`Sealant Cost (${currencyConfig.symbol}/${units.area})`} hint="Joint/seam sealing allowance">
              <div className="relative flex items-center"><span className="absolute left-2 text-gray-400 text-xs">{currencyConfig.symbol}</span><NumRaw className={`${inp} pl-5`} value={form.sealantCostPerM2} min={0} onChange={v=>setForm(f=>({...f,sealantCostPerM2:v}))}/></div>
            </Field>
            <FieldRow>
              <Field label={`Labour Cost (${currencyConfig.symbol}/${units.area})`}><div className="relative flex items-center"><span className="absolute left-2 text-gray-400 text-xs">{currencyConfig.symbol}</span><NumRaw className={`${inp} pl-5`} value={form.labourCostPerM2} min={0} step={100} onChange={v=>setForm(f=>({...f,labourCostPerM2:v}))}/></div></Field>
              <Field label="Operating Temp (°C)"><div className="relative flex items-center"><NumRaw className={`${inp} pr-8`} value={form.operatingTemp} step={10} onChange={v=>setForm(f=>({...f,operatingTemp:v}))}/><span className="absolute right-2 text-gray-400 text-xs">°C</span></div></Field>
            </FieldRow>
            <Field label="Notes"><input className={inp} value={form.notes} onChange={e=>setForm(f=>({...f,notes:e.target.value}))} placeholder="Optional"/></Field>
          </div>
        </Modal>
      </div>
    );
  }

  if (visibleSection === 'final') {
    return (
      <div className="h-full overflow-y-auto p-3 space-y-2.5">
        <p className="text-xs text-gray-400">Always shows the true project total (Lump Sum equivalent) = item Material + item Labour + crew Resources, then Overhead/Profit/Contingency (+VAT if enabled). The Daily Rate / Per m² / Lump Sum toggle in Resources & Manpower only changes how that same total is <em>displayed</em> — it doesn't change the total itself.</p>
        <div className="grid grid-cols-2 xl:grid-cols-4 gap-2">
          <KpiCard label="Section Total" value={fmt(secTotal.grandTotal)} sub={project.vatEnabled?`incl. VAT ${project.vatPercent}%`:'excl. VAT'} color="teal"/>
          <KpiCard label="Insulation Material" value={fmt(totInsulMat)} sub={fmtArea(totArea)} color="purple"/>
          <KpiCard label="Total Material Cost" value={fmt(totMat)} sub="incl. cladding/banding/fasteners" color="blue"/>
          <KpiCard label="Labour" value={fmt(totLab)} sub={`avg ${fmt(avgRate)}/m²`} color="green"/>
          <KpiCard label="Resources" value={fmt(resCosts.total)} sub="crew + equip" color="navy"/>
        </div>
        <WaterfallChartCard title="Insulation Cost Build-Up" subtitle="Insulation Material → Cladding → Banding → Fasteners → Labour" data={waterfall} height={250}/>
        {barData.length>0?<GroupedBarChartCard title="Material vs Labour per Item" data={barData} keys={[{key:'Material',label:'Material',color:CHART_COLORS.blue},{key:'Labour',label:'Labour',color:CHART_COLORS.green}]} height={220}/>:<div className="bg-white rounded-xl border border-gray-100 p-8 text-center"><p className="text-xs text-gray-400">Add insulation items to see charts</p></div>}
        <div className="grid grid-cols-1 xl:grid-cols-2 gap-3">
          <DonutChartCard title="Cost by Material Type" data={byMat.length>0?byMat:[{name:'No data',value:1}]} height={200}/>
          <DonutChartCard title="Cost Components" subtitle="Insulation Material, Cladding, Banding, Fasteners, Sealant, Labour" data={costSplit.length>0?costSplit:[{name:'No data',value:1}]} height={200}/>
        </div>
        {byType.length>0&&<HorizontalBarCard title="Cost by Item Type" data={byType} color={CHART_COLORS.teal} height={Math.max(160,byType.length*34+80)}/>}
        <DetailedFinalCostCard
          title="Insulation"
          invoiceNumber={project.meta.projectNumber}
          totalArea={totArea}
          totalManDays={totManDays}
          scopeRows={scopeSummary}
          showScopeSummary={false}
          lines={[
            ...(totInsulMat > 0 ? [{ label: 'Insulation Material', value: totInsulMat }] : []),
            ...(totConvection > 0 ? [{ label: 'Convection Layer', value: totConvection }] : []),
            { label: 'Cladding', value: totClad },
            { label: 'Banding', value: totBand },
            { label: 'Fasteners', value: totFast },
            ...(totSealant > 0 ? [{ label: 'Sealant', value: totSealant }] : []),
            { label: 'Labour', value: totLab },
            { label: 'Resources', value: resCosts.total },
            { label: 'Overhead', value: secTotal.overhead },
            { label: 'Profit', value: secTotal.profit },
            { label: 'Contingency', value: secTotal.contingency },
            ...(project.vatEnabled ? [{ label: `VAT ${project.vatPercent}%`, value: secTotal.vat }] : []),
            { label: 'TOTAL DUE', value: secTotal.grandTotal, emphasis: true, accent: true },
          ]}
          generateButton={<InvoiceButton section="insulation" size="sm" variant="primary" label="Generate PDF"/>}
        />
      </div>
    );
  }

  const Left = <>
    <PanelLabel label="Insulation — Input" right={<TabActionBar tab="insulation" itemLabel="insulation items"/>}/>
    <ProjectSetupPanel defaultOpen={false}/>
    <ScopeDefinitionCard tab="insulation" title="Insulation Scopes" description="Define insulation work scopes" examples={INS_EX}/>

    {/* Spec Library — user can now Add, Edit, and Delete any spec (not just
        non-templates), plus Upload specs from a JSON file and Download a
        sample template as a guide for the expected format. */}
    <SectionCard title="Insulation Spec Library" subtitle={`${project.insulationSpecs.length} specs · click Load to apply`} accent="purple" collapsible defaultOpen={false}
      action={canEdit&&<Button variant="primary" size="xs" onClick={openAddSpec} icon={<svg className="w-3 h-3" fill="none" viewBox="0 0 24 24" stroke="currentColor"><path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M12 4v16m8-8H4"/></svg>}>Add Spec</Button>}>
      {canEdit&&(
        <div className="flex gap-1.5 mb-2">
          <input ref={specFileInputRef} type="file" accept="application/json" className="hidden" onChange={uploadSpecs}/>
          <button onClick={()=>specFileInputRef.current?.click()} className="flex-1 px-2 py-1.5 text-xs bg-gray-50 text-gray-700 hover:bg-gray-100 rounded-lg border border-gray-200 font-medium">⬆ Upload Template(s)</button>
          <button onClick={downloadSampleTemplate} className="flex-1 px-2 py-1.5 text-xs bg-gray-50 text-gray-700 hover:bg-gray-100 rounded-lg border border-gray-200 font-medium">⬇ Download Sample</button>
        </div>
      )}
      <div className="space-y-1.5 max-h-56 overflow-y-auto pr-1">
        {project.insulationSpecs.length===0 && <p className="text-xs text-gray-300 py-2 text-center">No specs yet — add one or upload a template.</p>}
        {project.insulationSpecs.map(sp=><div key={sp.id} className="flex items-start justify-between gap-2 p-2 bg-gray-50 rounded-lg border border-gray-100 hover:border-gray-200">
          <div className="flex-1 min-w-0">
            <div className="flex items-center gap-1.5"><p className="text-xs font-semibold text-gray-800">{sp.name}</p>{sp.isTemplate&&<Badge color="teal">Template</Badge>}</div>
            <p className="text-xs text-gray-400 mt-0.5">{sp.insulationMaterial} · {sp.jacketing}</p>
            <p className="text-xs text-gray-500 mt-0.5">{sp.thickness}mm · {sp.minTemp}°C to {sp.maxTemp}°C</p>
          </div>
          <div className="flex gap-1 flex-shrink-0">
            {canEdit&&<button onClick={()=>loadSpec(sp)} title="Load into new item" className="px-2 py-1 text-xs bg-teal-50 text-teal-700 hover:bg-teal-100 rounded-lg border border-teal-200 font-medium">Load</button>}
            {canEdit&&<button onClick={()=>openEditSpec(sp)} title="Edit spec" className="p-1 text-gray-300 hover:text-navy-600 rounded"><svg className="w-3 h-3" fill="none" viewBox="0 0 24 24" stroke="currentColor"><path strokeLinecap="round" strokeLinejoin="round" strokeWidth={1.5} d="M11 5H6a2 2 0 00-2 2v11a2 2 0 002 2h11a2 2 0 002-2v-5m-1.414-9.414a2 2 0 112.828 2.828L11.828 15H9v-2.828l8.586-8.586z"/></svg></button>}
            {canEdit&&<button onClick={()=>deleteInsulationSpec(sp.id)} title="Delete spec" className="p-1 text-gray-300 hover:text-red-500 rounded"><svg className="w-3 h-3" fill="none" viewBox="0 0 24 24" stroke="currentColor"><path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M6 18L18 6M6 6l12 12"/></svg></button>}
          </div>
        </div>)}
      </div>
    </SectionCard>

    {/* Embedded resources */}
    <DisciplineResourcesPanel discipline="insulation" scopeOptions={scopeOpts}/>

    {/* Items table */}
    <SectionCard title="Insulation Items" subtitle={`${project.insulationItems.length} items · ${fmtArea(totArea)}`} accent="teal"
      action={canEdit&&<Button variant="primary" size="xs" onClick={openAdd} icon={<svg className="w-3 h-3" fill="none" viewBox="0 0 24 24" stroke="currentColor"><path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M12 4v16m8-8H4"/></svg>}>Add</Button>}>
      {project.insulationItems.length===0?<EmptyState title="No insulation items" action={canEdit?<Button size="sm" onClick={openAdd}>Add First Item</Button>:undefined}/>:
      <div className="overflow-x-auto"><table className="w-full min-w-[520px]">
        <thead><tr className="border-b border-gray-100">
          <th className="text-left py-1.5 text-xs font-semibold text-gray-400">Description</th>
          <th className="py-1.5 text-xs font-semibold text-gray-400">Type</th>
          <th className="text-right py-1.5 text-xs font-semibold text-gray-400">Area({units.area})</th>
          <th className="text-left py-1.5 text-xs font-semibold text-gray-400 hidden md:table-cell">Material</th>
          <th className="text-right py-1.5 text-xs font-semibold text-gray-400">Mat.</th>
          <th className="text-right py-1.5 text-xs font-semibold text-gray-400">Labour</th>
          <th className="text-right py-1.5 text-xs font-semibold text-gray-400">Total</th>
          {canEdit&&<th className="w-12"/>}
        </tr></thead>
        <tbody>{project.insulationItems.map(item=>{
          const c=insCosts.find(x=>x.itemId===item.id);
          const sc=project.scopes.find(s=>s.id===item.scopeId);
          const matLabel=MATERIALS.find(m=>m.value===item.insulationMaterial)?.label??item.customMaterial;
          return <tr key={item.id} className="border-t border-gray-50 hover:bg-gray-50">
            <td className="py-1.5 text-xs"><p className="font-medium text-gray-800 truncate max-w-[100px]">{item.description}</p><p className="text-gray-400">{sc?.name??'—'} · {item.thickness}mm · {item.operatingTemp}°C</p></td>
            <td className="py-1.5 text-lg text-center">{TYPE_ICON[item.itemType]}</td>
            <td className="py-1.5 text-xs text-right font-mono text-gray-600">{fmtArea(item.surfaceArea)}</td>
            <td className="py-1.5 text-xs text-gray-500 hidden md:table-cell"><p>{matLabel}</p><p className="text-gray-400">{item.jacketing.split(' ')[0]}</p></td>
            <td className="py-1.5 text-xs text-right font-mono text-blue-600">{c?fmt(c.materialCost):'—'}</td>
            <td className="py-1.5 text-xs text-right font-mono text-green-600">{c?fmt(c.labourCost):'—'}</td>
            <td className="py-1.5 text-xs text-right font-mono font-semibold text-gray-800">{c?fmt(c.total):'—'}</td>
            {canEdit&&<td><div className="flex gap-0.5">
              <button onClick={()=>openEdit(item)} className="p-1 text-gray-300 hover:text-navy-600 rounded"><svg className="w-3 h-3" fill="none" viewBox="0 0 24 24" stroke="currentColor"><path strokeLinecap="round" strokeLinejoin="round" strokeWidth={1.5} d="M11 5H6a2 2 0 00-2 2v11a2 2 0 002 2h11a2 2 0 002-2v-5m-1.414-9.414a2 2 0 112.828 2.828L11.828 15H9v-2.828l8.586-8.586z"/></svg></button>
              <button onClick={()=>deleteInsulationItem(item.id)} className="p-1 text-gray-300 hover:text-red-500 rounded"><svg className="w-3 h-3" fill="none" viewBox="0 0 24 24" stroke="currentColor"><path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M6 18L18 6M6 6l12 12"/></svg></button>
            </div></td>}
          </tr>;
        })}</tbody>
        <tfoot><tr className="border-t-2 border-gray-200 bg-gray-50">
          <td colSpan={2} className="py-1.5 text-xs font-semibold text-gray-600">Totals</td>
          <td className="py-1.5 text-xs text-right font-mono font-semibold">{fmtArea(totArea)}</td>
          <td className="hidden md:table-cell"/>
          <td className="py-1.5 text-xs text-right font-mono font-bold text-blue-600">{fmt(totMat)}</td>
          <td className="py-1.5 text-xs text-right font-mono font-bold text-green-600">{fmt(totLab)}</td>
          <td className="py-1.5 text-xs text-right font-mono font-bold text-gray-800">{fmt(insSub)}</td>
          {canEdit&&<td/>}
        </tr></tfoot>
      </table></div>}
    </SectionCard>
  </>;

  const Right = <>
    <PanelLabel label="Live Results — Insulation"/>
    <p className="text-xs text-gray-400 -mt-1">Always shows the true project total (Lump Sum equivalent) = item Material + item Labour + crew Resources, then Overhead/Profit/Contingency (+VAT if enabled). The Daily Rate / Per m² / Lump Sum toggle in Resources & Manpower only changes how that same total is <em>displayed</em> — it doesn't change the total itself.</p>
    <div className="grid grid-cols-2 xl:grid-cols-4 gap-2">
      <KpiCard label="Section Total" value={fmt(secTotal.grandTotal)} sub={project.vatEnabled?`incl. VAT ${project.vatPercent}%`:'excl. VAT'} color="teal"/>
      <KpiCard label="Insulation Material" value={fmt(totInsulMat)} sub={fmtArea(totArea)} color="purple"/>
      <KpiCard label="Total Material Cost" value={fmt(totMat)} sub="incl. cladding/banding/fasteners" color="blue"/>
      <KpiCard label="Labour" value={fmt(totLab)} sub={`avg ${fmt(avgRate)}/m²`} color="green"/>
      <KpiCard label="Resources" value={fmt(resCosts.total)} sub="crew + equip" color="navy"/>
    </div>
    <WaterfallChartCard title="Insulation Cost Build-Up" subtitle="Insulation Material → Cladding → Banding → Fasteners → Labour" data={waterfall} height={250}/>
    {barData.length>0?<GroupedBarChartCard title="Material vs Labour per Item" data={barData} keys={[{key:'Material',label:'Material',color:CHART_COLORS.blue},{key:'Labour',label:'Labour',color:CHART_COLORS.green}]} height={220}/>:<div className="bg-white rounded-xl border border-gray-100 p-8 text-center"><p className="text-xs text-gray-400">Add insulation items to see charts</p></div>}
    <div className="grid grid-cols-1 xl:grid-cols-2 gap-3">
      <DonutChartCard title="Cost by Material Type" data={byMat.length>0?byMat:[{name:'No data',value:1}]} height={200}/>
      <DonutChartCard title="Cost Components" subtitle="Insulation Material, Cladding, Banding, Fasteners, Sealant, Labour" data={costSplit.length>0?costSplit:[{name:'No data',value:1}]} height={200}/>
    </div>
    {byType.length>0&&<HorizontalBarCard title="Cost by Item Type" data={byType} color={CHART_COLORS.teal} height={Math.max(160,byType.length*34+80)}/>}
    {/* Detailed Final Cost — Lump Sum / Per m² / Daily Rate always visible, plus Scope Summary.
        This card's `lines` array is independent of the charts above — it was
        completely missed in the first pass at fixing the Material naming
        collision, and still showed Cladding/Banding/Fasteners/Labour with no
        Insulation Material, Convection Layer, or Sealant line at all. */}
    <DetailedFinalCostCard
      title="Insulation"
      invoiceNumber={project.meta.projectNumber}
      totalArea={totArea}
      totalManDays={totManDays}
      scopeRows={scopeSummary}
      showScopeSummary={false}
      lines={[
        ...(totInsulMat > 0 ? [{ label: 'Insulation Material', value: totInsulMat }] : []),
        ...(totConvection > 0 ? [{ label: 'Convection Layer', value: totConvection }] : []),
        { label: 'Cladding', value: totClad },
        { label: 'Banding', value: totBand },
        { label: 'Fasteners', value: totFast },
        ...(totSealant > 0 ? [{ label: 'Sealant', value: totSealant }] : []),
        { label: 'Labour', value: totLab },
        { label: 'Resources', value: resCosts.total },
        { label: 'Overhead', value: secTotal.overhead },
        { label: 'Profit', value: secTotal.profit },
        { label: 'Contingency', value: secTotal.contingency },
        ...(project.vatEnabled ? [{ label: `VAT ${project.vatPercent}%`, value: secTotal.vat }] : []),
        { label: 'TOTAL DUE', value: secTotal.grandTotal, emphasis: true, accent: true },
      ]}
      generateButton={<InvoiceButton section="insulation" size="sm" variant="primary" label="Generate PDF"/>}
    />
  </>;

  return (<>
    <SplitLayout left={Left} right={Right} toolbar={<InvoiceToolbar section="insulation"/>}/>

    {/* Spec Library Add/Edit modal — "Choose Material" is the first field the
        user sees, per the Gold Standard pattern for this library. */}
    <Modal open={specModal} onClose={()=>setSpecModal(false)} title={specEdit?'Edit Spec':'Add Spec'} size="sm"
      footer={<><Button variant="ghost" onClick={()=>setSpecModal(false)}>Cancel</Button><Button variant="primary" onClick={saveSpec}>{specEdit?'Save':'Add'}</Button></>}>
      <div className="space-y-3">
        <Field label="Choose Material" required hint="What insulation material is this spec for?">
          <select className={inp} value={specForm.insulationMaterial} onChange={e=>setSpecForm(f=>({...f,insulationMaterial:e.target.value}))}>
            {specMaterialOptions.map(m=><option key={m} value={m}>{m}</option>)}
          </select>
        </Field>
        <Field label="Spec Name" required><input className={inp} value={specForm.name} onChange={e=>setSpecForm(f=>({...f,name:e.target.value}))} placeholder="e.g. CaSi Hot — 75mm"/></Field>
        <FieldRow>
          <Field label="Jacketing"><select className={inp} value={specForm.jacketing} onChange={e=>setSpecForm(f=>({...f,jacketing:e.target.value}))}>{JACKETING.map(j=><option key={j} value={j}>{j}</option>)}</select></Field>
          <Field label="Thickness (mm)"><NumRaw className={inp} value={specForm.thickness} min={10} step={5} onChange={v=>setSpecForm(f=>({...f,thickness:v}))}/></Field>
        </FieldRow>
        <FieldRow>
          <Field label="Min Temp (°C)"><NumRaw className={inp} value={specForm.minTemp} onChange={v=>setSpecForm(f=>({...f,minTemp:v}))}/></Field>
          <Field label="Max Temp (°C)"><NumRaw className={inp} value={specForm.maxTemp} onChange={v=>setSpecForm(f=>({...f,maxTemp:v}))}/></Field>
        </FieldRow>
        <FieldRow>
          <Field label={`Material Cost/m² (${currencyConfig.symbol})`} hint="The insulation material itself — carried into any item created from this spec">
            <NumRaw className={inp} value={specForm.materialCostPerM2} min={0} onChange={v=>setSpecForm(f=>({...f,materialCostPerM2:v}))}/>
          </Field>
          <Field label={`Labour Cost/m² (${currencyConfig.symbol})`}><NumRaw className={inp} value={specForm.labourCostPerM2} min={0} onChange={v=>setSpecForm(f=>({...f,labourCostPerM2:v}))}/></Field>
        </FieldRow>
        <FieldRow>
          <Field label="Convection/Vapor-Barrier Layer">
            <label className="flex items-center gap-2 h-9 text-xs text-gray-600">
              <input type="checkbox" checked={specForm.convectionLayerEnabled} onChange={e=>setSpecForm(f=>({...f,convectionLayerEnabled:e.target.checked}))} className="rounded border-gray-300"/>
              Include this layer
            </label>
          </Field>
          <Field label={`Layer Cost/m² (${currencyConfig.symbol})`}><NumRaw className={inp} value={specForm.convectionLayerCostPerM2} min={0} disabled={!specForm.convectionLayerEnabled} onChange={v=>setSpecForm(f=>({...f,convectionLayerCostPerM2:v}))}/></Field>
        </FieldRow>
        <Field label={`Sealant Cost/m² (${currencyConfig.symbol})`}><NumRaw className={inp} value={specForm.sealantCostPerM2} min={0} onChange={v=>setSpecForm(f=>({...f,sealantCostPerM2:v}))}/></Field>
        <label className="flex items-center gap-2 text-xs text-gray-700">
          <input type="checkbox" checked={specForm.isTemplate} onChange={e=>setSpecForm(f=>({...f,isTemplate:e.target.checked}))}/>
          Mark as Template (shown with a Template badge in the library)
        </label>
      </div>
    </Modal>

    {/* Item modal */}
    <Modal open={modal} onClose={()=>setModal(false)} title={editItem?'Edit Item':'Add Insulation Item'} size="md"
      footer={<><Button variant="ghost" onClick={()=>setModal(false)}>Cancel</Button><Button variant="primary" onClick={save}>{editItem?'Save':'Add'}</Button></>}>
      <div className="space-y-3">
        {/* "Choose Material" first — the Gold Standard pattern used across
            the Insulation tab (see also the Spec Library modal), since
            every other property here (jacketing, cladding, banding) depends
            on which material was chosen. Its own clearly-labelled section
            also fixes the earlier confusion where this field sat directly
            above "Banding" with no header of its own. */}
        <p className="text-xs font-semibold text-gray-400 uppercase tracking-wider">Insulation Material</p>
        <FieldRow>
          <Field label="Insulation Material" required><select className={inp} value={form.insulationMaterial} onChange={e=>setForm(f=>({...f,insulationMaterial:e.target.value as any}))}>{MATERIALS.map(m=><option key={m.value} value={m.value}>{m.label}</option>)}</select></Field>
          <Field label="Jacketing"><select className={inp} value={form.jacketing} onChange={e=>setForm(f=>({...f,jacketing:e.target.value}))}>{JACKETING.map(j=><option key={j} value={j}>{j}</option>)}</select></Field>
        </FieldRow>
        {form.insulationMaterial==='other'&&<Field label="Custom Material Name"><input className={inp} value={form.customMaterial} onChange={e=>setForm(f=>({...f,customMaterial:e.target.value}))} placeholder="Name your material"/></Field>}
        {/* The material dropdown above only ever set a display label — it
            never carried a cost. This is that missing cost: the actual
            price of the rock wool/fibreglass/etc. itself, distinct from
            cladding, banding, and fasteners below. Populated automatically
            when loading a Spec Library entry, or entered directly here. */}
        <Field label={`Material Cost (${currencyConfig.symbol}/${units.area})`} hint="Cost of the insulation material itself — separate from cladding/banding/fasteners below">
          <div className="relative flex items-center"><span className="absolute left-2 text-gray-400 text-xs">{currencyConfig.symbol}</span><NumRaw className={`${inp} pl-5`} value={form.materialCostPerM2} min={0} onChange={v=>setForm(f=>({...f,materialCostPerM2:v}))}/></div>
        </Field>

        <Field label="Description" required><input className={inp} value={form.description} onChange={e=>setForm(f=>({...f,description:e.target.value}))} placeholder="e.g. Process Piping 6&quot; Hot"/></Field>
        <FieldRow>
          <Field label="Scope"><select className={inp} value={form.scopeId} onChange={e=>setForm(f=>({...f,scopeId:e.target.value}))}>{scopeOpts.length?scopeOpts.map(o=><option key={o.value} value={o.value}>{o.label}</option>):<option value="">Add a scope first</option>}</select></Field>
          <Field label="Item Type"><select className={inp} value={form.itemType} onChange={e=>setForm(f=>({...f,itemType:e.target.value as any}))}>{ITEM_TYPES.map(t=><option key={t.value} value={t.value}>{t.label}</option>)}</select></Field>
        </FieldRow>
        <FieldRow>
          <Field label={`Surface Area (${units.area})`} hint="Stored in m²">
            <div className="relative flex items-center"><NumRaw className={`${inp} pr-8`} value={areaDisp} min={0} step={10} onChange={v=>setAreaDisp(v)}/><span className="absolute right-2 text-gray-400 text-xs">{units.area}</span></div>
          </Field>
          <Field label="Thickness (mm)"><div className="relative flex items-center"><NumRaw className={`${inp} pr-9`} value={form.thickness} min={10} step={5} onChange={v=>setForm(f=>({...f,thickness:v}))}/><span className="absolute right-2 text-gray-400 text-xs">mm</span></div></Field>
        </FieldRow>

        {/* Material-specific logic banner */}
        <div className={`p-2 rounded-lg border text-xs ${currentLogic==='foam'?'bg-purple-50 border-purple-100 text-purple-700':'bg-blue-50 border-blue-100 text-blue-700'}`}>
          {currentLogic==='foam' ? '🧪 Foam/powdery material — cladding sheets sized by coverage area, banding less critical' : '🧵 Fibrous material — cladding + banding + fasteners required for retention'}
        </div>

        <p className="text-xs font-semibold text-gray-400 uppercase tracking-wider pt-1">Cladding Sheets</p>
        <FieldRow>
          <Field label={`Cost per Sheet (${currencyConfig.symbol})`}><div className="relative flex items-center"><span className="absolute left-2 text-gray-400 text-xs">{currencyConfig.symbol}</span><NumRaw className={`${inp} pl-5`} value={form.claddingSheetCost} min={0} onChange={v=>setForm(f=>({...f,claddingSheetCost:v}))}/></div></Field>
          <Field label="Coverage per Sheet (m²)"><NumRaw className={inp} value={form.claddingSheetCoverage} min={0.1} step={0.1} onChange={v=>setForm(f=>({...f,claddingSheetCoverage:v}))}/></Field>
        </FieldRow>

        <p className="text-xs font-semibold text-gray-400 uppercase tracking-wider pt-1">Banding</p>
        <FieldRow>
          <Field label="Band Spacing (mm)"><NumRaw className={inp} value={form.bandingSpacingMm} min={50} step={50} onChange={v=>setForm(f=>({...f,bandingSpacingMm:v}))}/></Field>
          <Field label={`Banding Cost/Metre (${currencyConfig.symbol})`}><div className="relative flex items-center"><span className="absolute left-2 text-gray-400 text-xs">{currencyConfig.symbol}</span><NumRaw className={`${inp} pl-5`} value={form.bandingCostPerMetre} min={0} onChange={v=>setForm(f=>({...f,bandingCostPerMetre:v}))}/></div></Field>
        </FieldRow>

        <p className="text-xs font-semibold text-gray-400 uppercase tracking-wider pt-1">Bolts / Washers</p>
        <FieldRow>
          <Field label="Qty per m²"><NumRaw className={inp} value={form.boltWasherQty} min={0} onChange={v=>setForm(f=>({...f,boltWasherQty:v}))}/></Field>
          <Field label={`Unit Cost (${currencyConfig.symbol})`}><div className="relative flex items-center"><span className="absolute left-2 text-gray-400 text-xs">{currencyConfig.symbol}</span><NumRaw className={`${inp} pl-5`} value={form.boltWasherUnitCost} min={0} onChange={v=>setForm(f=>({...f,boltWasherUnitCost:v}))}/></div></Field>
        </FieldRow>

        <p className="text-xs font-semibold text-gray-400 uppercase tracking-wider pt-1">Convection / Vapor-Barrier Layer</p>
        <FieldRow>
          <Field label="Include this layer?">
            <label className="flex items-center gap-2 h-9 text-xs text-gray-600">
              <input type="checkbox" checked={form.convectionLayerEnabled} onChange={e=>setForm(f=>({...f,convectionLayerEnabled:e.target.checked}))} className="rounded border-gray-300"/>
              Foil / mastic / vapor barrier under cladding
            </label>
          </Field>
          <Field label={`Layer Cost (${currencyConfig.symbol}/${units.area})`}>
            <div className="relative flex items-center"><span className="absolute left-2 text-gray-400 text-xs">{currencyConfig.symbol}</span><NumRaw className={`${inp} pl-5`} value={form.convectionLayerCostPerM2} min={0} disabled={!form.convectionLayerEnabled} onChange={v=>setForm(f=>({...f,convectionLayerCostPerM2:v}))}/></div>
          </Field>
        </FieldRow>

        <p className="text-xs font-semibold text-gray-400 uppercase tracking-wider pt-1">Sealant</p>
        <Field label={`Sealant Cost (${currencyConfig.symbol}/${units.area})`} hint="Joint/seam sealing allowance">
          <div className="relative flex items-center"><span className="absolute left-2 text-gray-400 text-xs">{currencyConfig.symbol}</span><NumRaw className={`${inp} pl-5`} value={form.sealantCostPerM2} min={0} onChange={v=>setForm(f=>({...f,sealantCostPerM2:v}))}/></div>
        </Field>

        <FieldRow>
          <Field label={`Labour Cost (${currencyConfig.symbol}/${units.area})`}><div className="relative flex items-center"><span className="absolute left-2 text-gray-400 text-xs">{currencyConfig.symbol}</span><NumRaw className={`${inp} pl-5`} value={form.labourCostPerM2} min={0} step={100} onChange={v=>setForm(f=>({...f,labourCostPerM2:v}))}/></div></Field>
          <Field label="Operating Temp (°C)"><div className="relative flex items-center"><NumRaw className={`${inp} pr-8`} value={form.operatingTemp} step={10} onChange={v=>setForm(f=>({...f,operatingTemp:v}))}/><span className="absolute right-2 text-gray-400 text-xs">°C</span></div></Field>
        </FieldRow>
        <Field label="Notes"><input className={inp} value={form.notes} onChange={e=>setForm(f=>({...f,notes:e.target.value}))} placeholder="Optional"/></Field>
      </div>
    </Modal>
  </>);
};
