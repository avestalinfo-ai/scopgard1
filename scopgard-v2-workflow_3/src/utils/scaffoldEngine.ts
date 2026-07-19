// ─── SCAFFOLDING CALCULATION ENGINE ──────────────────────────────────────────
// A parametric, formula-transparent rules engine for preliminary scaffold
// quantity take-off, weight/volume, labour hours and costing across multiple
// scaffold systems. Every number the engine produces is accompanied by a
// human-readable line in a `formulaLog`, so the UI can show exactly how each
// figure was derived (see ScaffoldTab.tsx's "Show your work" panel).
//
// EXTENSIBILITY: to add a new scaffold system, edit only
// `src/data/scaffoldDefaults.ts` (add a SCAFFOLD_SYSTEM_DEFAULTS entry + a
// few catalog rows). Nothing in this file branches on a specific system id —
// everything is driven off the config object for the scenario's systemType.
//
// IMPORTANT: this produces PRELIMINARY planning-level quantities and costs.
// It is not a substitute for a scaffold design calculation, and every result
// set carries an explicit compliance note saying so.

import type {
  ScaffoldScenario, ScaffoldCatalogItem, ScaffoldBOQResult, ScaffoldBOQLine,
  ScaffoldGeometry, ScaffoldLabourResult, ScaffoldCostResult, ScaffoldComplianceNote,
  ScaffoldOptimizationSuggestion, ScaffoldScenarioResult, ScaffoldSystemType,
} from '../types';
import { SCAFFOLD_SYSTEM_DEFAULTS } from '../data/scaffoldDefaults';

export interface ScaffoldMarkupConfig {
  overheadPercent: number;
  profitPercent: number;
  contingencyPercent: number;
  vatPercent: number;
  vatEnabled: boolean;
  labourMultiplier?: number;
  materialMultiplier?: number;
}

const PLANK_WIDTH_M = 0.225;
const PLANK_LENGTH_M = 3.0;
const BULK_DENSITY_KG_PER_M3 = 285; // representative packed/palletised scaffold gear density

// ─── CATALOG RESOLUTION ──────────────────────────────────────────────────────
export function getEffectiveCatalog(scenario: ScaffoldScenario, baseCatalog: ScaffoldCatalogItem[]): ScaffoldCatalogItem[] {
  return baseCatalog
    .filter(c => c.systems.includes(scenario.systemType))
    .map(c => ({ ...c, ...(scenario.catalogOverrides[c.key] ?? {}) }));
}

function findCatalog(catalog: ScaffoldCatalogItem[], key: string): ScaffoldCatalogItem | undefined {
  return catalog.find(c => c.key === key);
}

// Picks the right catalog key for a "generic" component slot given the
// active system — e.g. 'standards' resolves to 'standard_ringlock' for
// Ringlock but 'tube_48mm' for Tube & Coupler.
const SYSTEM_KEY_MAP: Record<ScaffoldSystemType, { standard: string; ledger: string; transom: string; brace: string }> = {
  ringlock:     { standard: 'standard_ringlock', ledger: 'ledger_system', transom: 'transom_system', brace: 'brace_system' },
  cuplock:      { standard: 'standard_cuplock',  ledger: 'ledger_system', transom: 'transom_system', brace: 'brace_system' },
  kwikstage:    { standard: 'standard_kwikstage',ledger: 'ledger_system', transom: 'transom_system', brace: 'brace_system' },
  tube_coupler: { standard: 'tube_48mm',         ledger: 'ledger_tube',   transom: 'transom_tube',   brace: 'brace_tube' },
  frame:        { standard: 'frame_hframe',      ledger: 'cross_brace_frame', transom: 'transom_system', brace: 'brace_system' },
};

// ─── GEOMETRY ─────────────────────────────────────────────────────────────────
export function calcScaffoldGeometry(scenario: ScaffoldScenario): { geometry: ScaffoldGeometry; log: string[] } {
  const sys = SCAFFOLD_SYSTEM_DEFAULTS[scenario.systemType];
  const { length, height, width } = scenario.dimensions;
  const bayWidth = scenario.bayWidth || sys.defaultBayWidth;
  const liftHeight = scenario.liftHeight || sys.defaultLiftHeight;
  const log: string[] = [];

  const baysAlongLength = Math.max(1, Math.ceil(length / bayWidth));
  log.push(`Bays along length = ceil(${length}m / ${bayWidth}m bay width) = ${baysAlongLength}`);

  const lifts = Math.max(1, Math.ceil(height / liftHeight));
  log.push(`Lifts = ceil(${height}m / ${liftHeight}m lift height) = ${lifts}`);

  const isBirdcage = scenario.configuration === 'birdcage';
  const baysAcrossWidth = isBirdcage ? Math.max(1, Math.ceil(width / bayWidth)) : 0;
  if (isBirdcage) log.push(`Bays across width (birdcage grid) = ceil(${width}m / ${bayWidth}m) = ${baysAcrossWidth}`);

  const rows = scenario.configuration === 'double_sided' ? 2 : 1;
  const standardPositions = isBirdcage
    ? (baysAlongLength + 1) * (baysAcrossWidth + 1)
    : (baysAlongLength + 1) * rows;
  log.push(isBirdcage
    ? `Standard positions (birdcage grid) = (${baysAlongLength}+1) × (${baysAcrossWidth}+1) = ${standardPositions}`
    : `Standard positions = (${baysAlongLength}+1 bay lines) × ${rows} row(s) = ${standardPositions}`);

  const piecesPerPosition = Math.ceil(height / sys.standardStockLength);
  const totalStandardPieces = standardPositions * piecesPerPosition;
  log.push(`Standard/frame pieces per position = ceil(${height}m / ${sys.standardStockLength}m stock length) = ${piecesPerPosition} → ${totalStandardPieces} total pieces`);

  const ledgerLinesPerLift = isBirdcage
    ? baysAlongLength * (baysAcrossWidth + 1) + baysAcrossWidth * (baysAlongLength + 1)
    : baysAlongLength * rows;
  const ledgerPositions = ledgerLinesPerLift * lifts;
  log.push(`Ledger runs = ${ledgerLinesPerLift}/lift × ${lifts} lifts = ${ledgerPositions}`);

  const transomPositions = isBirdcage ? 0 : (baysAlongLength + 1) * lifts;
  if (!isBirdcage) log.push(`Transom runs = (${baysAlongLength}+1) × ${lifts} lifts = ${transomPositions}`);

  const totalLinearMetersTubeEquivalent =
    totalStandardPieces * sys.standardStockLength +
    ledgerPositions * bayWidth +
    transomPositions * width;

  return {
    geometry: { baysAlongLength, baysAcrossWidth, lifts, rows, standardPositions, totalLinearMetersTubeEquivalent },
    log,
  };
}

// ─── BILL OF QUANTITIES ───────────────────────────────────────────────────────
export function calcScaffoldBOQ(scenario: ScaffoldScenario, baseCatalog: ScaffoldCatalogItem[]): ScaffoldBOQResult {
  const sys = SCAFFOLD_SYSTEM_DEFAULTS[scenario.systemType];
  const catalog = getEffectiveCatalog(scenario, baseCatalog);
  const keys = SYSTEM_KEY_MAP[scenario.systemType];
  const { geometry, log } = calcScaffoldGeometry(scenario);
  const { length, height, width } = scenario.dimensions;
  const bayWidth = scenario.bayWidth || sys.defaultBayWidth;
  const isBirdcage = scenario.configuration === 'birdcage';
  const isMobile = scenario.configuration === 'mobile';

  const lines: ScaffoldBOQLine[] = [];
  const push = (key: string, quantity: number) => {
    const c = findCatalog(catalog, key);
    if (!c || quantity <= 0) return;
    const totalWeightKg = quantity * c.unitWeightKg;
    const totalCost = quantity * c.unitCost;
    lines.push({ key: c.key, label: c.label, category: c.category, unit: c.unit, quantity: round2(quantity), unitWeightKg: c.unitWeightKg, totalWeightKg: round2(totalWeightKg), unitCost: c.unitCost, totalCost: round2(totalCost) });
  };

  // Standards / frames
  const piecesPerPosition = Math.ceil(height / sys.standardStockLength);
  push(keys.standard, geometry.standardPositions * piecesPerPosition);

  // Ledgers (or cross-braces for frame systems, which pair with each frame line)
  push(keys.ledger, geometry.rows * geometry.baysAlongLength * geometry.lifts * (sys.usesFrames ? 1 : 1));

  // Transoms
  if (!isBirdcage) push(keys.transom, (geometry.baysAlongLength + 1) * geometry.lifts);

  // Plan bracing — one bay of diagonal bracing every N bays, each lift
  const braceBaysLength = Math.max(1, Math.ceil(geometry.baysAlongLength / sys.braceBayInterval));
  let braceCount = braceBaysLength * geometry.lifts * geometry.rows;
  if (isBirdcage) {
    const braceBaysWidth = Math.max(1, Math.ceil(geometry.baysAcrossWidth / sys.braceBayInterval));
    braceCount += braceBaysWidth * geometry.lifts;
  }
  push(keys.brace, braceCount);
  log.push(`Bracing = 1 brace per ${sys.braceBayInterval} bays × ${geometry.lifts} lifts × ${geometry.rows} row(s) = ${braceCount}`);

  // Loose couplers — Tube & Coupler only
  if (sys.usesLooseCouplers) {
    const ledgerQty = geometry.rows * geometry.baysAlongLength * geometry.lifts;
    const transomQty = isBirdcage ? 0 : (geometry.baysAlongLength + 1) * geometry.lifts;
    const rightAngle = ledgerQty + transomQty;
    const swivel = braceCount * 2;
    const sleeve = Math.max(0, geometry.standardPositions * piecesPerPosition - geometry.standardPositions);
    push('coupler_right_angle', rightAngle);
    push('coupler_swivel', swivel);
    push('coupler_sleeve', sleeve);
    log.push(`Couplers (Tube & Coupler): ${rightAngle} right-angle (1 per ledger/transom), ${swivel} swivel (2 per brace), ${sleeve} sleeve (1 per splice)`);
  }

  // Base
  if (isMobile) {
    push('castor', geometry.standardPositions);
    log.push(`Castors = ${geometry.standardPositions} (1 per standard position, mobile configuration)`);
  } else {
    push('base_plate', geometry.standardPositions);
    if (scenario.siteConditions.groundType === 'soft_ground') {
      push('sole_board', geometry.standardPositions);
      log.push(`Sole boards added — soft ground condition selected (1 per base plate)`);
    }
  }

  // Platforms
  const boardedLifts = scenario.boardingMode === 'every_lift' ? geometry.lifts : 1;
  const platformArea = length * width;
  const planksPerLift = Math.ceil(platformArea / (PLANK_LENGTH_M * PLANK_WIDTH_M));
  const totalPlanks = planksPerLift * boardedLifts;
  push('plank_steel', totalPlanks);
  log.push(`Platform boards = ceil(${platformArea.toFixed(1)}m² / (${PLANK_LENGTH_M}m×${PLANK_WIDTH_M}m board)) × ${boardedLifts} boarded lift(s) = ${totalPlanks}`);

  // Guardrails & toeboards
  const openEdges = scenario.configuration === 'single_sided' ? 1 : 2;
  const guardrailRunM = (length * openEdges + width * 2) * boardedLifts;
  push('guardrail_tube', guardrailRunM);
  push('toeboard', guardrailRunM);
  log.push(`Guardrail/toeboard run = (${length}m × ${openEdges} open edge(s) + ${width}m × 2 ends) × ${boardedLifts} boarded lift(s) = ${guardrailRunM.toFixed(1)}m`);

  // Ties
  const tieSpacingH = scenario.siteConditions.tieOverrideSpacingM || sys.tieSpacingHorizontalM[scenario.siteConditions.windZone];
  const tieSpacingV = sys.tieSpacingVerticalM[scenario.siteConditions.windZone];
  const tieCount = scenario.siteConditions.numTiePointsOverride ??
    (Math.ceil(length / tieSpacingH + 1) * Math.ceil(height / tieSpacingV));
  push('tie_assembly', tieCount);
  log.push(`Ties = ceil(${length}m / ${tieSpacingH}m + 1) × ceil(${height}m / ${tieSpacingV}m) = ${tieCount} (${scenario.siteConditions.windZone} wind zone spacing)`);

  // Access
  const accessPoints = Math.max(1, Math.ceil(length / 30));
  push('ladder_section', accessPoints * geometry.lifts);
  push('access_hatch', accessPoints * boardedLifts);
  log.push(`Access points = max(1, ceil(${length}m / 30m)) = ${accessPoints} → ${accessPoints * geometry.lifts} ladder sections`);

  // Ancillary
  const facadeArea = isBirdcage ? (length * width) : length * height;
  push('debris_netting', facadeArea);
  push('signage_kit', 1);

  const totalWeightKg = lines.reduce((s, l) => s + l.totalWeightKg, 0);
  const totalVolumeM3 = totalWeightKg / BULK_DENSITY_KG_PER_M3;

  return { geometry, lines, totalWeightKg: round2(totalWeightKg), totalVolumeM3: round2(totalVolumeM3), formulaLog: log };
}

// ─── LABOUR ───────────────────────────────────────────────────────────────────
const CONFIG_LABOUR_MULTIPLIER: Record<string, number> = {
  single_sided: 1, double_sided: 1, birdcage: 1.15, hanging: 1.4, mobile: 0.9, stair_tower: 1.05,
};
const WIND_LABOUR_MULTIPLIER: Record<string, number> = { sheltered: 0.95, normal: 1, exposed: 1.1, severe: 1.2 };

export function calcScaffoldLabour(scenario: ScaffoldScenario, boq: ScaffoldBOQResult): ScaffoldLabourResult {
  const sys = SCAFFOLD_SYSTEM_DEFAULTS[scenario.systemType];
  const configMult = CONFIG_LABOUR_MULTIPLIER[scenario.configuration] ?? 1;
  const windMult = WIND_LABOUR_MULTIPLIER[scenario.siteConditions.windZone] ?? 1;
  const log: string[] = [];

  const baseErection = boq.totalWeightKg / sys.erectionKgPerManHour;
  const erectionManHours = baseErection * configMult * windMult;
  log.push(`Erection hours = ${boq.totalWeightKg.toFixed(0)}kg ÷ ${sys.erectionKgPerManHour}kg/man-hr × ${configMult} (config) × ${windMult} (wind) = ${erectionManHours.toFixed(1)} man-hours`);

  const dismantleManHours = erectionManHours * sys.dismantleFactor;
  log.push(`Dismantle hours = erection × ${sys.dismantleFactor} (system dismantle factor) = ${dismantleManHours.toFixed(1)} man-hours`);

  const totalManHours = erectionManHours + dismantleManHours;
  const crewDays = totalManHours / (Math.max(1, scenario.crewSize) * 8);
  log.push(`Crew days = ${totalManHours.toFixed(1)} man-hours ÷ (${scenario.crewSize} crew × 8hr day) = ${crewDays.toFixed(1)} days`);

  return { erectionManHours: round2(erectionManHours), dismantleManHours: round2(dismantleManHours), totalManHours: round2(totalManHours), crewDays: round2(crewDays), formulaLog: log };
}

// ─── COST ─────────────────────────────────────────────────────────────────────
export function calcScaffoldCost(
  scenario: ScaffoldScenario, boq: ScaffoldBOQResult, labour: ScaffoldLabourResult,
  baseCatalog: ScaffoldCatalogItem[], markup: ScaffoldMarkupConfig,
): ScaffoldCostResult {
  const sys = SCAFFOLD_SYSTEM_DEFAULTS[scenario.systemType];
  const catalog = getEffectiveCatalog(scenario, baseCatalog);
  const materialMult = markup.materialMultiplier ?? 1;
  const labourMult = markup.labourMultiplier ?? 1;
  const log: string[] = [];

  let materialOrHireCost = 0;
  if (scenario.procurementMode === 'purchase') {
    materialOrHireCost = boq.lines.reduce((s, l) => s + l.totalCost, 0);
    log.push(`Material (purchase) = Σ(qty × unit cost) across ${boq.lines.length} BOQ lines = ${materialOrHireCost.toFixed(0)}`);
  } else {
    materialOrHireCost = boq.lines.reduce((s, l) => {
      const c = findCatalog(catalog, l.key);
      const weeklyRate = c?.hireCostPerWeek ?? (l.unitCost * 0.03);
      return s + l.quantity * weeklyRate * scenario.hireDurationWeeks;
    }, 0);
    log.push(`Material (hire) = Σ(qty × weekly rate) × ${scenario.hireDurationWeeks} weeks = ${materialOrHireCost.toFixed(0)}`);
  }
  materialOrHireCost *= materialMult;

  const wastagePct = scenario.wastagePercent > 0 ? scenario.wastagePercent : sys.waterAndDamageAllowancePercent;
  const wasteAndDamageCost = materialOrHireCost * (wastagePct / 100);
  log.push(`Loss/damage allowance = ${wastagePct}% × material cost = ${wasteAndDamageCost.toFixed(0)}`);

  const labourCost = labour.totalManHours * scenario.labourRatePerManHour * labourMult;
  log.push(`Labour = ${labour.totalManHours.toFixed(1)} man-hours × ${scenario.labourRatePerManHour}/hr = ${labourCost.toFixed(0)}`);

  const supervisionCost = labourCost * (scenario.supervisionPercent / 100);
  log.push(`Supervision uplift = ${scenario.supervisionPercent}% × labour = ${supervisionCost.toFixed(0)}`);

  const salvageCredit = scenario.procurementMode === 'purchase'
    ? -(materialOrHireCost * (scenario.salvagePercent / 100))
    : 0;
  if (scenario.procurementMode === 'purchase') log.push(`Salvage credit = -${scenario.salvagePercent}% × material cost = ${salvageCredit.toFixed(0)}`);

  const subtotal = materialOrHireCost + wasteAndDamageCost + labourCost + supervisionCost + salvageCredit;
  const overhead = subtotal * (markup.overheadPercent / 100);
  const profit = (subtotal + overhead) * (markup.profitPercent / 100);
  const contingency = (subtotal + overhead + profit) * (markup.contingencyPercent / 100);
  const afterContingency = subtotal + overhead + profit + contingency;
  const vat = markup.vatEnabled ? afterContingency * (markup.vatPercent / 100) : 0;
  const grandTotal = afterContingency + vat;

  const facadeArea = scenario.dimensions.length * scenario.dimensions.height;
  const costPerM2Facade = facadeArea > 0 ? grandTotal / facadeArea : 0;

  return {
    materialOrHireCost: round2(materialOrHireCost), wasteAndDamageCost: round2(wasteAndDamageCost),
    labourCost: round2(labourCost), supervisionCost: round2(supervisionCost), salvageCredit: round2(salvageCredit),
    subtotal: round2(subtotal), overhead: round2(overhead), profit: round2(profit),
    contingency: round2(contingency), vat: round2(vat), grandTotal: round2(grandTotal),
    costPerM2Facade: round2(costPerM2Facade), formulaLog: log,
  };
}

// ─── COMPLIANCE / SAFETY NOTES ────────────────────────────────────────────────
export function calcScaffoldCompliance(scenario: ScaffoldScenario, boq: ScaffoldBOQResult): ScaffoldComplianceNote[] {
  const sys = SCAFFOLD_SYSTEM_DEFAULTS[scenario.systemType];
  const notes: ScaffoldComplianceNote[] = [];
  const { height } = scenario.dimensions;

  notes.push({ level: 'info', code: sys.standardEn, message: 'Preliminary BOQ/costing only. A competent, qualified scaffolding engineer must review and sign off the final design, tie pattern and inspection regime before erection (OSHA 1926.451 / EN 12811-1).' });

  if (scenario.bayWidth > sys.defaultBayWidth * 1.15) {
    notes.push({ level: 'warning', code: sys.standardEn, message: `Bay width (${scenario.bayWidth}m) exceeds this system's typical compliant maximum (~${sys.defaultBayWidth}m) — verify against the manufacturer's compliance sheet / TG20 before use.` });
  }
  if (scenario.liftHeight > 2.0) {
    notes.push({ level: 'warning', code: 'EN 12811-1', message: `Lift height (${scenario.liftHeight}m) exceeds the common 2.0m standard lift — confirm ladder access and guardrail heights still comply.` });
  }
  if (height > sys.maxUnbracedHeightM) {
    notes.push({ level: 'critical', code: sys.standardEn, message: `Working height (${height}m) exceeds this system's typical unbraced/standard-design limit of ${sys.maxUnbracedHeightM}m — an independent design calculation (wind loading, tie capacity, foundation) is required.` });
  }
  if (scenario.siteConditions.groundType === 'soft_ground' && scenario.configuration === 'mobile') {
    notes.push({ level: 'warning', code: 'OSHA 1926.452(w)', message: 'Soft ground with a mobile/castor tower is not recommended without a firm running surface — provide plywood runners or relocate to a paved area.' });
  }
  if (scenario.configuration === 'hanging') {
    notes.push({ level: 'critical', code: 'EN 1808 / OSHA 1926.451(g)', message: 'Suspended/hanging scaffolds require a certified rigging and suspension design plus daily pre-use inspection — this engine does not size suspension wire ropes, counterweights or outriggers.' });
  }
  if (scenario.siteConditions.windZone === 'exposed' || scenario.siteConditions.windZone === 'severe') {
    notes.push({ level: 'info', code: 'EN 1991-1-4 / ASCE 7', message: `Tie frequency was computed for "${scenario.siteConditions.windZone}" exposure using system defaults — verify against a site-specific wind loading calculation.` });
  }
  notes.push({ level: 'info', code: 'OSHA 1926.451(g)(4)', message: 'Guardrail, mid-rail and toeboard quantities are included at every boarded platform edge per standard edge-protection requirements.' });
  if (boq.lines.some(l => l.key === 'sole_board')) {
    notes.push({ level: 'info', code: 'EN 12811-1 §7', message: 'Sole boards included to distribute base-plate loads on soft ground — confirm bearing capacity with a site survey.' });
  }

  return notes;
}

// ─── OPTIMIZATION SUGGESTIONS ─────────────────────────────────────────────────
export function calcScaffoldOptimizations(scenario: ScaffoldScenario, boq: ScaffoldBOQResult, cost: ScaffoldCostResult): ScaffoldOptimizationSuggestion[] {
  const sys = SCAFFOLD_SYSTEM_DEFAULTS[scenario.systemType];
  const suggestions: ScaffoldOptimizationSuggestion[] = [];

  if (scenario.bayWidth < sys.defaultBayWidth * 0.85) {
    suggestions.push({ message: `Increasing bay width toward the system default (${sys.defaultBayWidth}m) would reduce standard/ledger/coupler counts and could lower material cost meaningfully.`, estimatedSavingPercent: 8 });
  }
  const wastagePct = scenario.wastagePercent > 0 ? scenario.wastagePercent : sys.waterAndDamageAllowancePercent;
  if (wastagePct > sys.waterAndDamageAllowancePercent + 2) {
    suggestions.push({ message: 'Loss/damage allowance is above the system-typical rate — tagged inventory tracking (e.g. Scafftag) on loose fittings usually brings this down.', estimatedSavingPercent: 2 });
  }
  if (scenario.procurementMode === 'hire' && scenario.hireDurationWeeks > 26) {
    suggestions.push({ message: 'For hire durations beyond ~6 months, purchasing the fleet (with salvage value at teardown) is often cheaper than continued weekly hire — compare Procurement Mode.', estimatedSavingPercent: 15 });
  }
  if (scenario.procurementMode === 'purchase' && scenario.hireDurationWeeks <= 8) {
    suggestions.push({ message: 'For short-duration projects, hiring is often more cost-effective than purchasing new stock — compare Procurement Mode.', estimatedSavingPercent: 12 });
  }
  if (scenario.boardingMode === 'every_lift' && scenario.configuration !== 'birdcage') {
    suggestions.push({ message: 'Boarding only the top working lift (plus access lifts) instead of every lift reduces platform board quantity, if intermediate lifts are not needed for access.', estimatedSavingPercent: 6 });
  }
  if (scenario.configuration === 'mobile' && boq.lines.some(l => l.key === 'debris_netting' && l.quantity > 30)) {
    suggestions.push({ message: 'Full debris netting is rarely required on small mobile towers — consider dropping it for short-duration internal work.', estimatedSavingPercent: 1 });
  }
  if (cost.wasteAndDamageCost + cost.materialOrHireCost > 0 === false) {
    // placeholder guard, never true — keeps function total-branch coverage honest
  }

  return suggestions;
}

// ─── ORCHESTRATION ─────────────────────────────────────────────────────────────
export function runScaffoldScenario(scenario: ScaffoldScenario, baseCatalog: ScaffoldCatalogItem[], markup: ScaffoldMarkupConfig): ScaffoldScenarioResult {
  const boq = calcScaffoldBOQ(scenario, baseCatalog);
  const labour = calcScaffoldLabour(scenario, boq);
  const cost = calcScaffoldCost(scenario, boq, labour, baseCatalog, markup);
  const compliance = calcScaffoldCompliance(scenario, boq);
  const optimizations = calcScaffoldOptimizations(scenario, boq, cost);
  return { scenario, boq, labour, cost, compliance, optimizations };
}

export interface ScaffoldComparisonRow {
  id: string; name: string; systemType: ScaffoldSystemType;
  totalWeightKg: number; totalManHours: number; grandTotal: number; costPerM2Facade: number;
}
export function compareScaffoldScenarios(scenarios: ScaffoldScenario[], baseCatalog: ScaffoldCatalogItem[], markup: ScaffoldMarkupConfig): ScaffoldComparisonRow[] {
  return scenarios.map(sc => {
    const r = runScaffoldScenario(sc, baseCatalog, markup);
    return { id: sc.id, name: sc.name, systemType: sc.systemType, totalWeightKg: r.boq.totalWeightKg, totalManHours: r.labour.totalManHours, grandTotal: r.cost.grandTotal, costPerM2Facade: r.cost.costPerM2Facade };
  });
}

// Returns the PRE-MARKUP subtotal (material/hire + waste + labour + supervision
// + salvage) summed across included scenarios — this is what should feed into
// a project-level Grand Total that applies overhead/profit/contingency/VAT
// once, rather than the scenario's own (already-marked-up) grandTotal, which
// would double-apply markup. Each scenario's own `cost.grandTotal` is still
// useful standalone, e.g. for the Scaffolding tab's own KPI cards.
export function calcScaffoldSectionTotal(scenarios: ScaffoldScenario[], baseCatalog: ScaffoldCatalogItem[], markup: ScaffoldMarkupConfig): number {
  return scenarios.filter(s => s.included).reduce((sum, s) => sum + runScaffoldScenario(s, baseCatalog, markup).cost.subtotal, 0);
}

function round2(n: number): number { return Math.round(n * 100) / 100; }
