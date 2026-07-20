// ─── SCAFFOLDING CALCULATION ENGINE — DOMAIN TYPES ───────────────────────────
// Self-contained module. To add a new scaffold system, you only need to:
//   1. Add the system id to `ScaffoldSystemType` below.
//   2. Add an entry to `SCAFFOLD_SYSTEM_DEFAULTS` in data/scaffoldDefaults.ts.
//   3. Add its catalog rows to `buildDefaultScaffoldCatalog()` in the same file.
// The engine (utils/scaffoldEngine.ts) reads everything through those two
// config objects — no per-system branching is required anywhere else.

export type ScaffoldSystemType =
  | 'ringlock' | 'cuplock' | 'kwikstage' | 'tube_coupler' | 'frame';

export type ScaffoldConfigType =
  | 'single_sided' | 'double_sided' | 'birdcage' | 'hanging' | 'mobile' | 'stair_tower';

export type ScaffoldWindZone = 'sheltered' | 'normal' | 'exposed' | 'severe';

export type ScaffoldGroundType = 'firm_paved' | 'compacted_soil' | 'soft_ground' | 'suspended_slab';

export type ScaffoldProcurementMode = 'purchase' | 'hire';

export type ScaffoldBoardingMode = 'top_lift_only' | 'every_lift';

export type ScaffoldCatalogCategory =
  | 'standards' | 'ledgers' | 'transoms' | 'bracing' | 'couplers'
  | 'base' | 'platforms' | 'guardrails' | 'ties' | 'access' | 'ancillary';

export interface ScaffoldCatalogItem {
  key: string;                 // stable key referenced by BOQ lines, e.g. 'standard_3m'
  label: string;
  category: ScaffoldCatalogCategory;
  unit: 'each' | 'm' | 'm2' | 'set';
  unitWeightKg: number;        // per unit, used for total weight/volume + labour hours
  unitCost: number;            // purchase cost, in project currency
  hireCostPerWeek?: number;    // optional weekly hire rate (falls back to a % of unitCost)
  systems: ScaffoldSystemType[]; // which systems this component applies to
}

export interface ScaffoldSystemDefaults {
  id: ScaffoldSystemType;
  label: string;
  description: string;
  standardEn: string;          // primary reference standard, e.g. "EN 12811-1 / TG20:13"
  defaultBayWidth: number;     // m
  defaultLiftHeight: number;   // m
  standardStockLength: number; // m — modular vertical / tube stock length used for splicing math
  nodeSpacing: number | null;  // m — vertical connection spacing (rosette/cup); null = continuous (tube & coupler)
  usesLooseCouplers: boolean;  // true for tube & coupler (needs discrete coupler BOQ lines)
  usesFrames: boolean;         // true for frame/American-style (frames + cross braces instead of standard/ledger grid)
  erectionKgPerManHour: number;  // productivity constant used for labour hours
  dismantleFactor: number;       // multiplier vs erection hours (dismantle is usually faster)
  braceBayInterval: number;      // plan-bracing: one bay of diagonal bracing every N bays
  tieSpacingHorizontalM: Record<ScaffoldWindZone, number>;
  tieSpacingVerticalM: Record<ScaffoldWindZone, number>;
  maxUnbracedHeightM: number;    // compliance check threshold before a ties/design review flag is raised
  waterAndDamageAllowancePercent: number; // typical loss/damage % for hired/purchased loose fittings
}

export interface ScaffoldSiteConditions {
  windZone: ScaffoldWindZone;
  groundType: ScaffoldGroundType;
  tieOverrideSpacingM?: number;  // optional manual override of tie spacing
  numTiePointsOverride?: number; // optional manual override of the computed tie count
}

export interface ScaffoldDimensions {
  length: number;   // m — along the facade / longest run
  height: number;   // m — working height
  width: number;    // m — standoff / working width (or 2nd-axis span for birdcage)
}

// A "scenario" is one complete, priced scaffold configuration. A project can
// hold several (e.g. "Tank Farm — Ringlock" vs "Tank Farm — Cuplock Alt")
// so estimators can compare systems/configs side-by-side before committing.
export interface ScaffoldScenario {
  id: string;
  name: string;
  description: string;
  included: boolean;           // rolls into the project Grand Total when true
  systemType: ScaffoldSystemType;
  configuration: ScaffoldConfigType;
  dimensions: ScaffoldDimensions;
  bayWidth: number;             // override; defaults to system default when scenario created
  liftHeight: number;           // override; defaults to system default
  siteConditions: ScaffoldSiteConditions;
  procurementMode: ScaffoldProcurementMode;
  hireDurationWeeks: number;    // used only when procurementMode === 'hire'
  salvagePercent: number;       // used only when procurementMode === 'purchase' (resale credit at teardown)
  boardingMode: ScaffoldBoardingMode;
  wastagePercent: number;       // loose-fitting loss/damage % override (0 = use system default)
  labourRatePerManHour: number;
  supervisionPercent: number;   // % uplift on labour cost for supervision/charge-hand
  crewSize: number;             // informational — used to translate man-hours into calendar days
  catalogOverrides: Record<string, Partial<Pick<ScaffoldCatalogItem,'unitCost'|'unitWeightKg'|'hireCostPerWeek'>>>;
  notes: string;
  createdAt: string;
}

// ─── ENGINE OUTPUT TYPES ──────────────────────────────────────────────────────
export interface ScaffoldBOQLine {
  key: string;
  label: string;
  category: ScaffoldCatalogCategory;
  unit: string;
  quantity: number;
  unitWeightKg: number;
  totalWeightKg: number;
  unitCost: number;
  totalCost: number;
}

export interface ScaffoldGeometry {
  baysAlongLength: number;
  baysAcrossWidth: number;
  lifts: number;
  rows: number;
  standardPositions: number;
  totalLinearMetersTubeEquivalent: number; // standards+ledgers+transoms+braces, for the "linear meters" KPI
}

export interface ScaffoldBOQResult {
  geometry: ScaffoldGeometry;
  lines: ScaffoldBOQLine[];
  totalWeightKg: number;
  totalVolumeM3: number;
  formulaLog: string[];
}

export interface ScaffoldLabourResult {
  erectionManHours: number;
  dismantleManHours: number;
  totalManHours: number;
  crewDays: number;
  formulaLog: string[];
}

export interface ScaffoldCostResult {
  materialOrHireCost: number;
  wasteAndDamageCost: number;
  labourCost: number;
  supervisionCost: number;
  salvageCredit: number;
  subtotal: number;
  overhead: number;
  profit: number;
  contingency: number;
  vat: number;
  grandTotal: number;
  costPerM2Facade: number;
  formulaLog: string[];
}

export type ScaffoldRiskLevel = 'info' | 'warning' | 'critical';

export interface ScaffoldComplianceNote {
  level: ScaffoldRiskLevel;
  code: string;      // e.g. "EN 12811-1", "OSHA 1926.451(e)"
  message: string;
}

export interface ScaffoldOptimizationSuggestion {
  message: string;
  estimatedSavingPercent?: number;
}

export interface ScaffoldScenarioResult {
  scenario: ScaffoldScenario;
  boq: ScaffoldBOQResult;
  labour: ScaffoldLabourResult;
  cost: ScaffoldCostResult;
  compliance: ScaffoldComplianceNote[];
  optimizations: ScaffoldOptimizationSuggestion[];
}
