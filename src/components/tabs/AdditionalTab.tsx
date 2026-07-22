import React, { useState, useMemo } from 'react';
import { useStore } from '../../store';
import { useApp } from '../../context/AppContext';
import { SplitLayout, PanelLabel } from '../layout/SplitLayout';
import { ProjectSetupPanel } from '../shared/ProjectSetupPanel';
import { SectionCard, Field, NumInput, CurrencyInput, FieldRow, KpiCard } from '../FormField';
import { Button, Modal, Toggle, EmptyState } from '../shared/UI';
import { DonutChartCard, HorizontalBarCard, StackedBarChartCard, CHART_COLORS } from '../ChartContainer';
import type { AdditionalScope, AdditionalScopeItem } from '../../types';
import { InvoiceToolbar } from '../shared/InvoiceButton';
import { TabActionBar } from '../shared/TabActionBar';

const COLOR_OPTIONS = ['blue','teal','green','purple','orange','amber','red','gray'];
const DOT: Record<string,string> = {blue:'bg-blue-500',teal:'bg-teal-500',green:'bg-green-500',purple:'bg-purple-500',orange:'bg-orange-500',amber:'bg-amber-500',red:'bg-red-500',gray:'bg-gray-400'};
const UNITS = ['Lot','m²','m','Nr','Tonne','kg','Litre','Week','Day','Month'];

export const AdditionalTab: React.FC<{ visibleSection?: 'all' | 'items' | 'final' }> = ({ visibleSection = 'all' }) => {
  const { project, can, addAdditionalScope, updateAdditionalScope, deleteAdditionalScope, toggleAdditionalScope, addAdditionalScopeItem, updateAdditionalScopeItem, deleteAdditionalScopeItem } = useStore();
  const { fmt } = useApp();
  const canEdit = can('editCalculations');

  const totalAll      = project.additionalScopes.reduce((s,sc)=>s+sc.items.reduce((s2,i)=>s2+i.quantity*i.unitRate,0),0);
  const totalIncluded = project.additionalScopes.filter(s=>s.included).reduce((s,sc)=>s+sc.items.reduce((s2,i)=>s2+i.quantity*i.unitRate,0),0);

  // Chart data
  const scopeDonut = useMemo(() => project.additionalScopes.filter(s=>s.included).map(sc=>({
    name: sc.name, value: sc.items.reduce((s,i)=>s+i.quantity*i.unitRate,0)
  })).filter(d=>d.value>0),[project.additionalScopes]);

  const topItems = useMemo(() => {
    const items: {name:string;value:number}[] = [];
    project.additionalScopes.filter(s=>s.included).forEach(sc=>{
      sc.items.forEach(i=>items.push({name:i.description.slice(0,22),value:i.quantity*i.unitRate}));
    });
    return items.sort((a,b)=>b.value-a.value).slice(0,8);
  },[project.additionalScopes]);

  const scopeCompare = useMemo(() => project.additionalScopes.map(sc=>({
    name: sc.name.slice(0,14),
    Included: sc.included ? sc.items.reduce((s,i)=>s+i.quantity*i.unitRate,0) : 0,
    Excluded: !sc.included ? sc.items.reduce((s,i)=>s+i.quantity*i.unitRate,0) : 0,
  })),[project.additionalScopes]);

  // Scope modal
  const [scopeModal,setScopeModal]=useState(false);
  const [scopeEdit,setScopeEdit]=useState<AdditionalScope|null>(null);
  const [scopeForm,setScopeForm]=useState<Omit<AdditionalScope,'id'|'items'>>({name:'',description:'',included:true,color:'blue'});
  const openAddScope=()=>{setScopeEdit(null);setScopeForm({name:'',description:'',included:true,color:'blue'});setScopeModal(true);};
  const openEditScope=(s:AdditionalScope)=>{setScopeEdit(s);setScopeForm({name:s.name,description:s.description,included:s.included,color:s.color});setScopeModal(true);};
  const saveScope=()=>{if(scopeEdit)updateAdditionalScope(scopeEdit.id,scopeForm);else addAdditionalScope({...scopeForm,items:[]});setScopeModal(false);};

  // Item modal
  const [itemModal,setItemModal]=useState(false);
  const [itemScopeId,setItemScopeId]=useState('');
  const [itemEdit,setItemEdit]=useState<AdditionalScopeItem|null>(null);
  const mkItemForm=():Omit<AdditionalScopeItem,'id'>=>({description:'',quantity:1,unit:'Day',unitRate:0,notes:'',scopeKnown:false,dailyCost:0,dailyOutput:0,durationDays:0});
  const [itemForm,setItemForm]=useState<Omit<AdditionalScopeItem,'id'>>(mkItemForm());
  const openAddItem=(scopeId:string)=>{setItemScopeId(scopeId);setItemEdit(null);setItemForm(mkItemForm());setItemModal(true);};
  const openEditItem=(scopeId:string,item:AdditionalScopeItem)=>{setItemScopeId(scopeId);setItemEdit(item);setItemForm({description:item.description,quantity:item.quantity,unit:item.unit,unitRate:item.unitRate,notes:item.notes,scopeKnown:item.scopeKnown??false,dailyCost:item.dailyCost??0,dailyOutput:item.dailyOutput??0,durationDays:item.durationDays??0});setItemModal(true);};

  // ─── Scope Known / Scope Unknown live calculation ───────────────────────
  // Scope Unknown (early stage): unit = Lot/Day, Unit Rate = Daily Cost ÷ 1 (cost per day of work)
  // Scope Known: Quantity = total scope, Duration = Quantity ÷ Daily Output, Total = Duration × Daily Cost
  const dailyOutputSafe = itemForm.dailyOutput && itemForm.dailyOutput > 0 ? itemForm.dailyOutput : 0;
  const computedDuration = itemForm.scopeKnown
    ? (dailyOutputSafe > 0 ? itemForm.quantity / dailyOutputSafe : 0)
    : itemForm.quantity; // unknown-scope: "quantity" IS the number of days/lots
  const computedUnitRate = itemForm.scopeKnown
    ? (dailyOutputSafe > 0 ? (itemForm.dailyCost ?? 0) / dailyOutputSafe : 0)
    : (itemForm.dailyCost ?? 0);
  const computedTotal = itemForm.scopeKnown
    ? computedDuration * (itemForm.dailyCost ?? 0)
    : itemForm.quantity * (itemForm.dailyCost ?? 0);

  const saveItem=()=>{
    const usingDailyLogic = (itemForm.dailyCost ?? 0) > 0;
    const finalItem = usingDailyLogic
      ? { ...itemForm, unitRate: computedUnitRate, durationDays: computedDuration, unit: itemForm.scopeKnown ? itemForm.unit : (['Lot','Day'].includes(itemForm.unit) ? itemForm.unit : 'Day') }
      : itemForm;
    if(itemEdit)updateAdditionalScopeItem(itemScopeId,itemEdit.id,finalItem);else addAdditionalScopeItem(itemScopeId,finalItem);setItemModal(false);
  };

  const InputPanel = (
    <>
      <PanelLabel label="Input — Additional Scopes" right={<TabActionBar tab="additional" itemLabel="additional scope items"/>}/>
    <ProjectSetupPanel defaultOpen={false}/>
      <div className="flex items-center justify-between">
        <p className="text-xs font-semibold text-gray-500">Named Scopes</p>
        {canEdit&&<Button variant="primary" size="xs" onClick={openAddScope} icon={<svg className="w-3 h-3" fill="none" viewBox="0 0 24 24" stroke="currentColor"><path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M12 4v16m8-8H4"/></svg>}>New Scope</Button>}
      </div>
      {project.additionalScopes.length===0&&<EmptyState title="No additional scopes" description="Add scaffolding, consumables, mob/demob, etc." action={canEdit?<Button variant="primary" onClick={openAddScope}>Add First Scope</Button>:undefined}/>}
      {project.additionalScopes.map(scope=>{
        const scopeTotal=scope.items.reduce((s,i)=>s+i.quantity*i.unitRate,0);
        return (
          <SectionCard key={scope.id} title={scope.name} subtitle={`${scope.items.length} items · ${fmt(scopeTotal)}`} accent={scope.color as any}
            action={<div className="flex items-center gap-2">
              {canEdit&&<Toggle checked={scope.included} onChange={()=>toggleAdditionalScope(scope.id)}/>}
              {canEdit&&<div className="flex gap-1">
                <button onClick={()=>openEditScope(scope)} className="p-1 text-navy-300 hover:text-white rounded"><svg className="w-3 h-3" fill="none" viewBox="0 0 24 24" stroke="currentColor"><path strokeLinecap="round" strokeLinejoin="round" strokeWidth={1.5} d="M11 5H6a2 2 0 00-2 2v11a2 2 0 002 2h11a2 2 0 002-2v-5m-1.414-9.414a2 2 0 112.828 2.828L11.828 15H9v-2.828l8.586-8.586z"/></svg></button>
                <button onClick={()=>deleteAdditionalScope(scope.id)} className="p-1 text-navy-300 hover:text-red-400 rounded"><svg className="w-3 h-3" fill="none" viewBox="0 0 24 24" stroke="currentColor"><path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M6 18L18 6M6 6l12 12"/></svg></button>
              </div>}
            </div>}
          >
            {scope.items.length===0?(
              <div className="flex items-center justify-between py-1">
                <p className="text-xs text-gray-400">No line items</p>
                {canEdit&&<Button variant="ghost" size="xs" onClick={()=>openAddItem(scope.id)}>+ Add Item</Button>}
              </div>
            ):(
              <>
                <table className="w-full">
                  <thead><tr className="border-b border-gray-100">
                    <th className="text-left py-1 text-xs text-gray-400">Description</th>
                    <th className="text-right py-1 text-xs text-gray-400">Qty</th>
                    <th className="text-left py-1 text-xs text-gray-400 pl-1">Unit</th>
                    <th className="text-right py-1 text-xs text-gray-400">Rate</th>
                    <th className="text-right py-1 text-xs text-gray-400">Total</th>
                    {canEdit&&<th/>}
                  </tr></thead>
                  <tbody>
                    {scope.items.map(item=>(
                      <tr key={item.id} className="border-t border-gray-50 hover:bg-gray-50">
                        <td className="py-1 text-xs text-gray-700 max-w-[100px] truncate">{item.description}</td>
                        <td className="py-1 text-xs text-right font-mono text-gray-600">{item.quantity.toLocaleString()}</td>
                        <td className="py-1 text-xs text-gray-400 pl-1">{item.unit}</td>
                        <td className="py-1 text-xs text-right font-mono text-gray-600">{fmt(item.unitRate)}</td>
                        <td className="py-1 text-xs text-right font-mono font-semibold text-gray-800">{fmt(item.quantity*item.unitRate)}</td>
                        {canEdit&&<td><div className="flex gap-0.5">
                          <button onClick={()=>openEditItem(scope.id,item)} className="p-0.5 text-gray-300 hover:text-navy-600 rounded"><svg className="w-3 h-3" fill="none" viewBox="0 0 24 24" stroke="currentColor"><path strokeLinecap="round" strokeLinejoin="round" strokeWidth={1.5} d="M11 5H6a2 2 0 00-2 2v11a2 2 0 002 2h11a2 2 0 002-2v-5m-1.414-9.414a2 2 0 112.828 2.828L11.828 15H9v-2.828l8.586-8.586z"/></svg></button>
                          <button onClick={()=>deleteAdditionalScopeItem(scope.id,item.id)} className="p-0.5 text-gray-300 hover:text-red-500 rounded"><svg className="w-3 h-3" fill="none" viewBox="0 0 24 24" stroke="currentColor"><path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M6 18L18 6M6 6l12 12"/></svg></button>
                        </div></td>}
                      </tr>
                    ))}
                  </tbody>
                  <tfoot><tr className="border-t border-gray-200 bg-gray-50">
                    <td colSpan={4} className="py-1 text-xs font-semibold text-gray-500">Subtotal</td>
                    <td className="py-1 text-right text-xs font-bold font-mono text-gray-800">{fmt(scopeTotal)}</td>
                    {canEdit&&<td/>}
                  </tr></tfoot>
                </table>
                {canEdit&&<Button variant="ghost" size="xs" onClick={()=>openAddItem(scope.id)} icon={<svg className="w-3 h-3" fill="none" viewBox="0 0 24 24" stroke="currentColor"><path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M12 4v16m8-8H4"/></svg>}>Add Line Item</Button>}
              </>
            )}
          </SectionCard>
        );
      })}
    </>
  );

  const DisplayPanel = (
    <>
      <PanelLabel label="Live Results — Additional Scopes"/>
      <div className="grid grid-cols-2 xl:grid-cols-4 gap-2">
        <KpiCard label="Included Total" value={fmt(totalIncluded)} sub={`${project.additionalScopes.filter(s=>s.included).length} active scopes`} color="teal"/>
        <KpiCard label="All Scopes" value={fmt(totalAll)} sub={`${project.additionalScopes.length} defined`} color="navy"/>
        <KpiCard label="Excluded" value={fmt(totalAll-totalIncluded)} sub="toggled off" color="amber"/>
        <KpiCard label="Line Items" value={String(project.additionalScopes.reduce((s,sc)=>s+sc.items.length,0))} sub="total entries" color="purple"/>
      </div>

      {scopeDonut.length>0?(
        <DonutChartCard title="Cost Share by Scope" subtitle="Included scopes only" data={scopeDonut} height={230}/>
      ):(
        <div className="bg-white rounded-xl border border-gray-100 p-8 text-center"><p className="text-xs text-gray-400">Add scopes with items to see charts</p></div>
      )}

      {topItems.length>0&&(
        <HorizontalBarCard title="Top Line Items by Cost" subtitle="Highest-value individual line items" data={topItems} color={CHART_COLORS.navy} height={Math.max(180,topItems.length*32+80)}/>
      )}

      {scopeCompare.length>1&&(
        <StackedBarChartCard
          title="Included vs Excluded by Scope"
          subtitle="Toggle scopes to update"
          data={scopeCompare}
          keys={[{key:'Included',label:'Included',color:CHART_COLORS.teal},{key:'Excluded',label:'Excluded',color:CHART_COLORS.gray}]}
          height={220}
        />
      )}

      {/* Scope cost breakdown table */}
      {project.additionalScopes.length>0&&(
        <div className="bg-white rounded-xl border border-gray-100 shadow-sm overflow-hidden">
          <div className="px-4 py-3 border-b border-gray-100">
            <p className="text-xs font-semibold text-gray-700">Scope Summary</p>
          </div>
          <table className="w-full">
            <thead><tr className="bg-gray-50 border-b border-gray-100">
              <th className="text-left py-2 px-4 text-xs font-semibold text-gray-400">Scope</th>
              <th className="text-right py-2 px-4 text-xs font-semibold text-gray-400">Items</th>
              <th className="text-right py-2 px-4 text-xs font-semibold text-gray-400">Total</th>
              <th className="text-center py-2 px-4 text-xs font-semibold text-gray-400">Status</th>
            </tr></thead>
            <tbody>
              {project.additionalScopes.map((sc,i)=>{
                const total=sc.items.reduce((s,it)=>s+it.quantity*it.unitRate,0);
                return (
                  <tr key={sc.id} className="border-t border-gray-50 hover:bg-gray-50">
                    <td className="py-2 px-4">
                      <div className="flex items-center gap-2">
                        <span className={`w-2.5 h-2.5 rounded-full flex-shrink-0 ${DOT[sc.color]??'bg-gray-400'}`}/>
                        <span className="text-xs text-gray-700">{sc.name}</span>
                      </div>
                    </td>
                    <td className="py-2 px-4 text-xs text-right text-gray-500">{sc.items.length}</td>
                    <td className="py-2 px-4 text-xs text-right font-mono font-semibold text-gray-800">{fmt(total)}</td>
                    <td className="py-2 px-4 text-center">
                      <span className={`text-xs px-2 py-0.5 rounded-full font-medium ${sc.included?'bg-green-50 text-green-700':'bg-gray-100 text-gray-400'}`}>
                        {sc.included?'Included':'Excluded'}
                      </span>
                    </td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>
      )}
    </>
  );

  // Focused single-section views for the Additional Scopes guided hub (see
  // AdditionalHub.tsx). Additional Scopes has no separate Setup/System/Team
  // concept — a "scope" here doubles as both the definition and its line
  // items in one editor — so only 2 real steps exist: Scopes & Items, and
  // Cost Breakdown. Reuses the exact same InputPanel/DisplayPanel content
  // built above, just without SplitLayout's side-by-side wrapper.
  if (visibleSection === 'items') {
    return <div className="h-full overflow-y-auto p-3 space-y-2.5">{InputPanel}</div>;
  }
  if (visibleSection === 'final') {
    return <div className="h-full overflow-y-auto p-3 space-y-2.5">{DisplayPanel}</div>;
  }

  return (
    <>
      <SplitLayout left={InputPanel} right={DisplayPanel} toolbar={<InvoiceToolbar section="additional"/>}/>

      <Modal open={scopeModal} onClose={()=>setScopeModal(false)} title={scopeEdit?'Edit Scope':'New Additional Scope'} size="sm"
        footer={<><Button variant="ghost" onClick={()=>setScopeModal(false)}>Cancel</Button><Button variant="primary" onClick={saveScope}>{scopeEdit?'Save':'Create'}</Button></>}
      >
        <div className="space-y-3">
          <Field label="Scope Name"><input value={scopeForm.name} onChange={e=>setScopeForm(f=>({...f,name:e.target.value}))} className="w-full border border-gray-200 rounded-lg text-sm px-2.5 py-1.5 focus:outline-none focus:ring-2 focus:ring-navy-500" placeholder="e.g. Scaffolding & Access"/></Field>
          <Field label="Description"><input value={scopeForm.description} onChange={e=>setScopeForm(f=>({...f,description:e.target.value}))} className="w-full border border-gray-200 rounded-lg text-sm px-2.5 py-1.5 focus:outline-none focus:ring-2 focus:ring-navy-500"/></Field>
          <Field label="Badge Color">
            <div className="flex flex-wrap gap-2 pt-1">
              {COLOR_OPTIONS.map(c=>(
                <button key={c} onClick={()=>setScopeForm(f=>({...f,color:c}))}
                  className={`w-6 h-6 rounded-full ${DOT[c]} transition-all ${scopeForm.color===c?'ring-2 ring-offset-2 ring-gray-400 scale-110':'opacity-50 hover:opacity-100'}`}/>
              ))}
            </div>
          </Field>
          <Toggle checked={scopeForm.included} onChange={v=>setScopeForm(f=>({...f,included:v}))} label="Include in grand total"/>
        </div>
      </Modal>

      <Modal open={itemModal} onClose={()=>setItemModal(false)} title={itemEdit?'Edit Line Item':'Add Line Item'} size="sm"
        footer={<><Button variant="ghost" onClick={()=>setItemModal(false)}>Cancel</Button><Button variant="primary" onClick={saveItem}>{itemEdit?'Save':'Add'}</Button></>}
      >
        <div className="space-y-3">
          <Field label="Description"><input value={itemForm.description} onChange={e=>setItemForm(f=>({...f,description:e.target.value}))} className="w-full border border-gray-200 rounded-lg text-sm px-2.5 py-1.5 focus:outline-none focus:ring-2 focus:ring-navy-500" placeholder="e.g. Scaffold Erection"/></Field>

          {/* Scope Known / Unknown toggle */}
          <div className="flex items-center gap-3 p-2.5 bg-navy-50 rounded-lg border border-navy-100">
            <Toggle checked={!!itemForm.scopeKnown} onChange={v=>setItemForm(f=>({...f,scopeKnown:v,unit:v?'m²':'Day'}))}/>
            <div>
              <p className="text-xs font-semibold text-navy-700">{itemForm.scopeKnown?'Scope Known':'Scope Unknown (early stage)'}</p>
              <p className="text-xs text-navy-500">{itemForm.scopeKnown?'Enter total quantity — duration is calculated for you':'Quote a day-rate / lot-rate without committing to a quantity yet'}</p>
            </div>
          </div>

          {itemForm.scopeKnown ? (
            <>
              <FieldRow>
                <Field label="Total Quantity (scope)" hint="e.g. 650 m²"><NumInput value={itemForm.quantity} onChange={v=>setItemForm(f=>({...f,quantity:v}))} min={0}/></Field>
                <Field label="Unit">
                  <select value={itemForm.unit} onChange={e=>setItemForm(f=>({...f,unit:e.target.value}))} className="w-full border border-gray-200 rounded-lg text-sm px-2.5 py-1.5 focus:outline-none focus:ring-2 focus:ring-navy-500">
                    {UNITS.map(u=><option key={u} value={u}>{u}</option>)}
                  </select>
                </Field>
              </FieldRow>
              <FieldRow>
                <Field label="Daily Output" hint="unit/day"><NumInput value={itemForm.dailyOutput??0} onChange={v=>setItemForm(f=>({...f,dailyOutput:v}))} min={0}/></Field>
                <Field label="Daily Cost"><CurrencyInput value={itemForm.dailyCost??0} onChange={v=>setItemForm(f=>({...f,dailyCost:v}))} min={0}/></Field>
              </FieldRow>
              <div className="bg-blue-50 p-2 rounded-lg border border-blue-100 text-xs text-blue-700 space-y-0.5">
                <p>Duration = Quantity ÷ Daily Output = <strong className="font-mono">{computedDuration.toFixed(2)} days</strong></p>
                <p>Unit Rate = Daily Cost ÷ Daily Output = <strong className="font-mono">{fmt(computedUnitRate)}</strong> / {itemForm.unit}</p>
                <p>Total Cost = Duration × Daily Cost = <strong className="font-mono">{fmt(computedTotal)}</strong></p>
              </div>
            </>
          ) : (
            <>
              <FieldRow>
                <Field label="Number of Days / Lots"><NumInput value={itemForm.quantity} onChange={v=>setItemForm(f=>({...f,quantity:v}))} min={0}/></Field>
                <Field label="Unit">
                  <select value={itemForm.unit} onChange={e=>setItemForm(f=>({...f,unit:e.target.value}))} className="w-full border border-gray-200 rounded-lg text-sm px-2.5 py-1.5 focus:outline-none focus:ring-2 focus:ring-navy-500">
                    <option value="Day">Day</option>
                    <option value="Lot">Lot</option>
                  </select>
                </Field>
              </FieldRow>
              <Field label="Daily Cost" hint="Total daily cost of the crew/resource — this becomes the Unit Rate"><CurrencyInput value={itemForm.dailyCost??0} onChange={v=>setItemForm(f=>({...f,dailyCost:v}))} min={0}/></Field>
              <div className="bg-blue-50 p-2 rounded-lg border border-blue-100 text-xs text-blue-700 space-y-0.5">
                <p>Unit Rate (cost per {itemForm.unit.toLowerCase()}) = <strong className="font-mono">{fmt(computedUnitRate)}</strong></p>
                <p>Total Cost = Quantity × Unit Rate = <strong className="font-mono">{fmt(computedTotal)}</strong></p>
              </div>
            </>
          )}

          <div className="border-t border-gray-100 pt-2">
            <p className="text-xs text-gray-400 mb-1.5">Or skip the daily-rate logic and enter a flat rate manually:</p>
            <Field label="Unit Rate (manual override)"><CurrencyInput value={itemForm.unitRate} onChange={v=>setItemForm(f=>({...f,unitRate:v,dailyCost:0}))} min={0}/></Field>
          </div>

          <Field label="Notes"><input value={itemForm.notes} onChange={e=>setItemForm(f=>({...f,notes:e.target.value}))} className="w-full border border-gray-200 rounded-lg text-sm px-2.5 py-1.5 focus:outline-none focus:ring-2 focus:ring-navy-500" placeholder="Optional"/></Field>
        </div>
      </Modal>
    </>
  );
};
