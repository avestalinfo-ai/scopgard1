import React, { useState, useMemo } from 'react';
import { useStore } from '../../store';
import {
  calcGrandTotal, calcPaintingCosts, calcInsulationCosts,
  getIncludedScopeIds
} from '../../utils/calculations';
import { useApp } from '../../context/AppContext';
import { SplitLayout, PanelLabel } from '../layout/SplitLayout';
import { SectionCard, Field, NumInput, KpiCard } from '../FormField';
import { Button, Toggle, Badge } from '../shared/UI';
import {
  WaterfallChartCard, DonutChartCard
} from '../ChartContainer';

const WhatIfSlider: React.FC<{label:string;value:number;onChange:(v:number)=>void;disabled?:boolean}> = ({label,value,onChange,disabled}) => {
  const pct = Math.round((value-1)*100);
  const color = value>1?'text-red-500':value<1?'text-green-600':'text-gray-400';
  return (
    <div className="space-y-1">
      <div className="flex items-center justify-between">
        <span className="text-xs text-gray-600">{label}</span>
        <span className={`text-xs font-bold font-mono ${color}`}>{value.toFixed(2)}× {pct!==0&&`(${pct>0?'+':''}${pct}%)`}</span>
      </div>
      <input type="range" min={0.5} max={2.0} step={0.05} value={value} disabled={disabled}
        onChange={e=>onChange(parseFloat(e.target.value))}
        className="w-full h-1.5 rounded-full appearance-none cursor-pointer disabled:cursor-not-allowed accent-navy-600 bg-gray-200"/>
      <div className="flex justify-between text-xs text-gray-300"><span>0.5×</span><span>1×</span><span>2×</span></div>
    </div>
  );
};

export const SummaryTab: React.FC = () => {
  const { project, whatIf, updateWhatIf, resetWhatIf, updateMarkup, can, toggleScope, toggleAdditionalScope, company } = useStore();
  const { fmt, fmtArea, units, displayMode, currencyConfig } = useApp();
  const [pdfLoading, setPdfLoading] = useState(false);
  const [excelLoading, setExcelLoading] = useState(false);
  const canEdit = can('editCalculations');
  const canSliders = can('useWhatIfSliders');
  const totals = useMemo(() => calcGrandTotal(project, whatIf), [project, whatIf]);

  const paintCosts = useMemo(() => calcPaintingCosts(project, whatIf), [project, whatIf]);
  const insCosts   = useMemo(() => calcInsulationCosts(project, whatIf), [project, whatIf]);

  const isWhatIfActive = whatIf.labourMultiplier!==1||whatIf.materialMultiplier!==1||whatIf.overheadMultiplier!==1;

  // ── Chart data ──────────────────────────────────────────────────────────────

  // Waterfall: subtotal → overhead → profit → contingency → total
  const waterfallData = [
    { name:'Painting',   value: totals.paintingMaterial+totals.paintingLabour },
    { name:'Insulation', value: totals.insulationMaterial+totals.insulationLabour },
    { name:'Resources',  value: totals.resourcesLabour+totals.resourcesEquipment },
    { name:'Additional', value: totals.additionalScopes },
    { name:'Scaffolding', value: totals.scaffolding },
    { name:'Overhead',   value: totals.overhead },
    { name:'Profit',     value: totals.profit },
    { name:'Contingency',value: totals.contingency },
    { name:'TOTAL',      value: totals.grandTotal, isTotal: true },
  ];

  // Cost split donut
  const costSplitDonut = [
    { name:'Paint Material',  value: totals.paintingMaterial },
    { name:'Paint Labour',    value: totals.paintingLabour },
    { name:'Insul Material',  value: totals.insulationMaterial },
    { name:'Insul Labour',    value: totals.insulationLabour },
    { name:'Resources Labour',value: totals.resourcesLabour },
    { name:'Resources Equip', value: totals.resourcesEquipment },
    { name:'Additional',      value: totals.additionalScopes },
    { name:'Scaffolding',     value: totals.scaffolding },
    { name:'Overhead+Profit', value: totals.overhead+totals.profit+totals.contingency },
  ].filter(d=>d.value>0);

  // Markup breakdown
  const markupBar = [
    { name:'Subtotal',    Base:totals.subtotal, Extra:0 },
    { name:'+Overhead',   Base:totals.subtotal, Extra:totals.overhead },
    { name:'+Profit',     Base:totals.subtotal+totals.overhead, Extra:totals.profit },
    { name:'+Contingency',Base:totals.subtotal+totals.overhead+totals.profit, Extra:totals.contingency },
    { name:'Grand Total', Base:0, Extra:totals.grandTotal },
  ];

  // Scope-level breakdown. Note: 'additional' AND 'resources' tab ScopeItems
  // are intentionally excluded here.
  // 'additional': project.additionalScopes has its own separate items[] with
  // no scopeId back-reference, so it always computed to a fake ₦0 and
  // duplicated the real, correctly-costed list rendered from
  // project.additionalScopes directly below.
  // 'resources': a painting/insulation crew linked via ALL_SCOPES has its
  // inclusion and Estimated Daily Output governed by its OWN discipline's
  // scopes (see isTeamIncluded / calcTeamProductionRate — 'resources' there
  // only ever applies to discipline:'general' teams). A 'resources'-tab
  // ScopeItem meant to represent one specific painting/insulation crew (e.g.
  // seed data's old "Blasting & Painting Crew" / "Insulation Crew" entries)
  // can never correctly match that crew here, so it always computed to a
  // fake ₦0 too — its real cost is already visible via the Resources bar in
  // the waterfall chart above (totals.resourcesLabour + resourcesEquipment)
  // and on the crew's own Add Team tab.
  const scopeBreakdown = useMemo(() => {
    return project.scopes.filter(scope => scope.tab !== 'additional' && scope.tab !== 'resources').map(scope => {
      let cost = 0;
      if (scope.tab==='painting') {
        const items = project.paintingItems.filter(p=>p.scopeId===scope.id);
        cost = paintCosts.filter(c=>items.some(p=>p.id===c.itemId)).reduce((s,c)=>s+c.total,0);
      } else if (scope.tab==='insulation') {
        const items = project.insulationItems.filter(i=>i.scopeId===scope.id);
        cost = insCosts.filter(c=>items.some(i=>i.id===c.itemId)).reduce((s,c)=>s+c.total,0);
      }
      return { ...scope, cost };
    });
  },[project, paintCosts, insCosts]);

  // Benchmark data
  // Scope Card toggle fix: totals.paintingMaterial/insulationMaterial are
  // already correctly scope-filtered (via calcGrandTotal), but this
  // denominator previously summed EVERY item's area including excluded
  // scopes — so excluding a scope shrank the numerator without shrinking
  // the denominator, silently deflating the "cost per m²" benchmark figure.
  const includedScopeIdsForBenchmark = useMemo(() => getIncludedScopeIds(project), [project]);
  const benchmarks = [
    { label:'C3 Coating', low:3200, high:5500, yours:totals.paintingMaterial/Math.max(1,project.paintingItems.filter(p=>includedScopeIdsForBenchmark.has(p.scopeId)).reduce((s,p)=>s+p.surfaceArea,0)) },
    { label:'Insulation',  low:11000,high:18000,yours:(totals.insulationMaterial+totals.insulationLabour)/Math.max(1,project.insulationItems.filter(i=>includedScopeIdsForBenchmark.has(i.scopeId)).reduce((s,i)=>s+i.surfaceArea,0)) },
  ];

  // ── INPUT PANEL (controls + markup + what-if) ────────────────────────────
  const InputPanel = (
    <>
      <PanelLabel label="Summary Controls"/>

      {/* Project info */}
      <SectionCard title="Project" accent="navy">
        <div className="space-y-1.5">
          {[['Project',project.meta.name],['Client',project.meta.clientName],['Ref',project.meta.projectNumber],['Location',project.meta.location]].map(([k,v])=>(
            <div key={k} className="flex gap-2 items-baseline">
              <span className="text-xs text-gray-400 w-16 flex-shrink-0">{k}</span>
              <span className="text-xs font-medium text-gray-700 truncate">{v}</span>
            </div>
          ))}
        </div>
      </SectionCard>

      {/* Markup rates */}
      <SectionCard title="Markup Rates" subtitle="Overhead, profit & contingency" accent="teal">
        <div className="grid grid-cols-3 gap-2">
          <Field label="Overhead %">
            <div className="flex items-center gap-1">
              <NumInput value={project.overheadPercent} onChange={v=>updateMarkup(v,undefined,undefined)} min={0} max={50} suffix="%" readOnly={!canEdit}/>
            </div>
          </Field>
          <Field label="Profit %">
            <NumInput value={project.profitPercent} onChange={v=>updateMarkup(undefined,v,undefined)} min={0} max={50} suffix="%" readOnly={!canEdit}/>
          </Field>
          <Field label="Contingency %">
            <NumInput value={project.contingencyPercent} onChange={v=>updateMarkup(undefined,undefined,v)} min={0} max={30} suffix="%" readOnly={!canEdit}/>
          </Field>
        </div>
      </SectionCard>

      {/* What-if sliders */}
      {canSliders&&(
        <SectionCard title="What-If Analysis" subtitle="Scenario modelling" accent="amber"
          action={isWhatIfActive&&<Button variant="secondary" size="xs" onClick={resetWhatIf}>Reset</Button>}
        >
          {isWhatIfActive&&<div className="mb-2 px-2 py-1.5 bg-amber-50 border border-amber-200 rounded-lg text-xs text-amber-700">⚠ Scenario mode active</div>}
          <div className="space-y-3">
            <WhatIfSlider label="Labour Multiplier" value={whatIf.labourMultiplier} onChange={v=>updateWhatIf({labourMultiplier:v})}/>
            <WhatIfSlider label="Material Multiplier" value={whatIf.materialMultiplier} onChange={v=>updateWhatIf({materialMultiplier:v})}/>
            <WhatIfSlider label="Overhead Multiplier" value={whatIf.overheadMultiplier} onChange={v=>updateWhatIf({overheadMultiplier:v})}/>
          </div>
        </SectionCard>
      )}

      {/* Scope toggles */}
      <SectionCard title="Scope Inclusion" subtitle="Toggle to include/exclude from total" accent="green" collapsible defaultOpen={true}>
        <div className="space-y-1.5">
          {scopeBreakdown.map(scope=>(
            <div key={scope.id} className="flex items-center justify-between py-1 border-b border-gray-50 last:border-0">
              <div className="flex items-center gap-2 flex-1 min-w-0">
                <span className={`w-2 h-2 rounded-full flex-shrink-0 ${scope.included?'bg-teal-400':'bg-gray-200'}`}/>
                <span className="text-xs text-gray-700 truncate">{scope.name}</span>
              </div>
              <div className="flex items-center gap-2 flex-shrink-0">
                <span className="text-xs font-mono text-gray-500">{fmt(scope.cost)}</span>
                {canEdit&&<Toggle checked={scope.included} onChange={()=>toggleScope(scope.id)}/>}
              </div>
            </div>
          ))}
          {project.additionalScopes.map(scope=>(
            <div key={scope.id} className="flex items-center justify-between py-1 border-b border-gray-50 last:border-0">
              <div className="flex items-center gap-2 flex-1 min-w-0">
                <span className={`w-2 h-2 rounded-full flex-shrink-0 ${scope.included?'bg-amber-400':'bg-gray-200'}`}/>
                <span className="text-xs text-gray-700 truncate">{scope.name}</span>
                <Badge color="amber" className="text-xs">Add-on</Badge>
              </div>
              <div className="flex items-center gap-2 flex-shrink-0">
                <span className="text-xs font-mono text-gray-500">{fmt(scope.items.reduce((s,i)=>s+i.quantity*i.unitRate,0))}</span>
                {canEdit&&<Toggle checked={scope.included} onChange={()=>toggleAdditionalScope(scope.id)}/>}
              </div>
            </div>
          ))}
        </div>
      </SectionCard>
    </>
  );

  // ── DISPLAY PANEL ────────────────────────────────────────────────────────────
  const DisplayPanel = (
    <>
      <PanelLabel label="Grand Summary — Live Totals"/>

      {/* Hero KPIs — Overhead and Profit are shown as separate boxes (each
          driven by its own % rate on the left) rather than combined, so the
          two markups can be read and audited independently. */}
      <div className="grid grid-cols-2 xl:grid-cols-3 gap-2">
        <KpiCard label="Grand Total" value={fmt(totals.grandTotal)} sub="all sections, incl. markup" color="teal"/>
        <KpiCard label="Subtotal" value={fmt(totals.subtotal)} sub="sum of all sections, before markup" color="navy"/>
        <KpiCard label="Contingency" value={fmt(totals.contingency)} sub={`${project.contingencyPercent}% risk buffer`} color="amber"/>
        <KpiCard label="Overhead" value={fmt(totals.overhead)} sub={`${project.overheadPercent}% of subtotal — indirect running costs`} color="blue"/>
        <KpiCard label="Profit" value={fmt(totals.profit)} sub={`${project.profitPercent}% of (subtotal + overhead) — your margin`} color="purple"/>
        <KpiCard label="VAT" value={project.vatEnabled?fmt(totals.vat):'Not applied'} sub={project.vatEnabled?`${project.vatPercent}% on final amount`:'enable VAT in Preferences'} color="navy"/>
      </div>

      {/* Summary Display Mode shows only the KPI totals above this point.
          Detailed (and Quotation/Invoice, which are about what PDF export
          produces rather than what's shown on screen) show everything —
          this is the one place displayMode actually changes behavior. */}
      {displayMode !== 'summary' && (
      <>
      {/* Waterfall */}
      <WaterfallChartCard
        title="Cost Build-Up (Waterfall)"
        subtitle="From scope subtotals to grand total"
        data={waterfallData}
        height={260}
      />

      <div className="grid grid-cols-1 xl:grid-cols-2 gap-3">
        {/* Cost split donut */}
        <DonutChartCard title="Grand Total Cost Split" subtitle="All categories including markup" data={costSplitDonut} height={240}/>

        {/* Horizontal breakdown bars */}
        <div className="bg-white rounded-xl border border-gray-100 shadow-sm p-4">
          <p className="text-xs font-semibold text-gray-700 mb-3 leading-none">Cost Breakdown</p>
          {[
            { label:'Paint Material',   value:totals.paintingMaterial,   color:'bg-blue-500' },
            { label:'Paint Labour',     value:totals.paintingLabour,     color:'bg-blue-300' },
            { label:'Insul Material',   value:totals.insulationMaterial, color:'bg-teal-500' },
            { label:'Insul Labour',     value:totals.insulationLabour,   color:'bg-teal-300' },
            { label:'Resources Labour', value:totals.resourcesLabour,    color:'bg-green-500' },
            { label:'Resources Equip',  value:totals.resourcesEquipment, color:'bg-green-300' },
            { label:'Additional',       value:totals.additionalScopes,   color:'bg-amber-400' },
            { label:'Scaffolding',      value:totals.scaffolding,        color:'bg-purple-400' },
            { label:'Overhead+Profit',  value:totals.overhead+totals.profit+totals.contingency, color:'bg-gray-300' },
          ].filter(r=>r.value>0).map(row=>{
            const pct = totals.grandTotal>0?(row.value/totals.grandTotal)*100:0;
            return (
              <div key={row.label} className="flex items-center gap-2 mb-2">
                <div className={`w-2 h-2 rounded-sm flex-shrink-0 ${row.color}`}/>
                <div className="flex-1">
                  <div className="flex justify-between text-xs mb-0.5">
                    <span className="text-gray-600">{row.label}</span>
                    <span className="font-mono text-gray-500">{pct.toFixed(1)}%</span>
                  </div>
                  <div className="h-1.5 bg-gray-100 rounded-full overflow-hidden">
                    <div className={`h-full rounded-full ${row.color} transition-all`} style={{width:`${pct}%`}}/>
                  </div>
                  <div className="text-right text-xs font-mono text-gray-400 mt-0.5">{fmt(row.value)}</div>
                </div>
              </div>
            );
          })}
        </div>
      </div>

      {/* Market benchmark */}
      {can('viewMarketBenchmark')&&(
        <div className="bg-white rounded-xl border border-gray-100 shadow-sm p-4">
          <p className="text-xs font-semibold text-gray-700 mb-3">Market Benchmark <span className="font-normal text-gray-400">(NGN/m² indicative range)</span></p>
          {benchmarks.map((b,i)=>{
            const range=b.high-b.low;
            const pos=Math.max(5,Math.min(95,((b.yours-b.low)/range)*100));
            const status=b.yours<b.low?'below':b.yours>b.high?'above':'within';
            return (
              <div key={i} className="mb-3 last:mb-0">
                <div className="flex justify-between items-center mb-1">
                  <span className="text-xs text-gray-600">{b.label}</span>
                  <div className="flex items-center gap-2">
                    <span className="text-xs font-mono text-gray-500">{fmt(b.yours)}/m²</span>
                    <span className={`text-xs px-2 py-0.5 rounded-full font-medium ${status==='within'?'bg-green-50 text-green-700':status==='below'?'bg-blue-50 text-blue-700':'bg-red-50 text-red-700'}`}>
                      {status==='within'?'✓ Market':status==='below'?'↓ Below':'↑ Above'}
                    </span>
                  </div>
                </div>
                <div className="relative h-3 bg-gray-100 rounded-full overflow-hidden">
                  <div className="absolute inset-y-0 mx-2 left-0 right-0 bg-green-100 rounded-full"/>
                  <div className="absolute top-0.5 w-2 h-2 bg-navy-700 rounded-full shadow" style={{left:`${pos}%`,transform:'translateX(-50%)'}}/>
                </div>
                <div className="flex justify-between text-xs text-gray-300 mt-0.5"><span>{fmt(b.low)}</span><span>{fmt(b.high)}</span></div>
              </div>
            );
          })}
        </div>
      )}
      </>
      )}

      {displayMode === 'summary' && (
        <div className="bg-navy-50 border border-navy-100 rounded-xl p-3 text-xs text-navy-600 flex items-center gap-2">
          <svg className="w-4 h-4 flex-shrink-0" fill="none" viewBox="0 0 24 24" stroke="currentColor"><path strokeLinecap="round" strokeLinejoin="round" strokeWidth={1.5} d="M13 16h-1v-4h-1m1-4h.01M21 12a9 9 0 11-18 0 9 9 0 0118 0z"/></svg>
          Showing totals only — switch to Detailed in Settings → Display & Units to see the full cost breakdown, charts, and benchmark.
        </div>
      )}

      {/* Export actions */}
      {(can('exportPDF')||can('exportJSON'))&&(
        <div className="bg-white rounded-xl border border-gray-100 shadow-sm p-4 flex flex-wrap gap-2">
          <p className="w-full text-xs font-semibold text-gray-700 mb-1">Export</p>
          {can('exportPDF')&&(
            <Button variant="primary" size="sm" icon={<svg className="w-3.5 h-3.5" fill="none" viewBox="0 0 24 24" stroke="currentColor"><path strokeLinecap="round" strokeLinejoin="round" strokeWidth={1.5} d="M7 21h10a2 2 0 002-2V9.414a1 1 0 00-.293-.707l-5.414-5.414A1 1 0 0012.586 3H7a2 2 0 00-2 2v14a2 2 0 002 2z"/></svg>}
              disabled={pdfLoading}
              onClick={async ()=>{
                setPdfLoading(true);
                try {
                  // Dynamic import: invoiceGenerator pulls in jspdf/html2canvas,
                  // which aren't needed until someone actually exports a PDF —
                  // keeping this out of the main bundle is most of the
                  // >500kB-chunk fix.
                  const { generateInvoice } = await import('../../utils/invoiceGenerator');
                  generateInvoice('full', project, company, whatIf, currencyConfig.symbol, displayMode === 'quotation' ? 'quotation' : 'invoice');
                } catch (err) {
                  console.error('Invoice generation failed:', err);
                  alert('PDF export failed. Please check the console for details.');
                } finally {
                  setPdfLoading(false);
                }
              }}>
              {pdfLoading ? 'Generating…' : displayMode === 'quotation' ? 'Export Quotation PDF' : 'Export PDF'}
            </Button>
          )}
          {can('exportPDF')&&(
            <Button variant="secondary" size="sm" icon={<svg className="w-3.5 h-3.5" fill="none" viewBox="0 0 24 24" stroke="currentColor"><path strokeLinecap="round" strokeLinejoin="round" strokeWidth={1.5} d="M9 17v-2a2 2 0 012-2h2a2 2 0 012 2v2m4 3H5a2 2 0 01-2-2V6a2 2 0 012-2h4l2 2h6a2 2 0 012 2v9a2 2 0 01-2 2z"/></svg>}
              disabled={excelLoading}
              onClick={async ()=>{
                setExcelLoading(true);
                try {
                  // Dynamic import: exceljs is a fairly large library — kept
                  // out of the main bundle until someone actually exports.
                  const { exportProjectExcelReport } = await import('../../utils/excelReportGenerator');
                  await exportProjectExcelReport(project, whatIf, company, currencyConfig.symbol);
                } catch (err) {
                  console.error('Excel report generation failed:', err);
                  alert('Excel export failed. Please check the console for details.');
                } finally {
                  setExcelLoading(false);
                }
              }}>
              {excelLoading ? 'Generating…' : 'Export Excel'}
            </Button>
          )}
          {can('exportJSON')&&(
            <Button variant="secondary" size="sm" icon={<svg className="w-3.5 h-3.5" fill="none" viewBox="0 0 24 24" stroke="currentColor"><path strokeLinecap="round" strokeLinejoin="round" strokeWidth={1.5} d="M4 16v1a3 3 0 003 3h10a3 3 0 003-3v-1m-4-4l-4 4m0 0l-4-4m4 4V4"/></svg>}
              onClick={()=>{const b=new Blob([JSON.stringify(project,null,2)],{type:'application/json'});const u=URL.createObjectURL(b);const a=document.createElement('a');a.href=u;a.download=`Scopgard_${project.meta.projectNumber}.json`;a.click();URL.revokeObjectURL(u);}}>
              Export JSON
            </Button>
          )}
        </div>
      )}
    </>
  );

  return <SplitLayout left={InputPanel} right={DisplayPanel}/>;
};
