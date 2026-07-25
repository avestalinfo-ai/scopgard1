import React, { useMemo, useState } from 'react';
import { useStore } from '../../store';
import { useApp } from '../../context/AppContext';
import { SplitLayout, PanelLabel } from '../layout/SplitLayout';
import { TabActionBar } from '../shared/TabActionBar';
import { Button, Modal, EmptyState, Badge, Toggle, Divider } from '../shared/UI';
import { SectionCard, Field, FieldRow, KpiCard, NumInput, SelectInput, TextInput, CurrencyInput } from '../FormField';
import { DonutChartCard, WaterfallChartCard, HorizontalBarCard, CHART_COLORS } from '../ChartContainer';
import {
  SCAFFOLD_SYSTEM_DEFAULTS, SCAFFOLD_SYSTEM_OPTIONS, SCAFFOLD_CONFIG_LABELS,
  buildDefaultScaffoldCatalog, buildDefaultScaffoldScenario,
} from '../../data/scaffoldDefaults';
import { runScaffoldScenario, compareScaffoldScenarios, type ScaffoldMarkupConfig } from '../../utils/scaffoldEngine';
import { exportScaffoldPDF, exportScaffoldCSV, exportScaffoldJSON } from '../../utils/scaffoldExport';
import type {
  ScaffoldScenario, ScaffoldSystemType, ScaffoldConfigType, ScaffoldWindZone, ScaffoldGroundType,
  ScaffoldCatalogItem,
} from '../../types';

const WIND_OPTS = [
  { value: 'sheltered', label: 'Sheltered' }, { value: 'normal', label: 'Normal' },
  { value: 'exposed', label: 'Exposed' }, { value: 'severe', label: 'Severe' },
];
const GROUND_OPTS = [
  { value: 'firm_paved', label: 'Firm / Paved' }, { value: 'compacted_soil', label: 'Compacted Soil' },
  { value: 'soft_ground', label: 'Soft Ground' }, { value: 'suspended_slab', label: 'Suspended Slab' },
];
const CONFIG_OPTS = Object.entries(SCAFFOLD_CONFIG_LABELS).map(([value, label]) => ({ value, label }));
const CATEGORY_LABELS: Record<string, string> = {
  standards: 'Standards / Verticals', ledgers: 'Ledgers / Cross-Braces', transoms: 'Transoms',
  bracing: 'Bracing', couplers: 'Couplers', base: 'Base & Foundations', platforms: 'Platforms / Boards',
  guardrails: 'Guardrails & Toeboards', ties: 'Ties', access: 'Ladders & Access', ancillary: 'Ancillary / Safety',
};
const LEVEL_STYLE: Record<string, string> = {
  info: 'bg-blue-50 text-blue-700 border-blue-200',
  warning: 'bg-amber-50 text-amber-700 border-amber-200',
  critical: 'bg-red-50 text-red-700 border-red-200',
};
// Short display form of a catalog item's quantity unit, so the Material
// Catalog can show "kg/m" for tube-and-coupler stock (sold and weighed per
// metre run) vs "kg/ea" for discrete components — rather than an
// unqualified "kg" that reads as if every row were priced by weight alone.
const UNIT_SHORT: Record<ScaffoldCatalogItem['unit'], string> = { each: 'ea', m: 'm', m2: 'm²', set: 'set' };

const BASE_CATALOG = buildDefaultScaffoldCatalog();

export const ScaffoldTab: React.FC<{ visibleSection?: 'all' | 'setup' | 'procurement' | 'boq' | 'final' }> = ({ visibleSection = 'all' }) => {
  const { project, can, whatIf, addScaffoldScenario, updateScaffoldScenario, deleteScaffoldScenario, duplicateScaffoldScenario } = useStore();
  const { fmt, currencyConfig } = useApp();
  const canEdit = can('editCalculations');
  const scenarios = project.scaffoldScenarios ?? [];
  const [activeId, setActiveId] = useState<string | null>(scenarios[0]?.id ?? null);
  const [showLog, setShowLog] = useState(false);
  const [addOpen, setAddOpen] = useState(false);
  const [newSystem, setNewSystem] = useState<ScaffoldSystemType>('ringlock');

  const active = scenarios.find(s => s.id === activeId) ?? scenarios[0] ?? null;

  const markup: ScaffoldMarkupConfig = useMemo(() => ({
    overheadPercent: project.overheadPercent, profitPercent: project.profitPercent,
    contingencyPercent: project.contingencyPercent, vatPercent: project.vatPercent, vatEnabled: project.vatEnabled,
    labourMultiplier: whatIf.labourMultiplier, materialMultiplier: whatIf.materialMultiplier,
  }), [project.overheadPercent, project.profitPercent, project.contingencyPercent, project.vatPercent, project.vatEnabled, whatIf]);

  const result = useMemo(() => active ? runScaffoldScenario(active, BASE_CATALOG, markup) : null, [active, markup]);
  const comparison = useMemo(() => scenarios.length > 1 ? compareScaffoldScenarios(scenarios, BASE_CATALOG, markup) : [], [scenarios, markup]);
  const sectionTotal = useMemo(() => scenarios.filter(s => s.included).reduce((s, sc) => s + runScaffoldScenario(sc, BASE_CATALOG, markup).cost.grandTotal, 0), [scenarios, markup]);

  const patch = (updates: Partial<ScaffoldScenario>) => { if (active) updateScaffoldScenario(active.id, updates); };

  const handleAdd = () => {
    const sc = buildDefaultScaffoldScenario(newSystem);
    addScaffoldScenario(sc);
    setAddOpen(false);
  };

  const catalog = useMemo(() => active ? BASE_CATALOG.filter(c => c.systems.includes(active.systemType)) : [], [active]);
  const setCatalogOverride = (key: string, field: keyof Pick<ScaffoldCatalogItem, 'unitCost' | 'unitWeightKg' | 'hireCostPerWeek'>, value: number) => {
    if (!active) return;
    patch({ catalogOverrides: { ...active.catalogOverrides, [key]: { ...active.catalogOverrides[key], [field]: value } } });
  };

  const donutData = result ? Object.entries(
    result.boq.lines.reduce<Record<string, number>>((acc, l) => { acc[CATEGORY_LABELS[l.category] ?? l.category] = (acc[CATEGORY_LABELS[l.category] ?? l.category] ?? 0) + l.totalWeightKg; return acc; }, {})
  ).map(([name, value]) => ({ name, value })) : [];

  const waterfallData = result ? [
    { name: active!.procurementMode === 'hire' ? 'Hire' : 'Material', value: result.cost.materialOrHireCost },
    { name: 'Loss/Damage', value: result.cost.wasteAndDamageCost },
    { name: 'Labour', value: result.cost.labourCost },
    { name: 'Supervision', value: result.cost.supervisionCost },
    ...(result.cost.salvageCredit ? [{ name: 'Salvage', value: result.cost.salvageCredit }] : []),
    { name: 'Overhead', value: result.cost.overhead },
    { name: 'Profit', value: result.cost.profit },
    { name: 'Contingency', value: result.cost.contingency },
    ...(project.vatEnabled ? [{ name: `VAT ${project.vatPercent}%`, value: result.cost.vat }] : []),
    { name: 'TOTAL', value: result.cost.grandTotal, isTotal: true },
  ] : [];

  // Focused single-section views for the Scaffolding guided hub (see
  // ScaffoldHub.tsx). Scaffolding has no Setup/Scope/Team split like
  // Painting/Insulation — it's built around a single "Scenario" concept —
  // so the steps here are adapted to what's actually here rather than
  // forcing a mismatched Setup/System/Team/Baseline split: Setup (scenario
  // switcher + Scenario/Geometry/Site Conditions), Procurement & Labour,
  // Final Cost Baseline (Bill of Quantities), Cost Breakdown (charts +
  // comparison + compliance + optimization + formula transparency).
  const scenarioSwitcher = (
    <div className="flex flex-wrap gap-1.5 items-center mb-3">
      {scenarios.map(s => (
        <button key={s.id} onClick={() => setActiveId(s.id)}
          className={`px-2.5 py-1 text-xs font-medium rounded-lg border transition-colors ${s.id === active?.id ? 'bg-navy-700 text-white border-navy-700' : 'bg-white text-gray-600 border-gray-200 hover:border-gray-300'}`}>
          {s.name} {!s.included && <span className="opacity-60">(excl.)</span>}
        </button>
      ))}
      {canEdit && <Button onClick={() => setAddOpen(true)} className="!px-2.5 !py-1 !text-xs">+ New Scenario</Button>}
    </div>
  );

  if (visibleSection === 'setup') {
    return (
      <div className="h-full overflow-y-auto p-3.5">
        {scenarioSwitcher}
        {!active && <EmptyState title="No scaffold scenarios yet" description="Add a scenario to start building a Ringlock, Cuplock, Kwikstage, Tube & Coupler, or Frame estimate." action={canEdit ? <Button onClick={() => setAddOpen(true)}>+ New Scenario</Button> : undefined} />}
        {active && (
          <div className="space-y-3">
            <SectionCard title="Scenario" accent="navy">
              <FieldRow cols={2}>
                <Field label="Name"><TextInput value={active.name} onChange={v => patch({ name: v })} disabled={!canEdit} /></Field>
                <Field label="Included in Grand Total" horizontal>
                  <Toggle checked={active.included} onChange={v => patch({ included: v })} disabled={!canEdit} />
                </Field>
              </FieldRow>
              <Field label="Description"><TextInput value={active.description} onChange={v => patch({ description: v })} disabled={!canEdit} /></Field>
              <FieldRow cols={2}>
                <Field label="Scaffold System">
                  <SelectInput value={active.systemType} options={SCAFFOLD_SYSTEM_OPTIONS} disabled={!canEdit}
                    onChange={v => {
                      const sys = SCAFFOLD_SYSTEM_DEFAULTS[v as ScaffoldSystemType];
                      patch({ systemType: v as ScaffoldSystemType, bayWidth: sys.defaultBayWidth, liftHeight: sys.defaultLiftHeight, catalogOverrides: {} });
                    }} />
                </Field>
                <Field label="Configuration">
                  <SelectInput value={active.configuration} options={CONFIG_OPTS} disabled={!canEdit}
                    onChange={v => patch({ configuration: v as ScaffoldConfigType })} />
                </Field>
              </FieldRow>
              <p className="text-xs text-gray-400">{SCAFFOLD_SYSTEM_DEFAULTS[active.systemType].description} · Ref: {SCAFFOLD_SYSTEM_DEFAULTS[active.systemType].standardEn}</p>
              {canEdit && (
                <div className="flex gap-2 pt-1">
                  <Button onClick={() => duplicateScaffoldScenario(active.id)} className="!text-xs !py-1">Duplicate</Button>
                  <Button onClick={() => { if (confirm('Delete this scenario?')) { deleteScaffoldScenario(active.id); setActiveId(scenarios.find(s => s.id !== active.id)?.id ?? null); } }} className="!text-xs !py-1 !text-red-600">Delete</Button>
                </div>
              )}
            </SectionCard>

            <SectionCard title="Geometry" accent="teal">
              <FieldRow cols={3}>
                <Field label="Length (m)"><NumInput value={active.dimensions.length} onChange={v => patch({ dimensions: { ...active.dimensions, length: v } })} decimals={1} disabled={!canEdit} /></Field>
                <Field label="Height (m)"><NumInput value={active.dimensions.height} onChange={v => patch({ dimensions: { ...active.dimensions, height: v } })} decimals={1} disabled={!canEdit} /></Field>
                <Field label="Width (m)"><NumInput value={active.dimensions.width} onChange={v => patch({ dimensions: { ...active.dimensions, width: v } })} decimals={1} disabled={!canEdit} /></Field>
              </FieldRow>
              <FieldRow cols={2}>
                <Field label="Bay Width (m)" hint={`System default ${SCAFFOLD_SYSTEM_DEFAULTS[active.systemType].defaultBayWidth}m`}>
                  <NumInput value={active.bayWidth} onChange={v => patch({ bayWidth: v })} decimals={2} disabled={!canEdit} /></Field>
                <Field label="Lift Height (m)" hint={`System default ${SCAFFOLD_SYSTEM_DEFAULTS[active.systemType].defaultLiftHeight}m`}>
                  <NumInput value={active.liftHeight} onChange={v => patch({ liftHeight: v })} decimals={2} disabled={!canEdit} /></Field>
              </FieldRow>
              <Field label="Boarding Mode">
                <SelectInput value={active.boardingMode} options={[{ value: 'top_lift_only', label: 'Top Working Lift Only' }, { value: 'every_lift', label: 'Every Lift' }]}
                  onChange={v => patch({ boardingMode: v as any })} disabled={!canEdit} />
              </Field>
            </SectionCard>

            <SectionCard title="Site Conditions" accent="amber">
              <FieldRow cols={2}>
                <Field label="Wind Zone">
                  <SelectInput value={active.siteConditions.windZone} options={WIND_OPTS} disabled={!canEdit}
                    onChange={v => patch({ siteConditions: { ...active.siteConditions, windZone: v as ScaffoldWindZone } })} />
                </Field>
                <Field label="Ground Type">
                  <SelectInput value={active.siteConditions.groundType} options={GROUND_OPTS} disabled={!canEdit}
                    onChange={v => patch({ siteConditions: { ...active.siteConditions, groundType: v as ScaffoldGroundType } })} />
                </Field>
              </FieldRow>
              <FieldRow cols={2}>
                <Field label="Tie Spacing Override (m)" hint="Leave blank to use system/wind-zone default">
                  <NumInput value={active.siteConditions.tieOverrideSpacingM ?? 0} onChange={v => patch({ siteConditions: { ...active.siteConditions, tieOverrideSpacingM: v || undefined } })} decimals={1} disabled={!canEdit} />
                </Field>
                <Field label="Tie Count Override" hint="Leave blank to use computed count">
                  <NumInput value={active.siteConditions.numTiePointsOverride ?? 0} onChange={v => patch({ siteConditions: { ...active.siteConditions, numTiePointsOverride: v || undefined } })} disabled={!canEdit} />
                </Field>
              </FieldRow>
            </SectionCard>
          </div>
        )}
        <AddScenarioModal open={addOpen} onClose={() => setAddOpen(false)} system={newSystem} onSystem={setNewSystem} onAdd={handleAdd} />
      </div>
    );
  }

  if (visibleSection === 'procurement') {
    return (
      <div className="h-full overflow-y-auto p-3.5">
        {scenarioSwitcher}
        {!active ? <EmptyState title="No scaffold scenarios yet" description="Add a scenario on the Setup step first." /> : (
          <div className="space-y-3 lg:max-w-[50%]">
            <SectionCard title="Procurement & Labour" accent="purple">
              <Field label="Procurement Mode">
                <SelectInput value={active.procurementMode} options={[{ value: 'hire', label: 'Hire (Weekly Rate)' }, { value: 'purchase', label: 'Purchase (with Salvage)' }]}
                  onChange={v => patch({ procurementMode: v as any })} disabled={!canEdit} />
              </Field>
              {active.procurementMode === 'hire'
                ? <Field label="Hire Duration (weeks)"><NumInput value={active.hireDurationWeeks} onChange={v => patch({ hireDurationWeeks: v })} disabled={!canEdit} /></Field>
                : <Field label="Salvage Value (%)"><NumInput value={active.salvagePercent} onChange={v => patch({ salvagePercent: v })} disabled={!canEdit} /></Field>}
              <FieldRow cols={2}>
                <Field label="Loss/Damage Allowance (%)" hint={`System default ${SCAFFOLD_SYSTEM_DEFAULTS[active.systemType].waterAndDamageAllowancePercent}% (0 = use default)`}>
                  <NumInput value={active.wastagePercent} onChange={v => patch({ wastagePercent: v })} decimals={1} disabled={!canEdit} /></Field>
                <Field label="Crew Size"><NumInput value={active.crewSize} onChange={v => patch({ crewSize: v })} disabled={!canEdit} /></Field>
              </FieldRow>
              <FieldRow cols={2}>
                <Field label="Labour Rate (/man-hr)"><CurrencyInput value={active.labourRatePerManHour} onChange={v => patch({ labourRatePerManHour: v })} disabled={!canEdit} /></Field>
                <Field label="Supervision Uplift (%)"><NumInput value={active.supervisionPercent} onChange={v => patch({ supervisionPercent: v })} decimals={1} disabled={!canEdit} /></Field>
              </FieldRow>
              <Field label="Notes"><TextInput value={active.notes} onChange={v => patch({ notes: v })} disabled={!canEdit} /></Field>
            </SectionCard>

            <SectionCard title="Material Catalog" subtitle="Editable per-scenario — overrides the default price book" accent="blue">
              <div className="grid grid-cols-3 gap-1.5 text-[11px] font-medium text-gray-400 px-0.5 mb-0.5">
                <span className="col-span-3 sm:col-span-1">Material</span>
                <span>Unit Cost</span>
                <span>Unit Weight</span>
              </div>
              <div className="space-y-1.5">
                {catalog.map(c => {
                  const ov = active.catalogOverrides[c.key];
                  const u = UNIT_SHORT[c.unit];
                  return (
                    <div key={c.key} className="grid grid-cols-3 gap-1.5 items-center text-xs">
                      <span className="text-gray-600 truncate col-span-3 sm:col-span-1" title={`${c.label} — priced per ${u}`}>{c.label}</span>
                      <CurrencyInput value={ov?.unitCost ?? c.unitCost} onChange={v => setCatalogOverride(c.key, 'unitCost', v)} suffix={`/${u}`} disabled={!canEdit} />
                      <NumInput value={ov?.unitWeightKg ?? c.unitWeightKg} onChange={v => setCatalogOverride(c.key, 'unitWeightKg', v)} suffix={`kg/${u}`} decimals={2} disabled={!canEdit} />
                    </div>
                  );
                })}
              </div>
            </SectionCard>
          </div>
        )}
      </div>
    );
  }

  if (visibleSection === 'boq') {
    return (
      <div className="h-full overflow-y-auto p-3.5">
        {!result ? <EmptyState title="No results yet" description="Add and configure a scaffold scenario on the Setup step to see the Bill of Quantities." /> : (
          <>
            <div className="flex items-center justify-between bg-navy-50 border border-navy-100 rounded-xl px-3.5 py-2.5 mb-3">
              <span className="text-xs font-semibold text-navy-700">Section Total (all included scenarios)</span>
              <span className="font-mono font-bold text-navy-800">{fmt(sectionTotal)}</span>
            </div>
            <SectionCard title="Bill of Quantities" accent="navy">
              <div className="overflow-x-auto">
                <table className="w-full text-xs">
                  <thead><tr className="text-gray-400 text-left"><th className="pb-1.5 font-medium">Component</th><th className="pb-1.5 font-medium text-right">Qty</th><th className="pb-1.5 font-medium text-right">Weight</th><th className="pb-1.5 font-medium text-right">Cost</th></tr></thead>
                  <tbody>
                    {Object.entries(CATEGORY_LABELS).map(([cat, label]) => {
                      const rows = result.boq.lines.filter(l => l.category === cat);
                      if (!rows.length) return null;
                      return (
                        <React.Fragment key={cat}>
                          <tr><td colSpan={4} className="pt-2 pb-1 text-gray-500 font-semibold">{label}</td></tr>
                          {rows.map(l => (
                            <tr key={l.key} className="border-t border-gray-50">
                              <td className="py-1 text-gray-700">{l.label}</td>
                              <td className="py-1 text-right font-mono">{l.quantity.toLocaleString()} {l.unit}</td>
                              <td className="py-1 text-right font-mono text-gray-500">{l.totalWeightKg.toLocaleString()} kg</td>
                              <td className="py-1 text-right font-mono">{fmt(l.totalCost)}</td>
                            </tr>
                          ))}
                        </React.Fragment>
                      );
                    })}
                  </tbody>
                </table>
              </div>
            </SectionCard>
          </>
        )}
      </div>
    );
  }

  if (visibleSection === 'final') {
    return (
      <div className="h-full overflow-y-auto p-3.5 space-y-3.5">
        {!result ? <EmptyState title="No results yet" description="Add and configure a scaffold scenario on the Setup step first." /> : (
          <>
            {result && canEdit && (
              <div className="flex gap-1.5 justify-end">
                <Button onClick={() => exportScaffoldPDF(result, project.setup.name, currencyConfig.symbol)} className="!text-xs !py-1">PDF</Button>
                <Button onClick={() => exportScaffoldCSV(result)} className="!text-xs !py-1">CSV</Button>
                <Button onClick={() => exportScaffoldJSON(result, project.setup.name)} className="!text-xs !py-1">JSON</Button>
              </div>
            )}
            <div className="grid grid-cols-1 lg:grid-cols-2 gap-3">
              <DonutChartCard data={donutData} title="Weight by Category" formatter={(v: number) => `${v.toFixed(0)} kg`} />
              <WaterfallChartCard data={waterfallData} title="Cost Build-Up" />
            </div>
            {comparison.length > 1 && (
              <SectionCard title="Scenario Comparison" accent="green">
                <HorizontalBarCard data={comparison.map(c => ({ name: c.name, value: c.grandTotal }))} title="Grand Total by Scenario" formatter={(v: number) => fmt(v)} />
                <div className="overflow-x-auto mt-2">
                  <table className="w-full text-xs">
                    <thead><tr className="text-gray-400 text-left"><th className="pb-1">Scenario</th><th className="pb-1 text-right">Weight</th><th className="pb-1 text-right">Man-Hrs</th><th className="pb-1 text-right">Total</th><th className="pb-1 text-right">{currencyConfig.symbol}/m²</th></tr></thead>
                    <tbody>
                      {comparison.map(c => (
                        <tr key={c.id} className="border-t border-gray-50">
                          <td className="py-1">{c.name}</td>
                          <td className="py-1 text-right font-mono">{(c.totalWeightKg / 1000).toFixed(2)}t</td>
                          <td className="py-1 text-right font-mono">{c.totalManHours.toFixed(0)}</td>
                          <td className="py-1 text-right font-mono">{fmt(c.grandTotal)}</td>
                          <td className="py-1 text-right font-mono">{fmt(c.costPerM2Facade)}</td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              </SectionCard>
            )}
            <SectionCard title="Compliance & Safety Notes" accent="amber">
              <div className="space-y-1.5">
                {result.compliance.map((n, i) => (
                  <div key={i} className={`text-xs border rounded-lg px-2.5 py-1.5 ${LEVEL_STYLE[n.level]}`}>
                    <span className="font-semibold">{n.code}</span> — {n.message}
                  </div>
                ))}
              </div>
            </SectionCard>
            {result.optimizations.length > 0 && (
              <SectionCard title="Optimization Suggestions" accent="green">
                <div className="space-y-1.5">
                  {result.optimizations.map((o, i) => (
                    <div key={i} className="text-xs bg-green-50 border border-green-100 text-green-800 rounded-lg px-2.5 py-1.5 flex justify-between gap-2">
                      <span>{o.message}</span>
                      {o.estimatedSavingPercent && <Badge color="green">~{o.estimatedSavingPercent}%</Badge>}
                    </div>
                  ))}
                </div>
              </SectionCard>
            )}
            <SectionCard title="Formula Transparency" subtitle="Exactly how every quantity and cost figure above was derived" accent="navy" collapsible defaultOpen={false}>
              <div className="space-y-3">
                {[
                  { title: 'Geometry & BOQ', log: result.boq.formulaLog },
                  { title: 'Labour', log: result.labour.formulaLog },
                  { title: 'Cost', log: result.cost.formulaLog },
                ].map(section => (
                  <div key={section.title}>
                    <p className="text-xs font-semibold text-gray-500 mb-1">{section.title}</p>
                    <ul className="text-xs text-gray-500 font-mono space-y-0.5 list-disc list-inside">
                      {section.log.map((l, i) => <li key={i}>{l}</li>)}
                    </ul>
                  </div>
                ))}
              </div>
            </SectionCard>
          </>
        )}
      </div>
    );
  }

  return (
    <>
    <SplitLayout
      left={<>
        <PanelLabel label="Scaffolding — Scenario Builder" right={<TabActionBar tab="scaffolding" itemLabel="scaffold scenarios" />} />
        <div className="p-3.5 space-y-3">

          {/* Scenario switcher */}
          <div className="flex flex-wrap gap-1.5 items-center">
            {scenarios.map(s => (
              <button key={s.id} onClick={() => setActiveId(s.id)}
                className={`px-2.5 py-1 text-xs font-medium rounded-lg border transition-colors ${s.id === active?.id ? 'bg-navy-700 text-white border-navy-700' : 'bg-white text-gray-600 border-gray-200 hover:border-gray-300'}`}>
                {s.name} {!s.included && <span className="opacity-60">(excl.)</span>}
              </button>
            ))}
            {canEdit && (
              <Button onClick={() => setAddOpen(true)} className="!px-2.5 !py-1 !text-xs">+ New Scenario</Button>
            )}
          </div>

          {!active && (
            <EmptyState title="No scaffold scenarios yet" description="Add a scenario to start building a Ringlock, Cuplock, Kwikstage, Tube & Coupler, or Frame estimate."
              action={canEdit ? <Button onClick={() => setAddOpen(true)}>+ New Scenario</Button> : undefined} />
          )}

          {active && (
            <>
              <SectionCard title="Scenario" accent="navy">
                <FieldRow cols={2}>
                  <Field label="Name"><TextInput value={active.name} onChange={v => patch({ name: v })} disabled={!canEdit} /></Field>
                  <Field label="Included in Grand Total" horizontal>
                    <Toggle checked={active.included} onChange={v => patch({ included: v })} disabled={!canEdit} />
                  </Field>
                </FieldRow>
                <Field label="Description"><TextInput value={active.description} onChange={v => patch({ description: v })} disabled={!canEdit} /></Field>
                <FieldRow cols={2}>
                  <Field label="Scaffold System">
                    <SelectInput value={active.systemType} options={SCAFFOLD_SYSTEM_OPTIONS} disabled={!canEdit}
                      onChange={v => {
                        const sys = SCAFFOLD_SYSTEM_DEFAULTS[v as ScaffoldSystemType];
                        patch({ systemType: v as ScaffoldSystemType, bayWidth: sys.defaultBayWidth, liftHeight: sys.defaultLiftHeight, catalogOverrides: {} });
                      }} />
                  </Field>
                  <Field label="Configuration">
                    <SelectInput value={active.configuration} options={CONFIG_OPTS} disabled={!canEdit}
                      onChange={v => patch({ configuration: v as ScaffoldConfigType })} />
                  </Field>
                </FieldRow>
                <p className="text-xs text-gray-400">{SCAFFOLD_SYSTEM_DEFAULTS[active.systemType].description} · Ref: {SCAFFOLD_SYSTEM_DEFAULTS[active.systemType].standardEn}</p>
                {canEdit && (
                  <div className="flex gap-2 pt-1">
                    <Button onClick={() => duplicateScaffoldScenario(active.id)} className="!text-xs !py-1">Duplicate</Button>
                    <Button onClick={() => { if (confirm('Delete this scenario?')) { deleteScaffoldScenario(active.id); setActiveId(scenarios.find(s => s.id !== active.id)?.id ?? null); } }} className="!text-xs !py-1 !text-red-600">Delete</Button>
                  </div>
                )}
              </SectionCard>

              <SectionCard title="Geometry" accent="teal">
                <FieldRow cols={3}>
                  <Field label="Length (m)"><NumInput value={active.dimensions.length} onChange={v => patch({ dimensions: { ...active.dimensions, length: v } })} decimals={1} disabled={!canEdit} /></Field>
                  <Field label="Height (m)"><NumInput value={active.dimensions.height} onChange={v => patch({ dimensions: { ...active.dimensions, height: v } })} decimals={1} disabled={!canEdit} /></Field>
                  <Field label="Width (m)"><NumInput value={active.dimensions.width} onChange={v => patch({ dimensions: { ...active.dimensions, width: v } })} decimals={1} disabled={!canEdit} /></Field>
                </FieldRow>
                <FieldRow cols={2}>
                  <Field label="Bay Width (m)" hint={`System default ${SCAFFOLD_SYSTEM_DEFAULTS[active.systemType].defaultBayWidth}m`}>
                    <NumInput value={active.bayWidth} onChange={v => patch({ bayWidth: v })} decimals={2} disabled={!canEdit} /></Field>
                  <Field label="Lift Height (m)" hint={`System default ${SCAFFOLD_SYSTEM_DEFAULTS[active.systemType].defaultLiftHeight}m`}>
                    <NumInput value={active.liftHeight} onChange={v => patch({ liftHeight: v })} decimals={2} disabled={!canEdit} /></Field>
                </FieldRow>
                <Field label="Boarding Mode">
                  <SelectInput value={active.boardingMode} options={[{ value: 'top_lift_only', label: 'Top Working Lift Only' }, { value: 'every_lift', label: 'Every Lift' }]}
                    onChange={v => patch({ boardingMode: v as any })} disabled={!canEdit} />
                </Field>
              </SectionCard>

              <SectionCard title="Site Conditions" accent="amber">
                <FieldRow cols={2}>
                  <Field label="Wind Zone">
                    <SelectInput value={active.siteConditions.windZone} options={WIND_OPTS} disabled={!canEdit}
                      onChange={v => patch({ siteConditions: { ...active.siteConditions, windZone: v as ScaffoldWindZone } })} />
                  </Field>
                  <Field label="Ground Type">
                    <SelectInput value={active.siteConditions.groundType} options={GROUND_OPTS} disabled={!canEdit}
                      onChange={v => patch({ siteConditions: { ...active.siteConditions, groundType: v as ScaffoldGroundType } })} />
                  </Field>
                </FieldRow>
                <FieldRow cols={2}>
                  <Field label="Tie Spacing Override (m)" hint="Leave blank to use system/wind-zone default">
                    <NumInput value={active.siteConditions.tieOverrideSpacingM ?? 0} onChange={v => patch({ siteConditions: { ...active.siteConditions, tieOverrideSpacingM: v || undefined } })} decimals={1} disabled={!canEdit} />
                  </Field>
                  <Field label="Tie Count Override" hint="Leave blank to use computed count">
                    <NumInput value={active.siteConditions.numTiePointsOverride ?? 0} onChange={v => patch({ siteConditions: { ...active.siteConditions, numTiePointsOverride: v || undefined } })} disabled={!canEdit} />
                  </Field>
                </FieldRow>
              </SectionCard>

              <SectionCard title="Procurement & Labour" accent="purple">
                <Field label="Procurement Mode">
                  <SelectInput value={active.procurementMode} options={[{ value: 'hire', label: 'Hire (Weekly Rate)' }, { value: 'purchase', label: 'Purchase (with Salvage)' }]}
                    onChange={v => patch({ procurementMode: v as any })} disabled={!canEdit} />
                </Field>
                {active.procurementMode === 'hire'
                  ? <Field label="Hire Duration (weeks)"><NumInput value={active.hireDurationWeeks} onChange={v => patch({ hireDurationWeeks: v })} disabled={!canEdit} /></Field>
                  : <Field label="Salvage Value (%)"><NumInput value={active.salvagePercent} onChange={v => patch({ salvagePercent: v })} disabled={!canEdit} /></Field>}
                <FieldRow cols={2}>
                  <Field label="Loss/Damage Allowance (%)" hint={`System default ${SCAFFOLD_SYSTEM_DEFAULTS[active.systemType].waterAndDamageAllowancePercent}% (0 = use default)`}>
                    <NumInput value={active.wastagePercent} onChange={v => patch({ wastagePercent: v })} decimals={1} disabled={!canEdit} /></Field>
                  <Field label="Crew Size"><NumInput value={active.crewSize} onChange={v => patch({ crewSize: v })} disabled={!canEdit} /></Field>
                </FieldRow>
                <FieldRow cols={2}>
                  <Field label="Labour Rate (/man-hr)"><CurrencyInput value={active.labourRatePerManHour} onChange={v => patch({ labourRatePerManHour: v })} disabled={!canEdit} /></Field>
                  <Field label="Supervision Uplift (%)"><NumInput value={active.supervisionPercent} onChange={v => patch({ supervisionPercent: v })} decimals={1} disabled={!canEdit} /></Field>
                </FieldRow>
                <Field label="Notes"><TextInput value={active.notes} onChange={v => patch({ notes: v })} disabled={!canEdit} /></Field>
              </SectionCard>

              <SectionCard title="Material Catalog" subtitle="Editable per-scenario — overrides the default price book" accent="blue" collapsible defaultOpen={false}>
                <div className="grid grid-cols-3 gap-1.5 text-[11px] font-medium text-gray-400 px-0.5 mb-0.5">
                  <span className="col-span-3 sm:col-span-1">Material</span>
                  <span>Unit Cost</span>
                  <span>Unit Weight</span>
                </div>
                <div className="space-y-1.5 max-h-72 overflow-y-auto pr-1">
                  {catalog.map(c => {
                    const ov = active.catalogOverrides[c.key];
                    const u = UNIT_SHORT[c.unit];
                    return (
                      <div key={c.key} className="grid grid-cols-3 gap-1.5 items-center text-xs">
                        <span className="text-gray-600 truncate col-span-3 sm:col-span-1" title={`${c.label} — priced per ${u}`}>{c.label}</span>
                        <CurrencyInput value={ov?.unitCost ?? c.unitCost} onChange={v => setCatalogOverride(c.key, 'unitCost', v)} suffix={`/${u}`} disabled={!canEdit} />
                        <NumInput value={ov?.unitWeightKg ?? c.unitWeightKg} onChange={v => setCatalogOverride(c.key, 'unitWeightKg', v)} suffix={`kg/${u}`} decimals={2} disabled={!canEdit} />
                      </div>
                    );
                  })}
                </div>
              </SectionCard>
            </>
          )}
        </div>
      </>}
      right={<>
        <PanelLabel label="Scaffolding — Results" right={result && canEdit ? (
          <div className="flex gap-1.5">
            <Button onClick={() => exportScaffoldPDF(result, project.setup.name, currencyConfig.symbol)} className="!text-xs !py-1">PDF</Button>
            <Button onClick={() => exportScaffoldCSV(result)} className="!text-xs !py-1">CSV</Button>
            <Button onClick={() => exportScaffoldJSON(result, project.setup.name)} className="!text-xs !py-1">JSON</Button>
          </div>
        ) : undefined} />
        <div className="p-3.5 space-y-3.5">
          {!result && <EmptyState title="No results yet" description="Add and select a scaffold scenario on the left to see the Bill of Quantities and costing." />}

          {result && active && (
            <>
              <div className="grid grid-cols-2 sm:grid-cols-4 gap-2">
                <KpiCard label="Total Weight" value={`${(result.boq.totalWeightKg / 1000).toFixed(2)} t`} sub={`${result.boq.totalVolumeM3.toFixed(1)} m³ est.`} color="navy" />
                <KpiCard label="Linear Meters" value={`${result.boq.geometry.totalLinearMetersTubeEquivalent.toFixed(0)} m`} sub={`${result.boq.geometry.lifts} lifts · ${result.boq.geometry.baysAlongLength} bays`} color="teal" />
                <KpiCard label="Man-Hours" value={`${result.labour.totalManHours.toFixed(0)}`} sub={`${result.labour.crewDays.toFixed(1)} crew-days`} color="amber" />
                <KpiCard label="Grand Total" value={fmt(result.cost.grandTotal)} sub={`${fmt(result.cost.costPerM2Facade)}/m² facade`} color="purple" />
              </div>

              {scenarios.length > 1 && (
                <div className="bg-navy-50 border border-navy-100 rounded-xl px-3 py-2 flex items-center justify-between text-xs">
                  <span className="text-navy-700 font-medium">Scaffolding section total (included scenarios)</span>
                  <span className="font-mono font-bold text-navy-800">{fmt(sectionTotal)}</span>
                </div>
              )}

              <SectionCard title="Bill of Quantities" accent="navy">
                <div className="overflow-x-auto">
                  <table className="w-full text-xs">
                    <thead><tr className="text-gray-400 text-left"><th className="pb-1.5 font-medium">Component</th><th className="pb-1.5 font-medium text-right">Qty</th><th className="pb-1.5 font-medium text-right">Weight</th><th className="pb-1.5 font-medium text-right">Cost</th></tr></thead>
                    <tbody>
                      {Object.entries(CATEGORY_LABELS).map(([cat, label]) => {
                        const rows = result.boq.lines.filter(l => l.category === cat);
                        if (!rows.length) return null;
                        return (
                          <React.Fragment key={cat}>
                            <tr><td colSpan={4} className="pt-2 pb-1 text-gray-500 font-semibold">{label}</td></tr>
                            {rows.map(l => (
                              <tr key={l.key} className="border-t border-gray-50">
                                <td className="py-1 text-gray-700">{l.label}</td>
                                <td className="py-1 text-right font-mono">{l.quantity.toLocaleString()} {l.unit}</td>
                                <td className="py-1 text-right font-mono text-gray-500">{l.totalWeightKg.toLocaleString()} kg</td>
                                <td className="py-1 text-right font-mono">{fmt(l.totalCost)}</td>
                              </tr>
                            ))}
                          </React.Fragment>
                        );
                      })}
                    </tbody>
                  </table>
                </div>
              </SectionCard>

              <div className="grid grid-cols-1 lg:grid-cols-2 gap-3">
                <DonutChartCard data={donutData} title="Weight by Category" formatter={(v: number) => `${v.toFixed(0)} kg`} />
                <WaterfallChartCard data={waterfallData} title="Cost Build-Up" />
              </div>

              {comparison.length > 1 && (
                <SectionCard title="Scenario Comparison" accent="green">
                  <HorizontalBarCard data={comparison.map(c => ({ name: c.name, value: c.grandTotal }))} title="Grand Total by Scenario" formatter={(v: number) => fmt(v)} />
                  <div className="overflow-x-auto mt-2">
                    <table className="w-full text-xs">
                      <thead><tr className="text-gray-400 text-left"><th className="pb-1">Scenario</th><th className="pb-1 text-right">Weight</th><th className="pb-1 text-right">Man-Hrs</th><th className="pb-1 text-right">Total</th><th className="pb-1 text-right">{currencyConfig.symbol}/m²</th></tr></thead>
                      <tbody>
                        {comparison.map(c => (
                          <tr key={c.id} className="border-t border-gray-50">
                            <td className="py-1">{c.name}</td>
                            <td className="py-1 text-right font-mono">{(c.totalWeightKg / 1000).toFixed(2)}t</td>
                            <td className="py-1 text-right font-mono">{c.totalManHours.toFixed(0)}</td>
                            <td className="py-1 text-right font-mono">{fmt(c.grandTotal)}</td>
                            <td className="py-1 text-right font-mono">{fmt(c.costPerM2Facade)}</td>
                          </tr>
                        ))}
                      </tbody>
                    </table>
                  </div>
                </SectionCard>
              )}

              <SectionCard title="Compliance & Safety Notes" accent="amber">
                <div className="space-y-1.5">
                  {result.compliance.map((n, i) => (
                    <div key={i} className={`text-xs border rounded-lg px-2.5 py-1.5 ${LEVEL_STYLE[n.level]}`}>
                      <span className="font-semibold">{n.code}</span> — {n.message}
                    </div>
                  ))}
                </div>
              </SectionCard>

              {result.optimizations.length > 0 && (
                <SectionCard title="Optimization Suggestions" accent="green">
                  <div className="space-y-1.5">
                    {result.optimizations.map((o, i) => (
                      <div key={i} className="text-xs bg-green-50 border border-green-100 text-green-800 rounded-lg px-2.5 py-1.5 flex justify-between gap-2">
                        <span>{o.message}</span>
                        {o.estimatedSavingPercent && <Badge color="green">~{o.estimatedSavingPercent}%</Badge>}
                      </div>
                    ))}
                  </div>
                </SectionCard>
              )}

              <SectionCard title="Formula Transparency" subtitle="Exactly how every quantity and cost figure above was derived" accent="navy" collapsible defaultOpen={false}>
                <div className="space-y-3">
                  {[
                    { title: 'Geometry & BOQ', log: result.boq.formulaLog },
                    { title: 'Labour', log: result.labour.formulaLog },
                    { title: 'Cost', log: result.cost.formulaLog },
                  ].map(section => (
                    <div key={section.title}>
                      <p className="text-xs font-semibold text-gray-500 mb-1">{section.title}</p>
                      <ul className="text-xs text-gray-500 font-mono space-y-0.5 list-disc list-inside">
                        {section.log.map((l, i) => <li key={i}>{l}</li>)}
                      </ul>
                    </div>
                  ))}
                </div>
              </SectionCard>
            </>
          )}
        </div>
      </>}
    />
    <AddScenarioModal open={addOpen} onClose={() => setAddOpen(false)} system={newSystem} onSystem={setNewSystem} onAdd={handleAdd} />
    </>
    );
};

const AddScenarioModal: React.FC<{ open: boolean; onClose: () => void; system: ScaffoldSystemType; onSystem: (s: ScaffoldSystemType) => void; onAdd: () => void }> =
  ({ open, onClose, system, onSystem, onAdd }) => (
    <Modal open={open} onClose={onClose} title="New Scaffold Scenario" footer={<><Button onClick={onClose}>Cancel</Button><Button onClick={onAdd}>Create</Button></>}>
      <Field label="Scaffold System">
        <SelectInput value={system} options={SCAFFOLD_SYSTEM_OPTIONS} onChange={v => onSystem(v as ScaffoldSystemType)} />
      </Field>
      <p className="text-xs text-gray-400 mt-2">{SCAFFOLD_SYSTEM_DEFAULTS[system].description}</p>
    </Modal>
  );
