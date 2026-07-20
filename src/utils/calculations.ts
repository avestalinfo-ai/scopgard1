/**
 * Scopgard Calculation Engine
 * All values stored internally in metric (m², m) and NGN.
 * Display conversion handled at UI layer only.
 *
 * Painting Layer formulas (from product spec):
 *   PSR = TSR × (1 - LossFactor/100)          [m²/L]
 *   Paint volume = (DFT/PSR) × Area × (1 + Wastage/100)
 *   Thinner volume = Paint volume × (ThinnerRatio/100)
 *   Abrasive mass = Area / (Rate m²/kg)
 *
 * Lump sum formula (from product spec §4):
 *   Direct Cost = Materials + Labour + Consumables + Equipment + Abrasives + Thinner
 *   After Wastage already applied per-layer above
 *   Quote = (Direct Cost + Contingency) × (1 + Overhead%) × (1 + Profit%) × (1 + Tax%)
 */
import type {
  ProjectData, WhatIfConfig, PaintingSystem, PaintingLayer, ScopeItem, ResourceTeam
} from '../types';
import { ALL_SCOPES } from '../types';

// ─── UNIT CONVERSION ─────────────────────────────────────────────────────────
export const toDisplayArea   = (m2: number,  f: number) => m2 * f;
export const toDisplayLength = (m: number,   f: number) => m * f;
export const fromDisplayArea = (v: number,   f: number) => v / f;
export const fromDisplayLength=(v: number,   f: number) => v / f;

// ─── PSR (Practical Spread Rate) ─────────────────────────────────────────────
export function calcPSR(tsr: number, lossFactor: number): number {
  return tsr * (1 - lossFactor / 100);
}

// ─── SINGLE LAYER COST per m² ────────────────────────────────────────────────
export interface LayerCostPerM2 {
  layerId: string;
  paintLitresPerM2: number;
  thinnerLitresPerM2: number;
  paintCostPerM2: number;
  thinnerCostPerM2: number;
  abrasiveKgPerM2: number;
  abrasiveCostPerM2: number;
  totalCostPerM2: number;
  psr: number;
}

export function calcLayerCostPerM2(
  layer: PaintingLayer,
  wastagePercent: number
): LayerCostPerM2 {
  const psr = calcPSR(layer.tsr, layer.lossFactor);
  const safePSR = Math.max(psr, 0.01);

  // Paint: litres/m² = DFT(μm) / (PSR × 1000) — but PSR already accounts for loss
  // Simpler: litres needed per m² = 1/PSR × (1 + wastage)
  const paintLitresPerM2Raw = 1 / safePSR;
  const paintLitresPerM2    = paintLitresPerM2Raw * (1 + wastagePercent / 100);

  const thinnerLitresPerM2 = paintLitresPerM2 * (layer.thinnerRatioPct / 100);

  const paintCostPerM2   = paintLitresPerM2   * layer.costPerLitre;
  const thinnerCostPerM2 = thinnerLitresPerM2 * layer.costPerLitreTinner;

  // Abrasive (primer layer only)
  let abrasiveKgPerM2   = 0;
  let abrasiveCostPerM2 = 0;
  if (layer.abrasive.enabled && layer.abrasive.rateM2PerKg > 0) {
    abrasiveKgPerM2   = 1 / layer.abrasive.rateM2PerKg;
    abrasiveCostPerM2 = abrasiveKgPerM2 * layer.abrasive.costPerKg;
  }

  const totalCostPerM2 = paintCostPerM2 + thinnerCostPerM2 + abrasiveCostPerM2;

  return {
    layerId: layer.id,
    paintLitresPerM2, thinnerLitresPerM2,
    paintCostPerM2, thinnerCostPerM2,
    abrasiveKgPerM2, abrasiveCostPerM2,
    totalCostPerM2, psr,
  };
}

// ─── FULL PAINTING SYSTEM COST ───────────────────────────────────────────────
export interface SystemCostPerM2 {
  systemId: string;
  layers: LayerCostPerM2[];
  totalMaterialCostPerM2: number;  // paint + thinner + abrasive
  totalAbrasiveCostPerM2: number;
  totalPaintCostPerM2: number;
  totalThinnerCostPerM2: number;
}

export function calcSystemCostPerM2(
  system: PaintingSystem,
  wastagePercent: number
): SystemCostPerM2 {
  const layers = system.layers.map(l => calcLayerCostPerM2(l, wastagePercent));
  return {
    systemId: system.id,
    layers,
    totalMaterialCostPerM2:  layers.reduce((s, l) => s + l.totalCostPerM2, 0),
    totalAbrasiveCostPerM2:  layers.reduce((s, l) => s + l.abrasiveCostPerM2, 0),
    totalPaintCostPerM2:     layers.reduce((s, l) => s + l.paintCostPerM2, 0),
    totalThinnerCostPerM2:   layers.reduce((s, l) => s + l.thinnerCostPerM2, 0),
  };
}

// ─── PAINTING ITEM COST ──────────────────────────────────────────────────────
export interface PaintingItemCost {
  itemId: string;
  systemCost: SystemCostPerM2 | null;
  materialCost: number;    // NGN total material (paint+thinner+abrasive)
  labourCost: number;      // NGN total labour
  abrasiveCost: number;    // NGN total abrasive only
  total: number;           // material + labour
  totalPaintLitres: number;
  totalAbrasiveKg: number;
}

export function calcPaintingCosts(
  data: ProjectData,
  whatIf: WhatIfConfig
): PaintingItemCost[] {
  return data.paintingItems.map(item => {
    const sys = data.paintingSystems.find(s => s.id === item.paintingSystemId);
    if (!sys) {
      return { itemId: item.id, systemCost: null, materialCost:0, labourCost:0, abrasiveCost:0, total:0, totalPaintLitres:0, totalAbrasiveKg:0 };
    }
    const w = item.wastagePercent > 0 ? item.wastagePercent : data.wastagePercent;
    const sc = calcSystemCostPerM2(sys, w);
    const area = item.surfaceArea;

    const materialCost = sc.totalMaterialCostPerM2 * area * whatIf.materialMultiplier;
    // Labour is no longer entered per painting item — it is derived from the
    // "Resources & Manpower" panel for the discipline (crew rate ÷ estimated
    // daily production rate, per the Per m² formula), so item-level labour is 0
    // to avoid double-counting against the Resources & Manpower labour total.
    const labourCost   = 0;
    const abrasiveCost = sc.totalAbrasiveCostPerM2  * area * whatIf.materialMultiplier;

    const totalPaintLitres  = sc.layers.reduce((s, l) => s + l.paintLitresPerM2   * area, 0);
    const totalAbrasiveKg   = sc.layers.reduce((s, l) => s + l.abrasiveKgPerM2    * area, 0);

    return {
      itemId: item.id, systemCost: sc,
      materialCost, labourCost, abrasiveCost,
      total: materialCost + labourCost,
      totalPaintLitres, totalAbrasiveKg,
    };
  });
}

// ─── PIPE SA ─────────────────────────────────────────────────────────────────
export function calcPipeSA(od_mm: number, length_m: number, qty: number): number {
  return Math.PI * (od_mm / 1000) * length_m * qty;
}

// ─── INSULATION COST (new cladding/banding/bolt logic) ───────────────────────
export interface InsulationItemCost {
  itemId: string;
  // The actual insulation material (rock wool, fibreglass, etc.) — see note
  // in calcInsulationCosts. Previously not costed at all.
  insulationMaterialCost: number;
  convectionLayerCost: number;
  claddingCost: number;
  bandingCost: number;
  fastenercost: number;
  sealantCost: number;
  // Every material-type cost EXCEPT the raw insulation material itself:
  // cladding + banding + fasteners + sealant + optional convection layer.
  // Kept as its own figure so "Insulation Material" and "Accessories" can
  // be shown as genuinely distinct numbers instead of one figure silently
  // meaning two different things (see materialCost below).
  accessoriesCost: number;
  labourCost: number;
  // TRUE total material cost = insulationMaterialCost + accessoriesCost.
  // Previously this only summed cladding+banding+fasteners and excluded
  // the actual insulation material — every KPI, chart, and invoice line
  // that reads `materialCost` now automatically reflects the real total.
  materialCost: number;
  total: number;
}

export function calcInsulationCosts(
  data: ProjectData,
  whatIf: WhatIfConfig
): InsulationItemCost[] {
  return data.insulationItems.map(item => {
    const area = item.surfaceArea;

    // The insulation material itself. `|| 0` guards projects saved before
    // this field existed, where it will be `undefined` at runtime despite
    // the type saying `number` — without the guard this silently becomes
    // NaN and corrupts every total downstream.
    const insulationMaterialCost = (item.materialCostPerM2 || 0) * area;

    // Optional convection/vapor-barrier layer (foil, mastic, etc.).
    const convectionLayerCost = item.convectionLayerEnabled
      ? (item.convectionLayerCostPerM2 || 0) * area
      : 0;

    // Cladding sheets
    const sheetsNeeded = item.claddingSheetCoverage > 0
      ? Math.ceil(area / item.claddingSheetCoverage) : 0;
    const claddingCost = sheetsNeeded * item.claddingSheetCost;
    // Banding: perimeter estimate = sqrt(area) × 4 (approx circumference)
    // Real banding metres = sqrt(area) * 4 / (bandingSpacingMm/1000)
    const approxBandRuns = item.bandingSpacingMm > 0
      ? (area / (item.bandingSpacingMm / 1000)) : 0;
    const avgCirc = Math.sqrt(area) * 1.5; // rough circumference per band run
    const bandingCost = approxBandRuns * avgCirc * item.bandingCostPerMetre;
    // Bolts/washers
    const fastenercost = item.boltWasherQty * item.boltWasherUnitCost * area;
    // Joint/seam sealant allowance.
    const sealantCost = (item.sealantCostPerM2 || 0) * area;

    // Labour
    const labourCost = item.labourCostPerM2 * area * whatIf.labourMultiplier;

    const accessoriesRaw = claddingCost + bandingCost + fastenercost + sealantCost + convectionLayerCost;
    const materialCost = (insulationMaterialCost + accessoriesRaw) * whatIf.materialMultiplier;

    return {
      itemId: item.id,
      insulationMaterialCost: insulationMaterialCost * whatIf.materialMultiplier,
      convectionLayerCost: convectionLayerCost * whatIf.materialMultiplier,
      claddingCost, bandingCost, fastenercost, sealantCost,
      accessoriesCost: accessoriesRaw * whatIf.materialMultiplier,
      labourCost, materialCost, total: materialCost + labourCost,
    };
  });
}

// ─── TOTAL PROJECT SCOPE AREA (painting + insulation items) ─────────────────
export function calcTotalScopeArea(data: ProjectData, includedScopeIds?: Set<string>): number {
  // Optional filter, same pattern as calcDisciplineResourceCosts: without
  // it, this divisor always summed every item's area regardless of scope
  // toggle, silently diluting any "cost spread per m²" figure once a scope
  // was excluded (the numerator would shrink but this denominator wouldn't).
  const inScope = (i: { scopeId: string }) => !includedScopeIds || includedScopeIds.has(i.scopeId);
  const paint = data.paintingItems.filter(inScope).reduce((s, i) => s + (i.surfaceArea || 0), 0);
  const insul = data.insulationItems.filter(inScope).reduce((s, i) => s + (i.surfaceArea || 0), 0);
  return paint + insul;
}

// ─── RESOURCE COSTS ──────────────────────────────────────────────────────────
export interface ResourceCost {
  teamId: string; labourCost: number; equipmentCost: number; total: number;
}
export function calcResourceCosts(data: ProjectData, whatIf: WhatIfConfig): ResourceCost[] {
  return data.resourceTeams.map(team => {
    const members = data.teamMembers.filter(m => m.teamId === team.id);
    const equip   = data.equipment.filter(e => e.teamId === team.id);
    const cons    = (data.consumables ?? []).filter(c => c.teamId === team.id);
    const labourCost      = members.reduce((s,m) => s + m.count*m.dailyRate*m.durationDays, 0) * whatIf.labourMultiplier;
    const equipmentCost   = equip.reduce((s,e)   => s + e.count*e.dailyRate*e.durationDays,   0) * whatIf.materialMultiplier;
    const consumablesCost = cons.reduce((s,c) => s + c.quantityPerDay*c.unitCost*c.durationDays, 0) * whatIf.materialMultiplier;
    return { teamId: team.id, labourCost, equipmentCost: equipmentCost + consumablesCost, total: labourCost + equipmentCost + consumablesCost };
  });
}

// ─── DISCIPLINE RESOURCE COSTS ───────────────────────────────────────────────
export function calcDisciplineResourceCosts(
  data: ProjectData, whatIf: WhatIfConfig,
  discipline: 'painting' | 'insulation' | 'additional' | 'general',
  includedScopeIds?: Set<string>
) {
  // includedScopeIds is optional so any existing unfiltered callers keep
  // working unchanged; when provided, teams whose linked scope(s) are
  // toggled off in the Scope Card are excluded — this is what makes the
  // Resources KPI on the Painting/Insulation tabs actually respond to the
  // scope toggle instead of always summing every team regardless.
  const teams = data.resourceTeams.filter(t => t.discipline === discipline)
    .filter(t => !includedScopeIds || isTeamIncluded(t, data, includedScopeIds));
  const costs = calcResourceCosts(data, whatIf).filter(c => teams.some(t => t.id === c.teamId));
  const labourCost    = costs.reduce((s,c) => s+c.labourCost, 0);
  const equipmentCost = costs.reduce((s,c) => s+c.equipmentCost, 0);
  return { labourCost, equipmentCost, total: labourCost + equipmentCost };
}

// ─── ADDITIONAL SCOPES ───────────────────────────────────────────────────────
export function calcAdditionalScopesCost(data: ProjectData, whatIf: WhatIfConfig): number {
  return data.additionalScopes
    .filter(s => s.included)
    .reduce((sum, sc) => sum + sc.items.reduce((s2,i) => s2 + i.quantity*i.unitRate, 0), 0)
    * whatIf.materialMultiplier;
}

// ─── SECTION TOTAL WITH MARKUP ───────────────────────────────────────────────
export interface SectionTotal {
  subtotal: number; overhead: number; profit: number;
  contingency: number; afterContingency: number; vat: number; grandTotal: number;
}
export function calcSectionTotal(subtotal: number, data: ProjectData, whatIf: WhatIfConfig): SectionTotal {
  const overhead        = subtotal * (data.overheadPercent / 100) * whatIf.overheadMultiplier;
  const profit          = (subtotal + overhead) * (data.profitPercent / 100);
  const contingency     = (subtotal + overhead + profit) * (data.contingencyPercent / 100);
  const afterContingency = subtotal + overhead + profit + contingency;
  const vat             = data.vatEnabled ? afterContingency * (data.vatPercent / 100) : 0;
  return { subtotal, overhead, profit, contingency, afterContingency, vat, grandTotal: afterContingency + vat };
}

// ─── SCOPE INCLUSION ──────────────────────────────────────────────────────────
// Central logic for "is this item/team currently counted, given which Scopes
// are toggled on in the Scope Card?" Previously this logic only existed
// inline inside calcGrandTotal — meaning toggling a Scope off correctly
// changed the overall Grand Total / Summary tab, but had NO effect on each
// discipline tab's own KPIs, charts, and Detailed Final Cost card, since
// those computed their totals directly from the unfiltered cost arrays.
// Every consumer now shares this one implementation instead of each having
// (or forgetting to have) its own copy.
export function getIncludedScopeIds(data: ProjectData): Set<string> {
  return new Set(data.scopes.filter(s => s.included).map(s => s.id));
}

export function isTeamIncluded(
  team: ResourceTeam, data: ProjectData, includedScopeIds: Set<string>
): boolean {
  const ids = team.scopeIds && team.scopeIds.length ? team.scopeIds : (team.scopeId ? [team.scopeId] : []);
  if (ids.includes(ALL_SCOPES)) {
    // DisciplineId uses 'general' for non-painting/insulation resource teams,
    // but ScopeItem.tab uses 'resources' for the equivalent scope category —
    // same concept, different string in each type. Without this mapping, a
    // 'general' team linked via ALL_SCOPES would never match any scope's
    // 'resources' tab and would always be excluded, regardless of toggle.
    const scopeTab = team.discipline === 'general' ? 'resources' : team.discipline;
    return data.scopes.some(s => s.tab === scopeTab && includedScopeIds.has(s.id));
  }
  return ids.some(id => includedScopeIds.has(id));
}

/** Filters a painting/insulation cost array down to items whose scope is
 *  currently included. `items` must be the same array the costs were
 *  derived from (data.paintingItems / data.insulationItems). */
export function filterCostsByIncludedScope<C extends { itemId: string }>(
  costs: C[], items: { id: string; scopeId: string }[], includedScopeIds: Set<string>
): C[] {
  return costs.filter(c => {
    const item = items.find(i => i.id === c.itemId);
    return item ? includedScopeIds.has(item.scopeId) : false;
  });
}

/** Filters a resource-team cost array down to teams whose linked scope(s)
 *  (or, for ALL_SCOPES-linked teams, at least one scope in their discipline)
 *  are currently included. */
export function filterResourceCostsByIncludedScope(
  costs: ResourceCost[], data: ProjectData, includedScopeIds: Set<string>
): ResourceCost[] {
  return costs.filter(c => {
    const team = data.resourceTeams.find(t => t.id === c.teamId);
    return team ? isTeamIncluded(team, data, includedScopeIds) : false;
  });
}

import { calcScaffoldSectionTotal } from './scaffoldEngine';
import { buildDefaultScaffoldCatalog } from '../data/scaffoldDefaults';

// Cached — the default catalog is static, no need to rebuild it on every call.
const SCAFFOLD_DEFAULT_CATALOG = buildDefaultScaffoldCatalog();

export function calcScaffoldingCost(data: ProjectData, whatIf: WhatIfConfig): number {
  return calcScaffoldSectionTotal(data.scaffoldScenarios ?? [], SCAFFOLD_DEFAULT_CATALOG, {
    overheadPercent: data.overheadPercent, profitPercent: data.profitPercent,
    contingencyPercent: data.contingencyPercent, vatPercent: data.vatPercent, vatEnabled: data.vatEnabled,
    labourMultiplier: whatIf.labourMultiplier, materialMultiplier: whatIf.materialMultiplier,
  });
}

// ─── GRAND TOTAL ─────────────────────────────────────────────────────────────
export interface GrandTotal {
  paintingMaterial: number; paintingLabour: number; paintingAbrasive: number;
  insulationMaterial: number; insulationLabour: number;
  resourcesLabour: number; resourcesEquipment: number;
  additionalScopes: number;
  scaffolding: number;
  subtotal: number; overhead: number; profit: number;
  contingency: number; vat: number; grandTotal: number;
}
export function calcGrandTotal(data: ProjectData, whatIf: WhatIfConfig): GrandTotal {
  const pc  = calcPaintingCosts(data, whatIf);
  const ic  = calcInsulationCosts(data, whatIf);
  const rc  = calcResourceCosts(data, whatIf);
  const add = calcAdditionalScopesCost(data, whatIf);
  const scaffold = calcScaffoldingCost(data, whatIf);
  const incl = getIncludedScopeIds(data);

  const pcIncl = filterCostsByIncludedScope(pc, data.paintingItems, incl);
  const icIncl = filterCostsByIncludedScope(ic, data.insulationItems, incl);
  const rcIncl = filterResourceCostsByIncludedScope(rc, data, incl);

  const pm = pcIncl.reduce((s,c)=>s+c.materialCost,0);
  const pl = pcIncl.reduce((s,c)=>s+c.labourCost,0);
  const pa = pcIncl.reduce((s,c)=>s+c.abrasiveCost,0);
  const im = icIncl.reduce((s,c)=>s+c.materialCost,0);
  const il = icIncl.reduce((s,c)=>s+c.labourCost,0);
  const rl = rcIncl.reduce((s,c)=>s+c.labourCost,0);
  const re = rcIncl.reduce((s,c)=>s+c.equipmentCost,0);

  // NOTE: `pa` (paintingAbrasive) is exposed below for display/breakdown
  // purposes only — it is already embedded inside `pm` (each layer's
  // totalCostPerM2 in calcSystemCostPerM2 includes its abrasiveCostPerM2),
  // so it must NOT be added again here. Doing so previously double-counted
  // abrasive cost and inflated the Grand Total shown in Scope Summary
  // without it being visible anywhere in the cost-split breakdown.
  const subtotal = pm+pl+im+il+rl+re+add+scaffold;
  const sec = calcSectionTotal(subtotal, data, whatIf);

  return {
    paintingMaterial:pm, paintingLabour:pl, paintingAbrasive:pa,
    insulationMaterial:im, insulationLabour:il,
    resourcesLabour:rl, resourcesEquipment:re, additionalScopes:add, scaffolding:scaffold,
    subtotal, overhead:sec.overhead, profit:sec.profit,
    contingency:sec.contingency, vat:sec.vat,
    grandTotal:sec.grandTotal,
  };
}

// ─── RATE VIEW HELPERS ───────────────────────────────────────────────────────
export function calcDailyRate(
  crewDailyRate: number, areaPerDay: number
): number {
  return areaPerDay > 0 ? crewDailyRate / areaPerDay : 0;
}

// ─── SCOPE-DERIVED ESTIMATED DAILY PRODUCTION RATE ───────────────────────────
// Per spec: a Resources & Manpower team takes its "Estimated Daily Production
// Rate" from the Scope(s) it is linked to (set centrally on the Scope), not
// from a value re-entered on every personnel/equipment/resource line:
//   • linked to ALL scopes in the discipline → sum of every scope's rate
//   • linked to exactly one scope            → that scope's rate
//   • linked to several scopes               → cumulative (sum) of those scopes' rates
export function calcTeamProductionRate(
  team: Pick<ResourceTeam, 'scopeIds' | 'discipline'>,
  scopes: ScopeItem[]
): number {
  const disciplineTab = team.discipline === 'painting' ? 'painting'
    : team.discipline === 'insulation' ? 'insulation'
    : team.discipline === 'additional' ? 'additional' : 'resources';

  const linkedIsAll = (team.scopeIds ?? []).includes(ALL_SCOPES);
  const relevant = linkedIsAll
    ? scopes.filter(s => s.tab === disciplineTab)
    : scopes.filter(s => (team.scopeIds ?? []).includes(s.id));

  return relevant.reduce((sum, s) => sum + (s.estimatedDailyProductionRate || 0), 0);
}

// ─── SCOPE-DERIVED TEAM SURFACE AREA ─────────────────────────────────────────
// The "Surface Area" half of Estimated Project Duration = Surface Area ÷
// Estimated Daily Output. Mirrors calcTeamProductionRate's linking rules:
//   • linked to ALL scopes in the discipline → sum of every such scope's items
//   • linked to one or more specific scopes  → sum of those scopes' items
export function calcTeamScopeArea(
  team: Pick<ResourceTeam, 'scopeIds' | 'discipline'>,
  data: ProjectData
): number {
  const disciplineTab = team.discipline === 'painting' ? 'painting'
    : team.discipline === 'insulation' ? 'insulation'
    : team.discipline === 'additional' ? 'additional' : 'resources';

  const linkedIsAll = (team.scopeIds ?? []).includes(ALL_SCOPES);
  const relevantScopeIds = linkedIsAll
    ? data.scopes.filter(s => s.tab === disciplineTab).map(s => s.id)
    : (team.scopeIds ?? []);

  const paintArea = data.paintingItems
    .filter(i => relevantScopeIds.includes(i.scopeId))
    .reduce((s, i) => s + (i.surfaceArea || 0), 0);
  const insulArea = data.insulationItems
    .filter(i => relevantScopeIds.includes(i.scopeId))
    .reduce((s, i) => s + (i.surfaceArea || 0), 0);
  return paintArea + insulArea;
}

// ─── ESTIMATED PROJECT DURATION (days) ───────────────────────────────────────
// Per spec: Estimated Project Duration = Surface Area ÷ Estimated Daily Output.
// Falls back to 0 (unknown) when either the team has no linked scope area or
// no Estimated Daily Output has been set on the linked scope(s).
export function calcEstimatedProjectDuration(
  team: Pick<ResourceTeam, 'scopeIds' | 'discipline'>,
  data: ProjectData
): number {
  const area = calcTeamScopeArea(team, data);
  const rate = calcTeamProductionRate(team, data.scopes);
  return rate > 0 ? area / rate : 0;
}

// ─── FORMATTERS ──────────────────────────────────────────────────────────────
export const fmtNGN   = (n:number) => '₦'+n.toLocaleString('en-NG',{minimumFractionDigits:2,maximumFractionDigits:2});
export const fmtUSD   = (n:number) => '$'+n.toLocaleString('en-US',{minimumFractionDigits:2,maximumFractionDigits:2});
export const fmtM2    = (n:number, u='m²') => n.toLocaleString('en',{minimumFractionDigits:2,maximumFractionDigits:2})+' '+u;
export const fmtPct   = (n:number) => n.toFixed(2)+'%';
export const fmtLitres= (n:number) => n.toFixed(2)+'L';
export const fmtKg    = (n:number) => n.toFixed(2)+'kg';
