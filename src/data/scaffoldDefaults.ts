import type {
  ScaffoldSystemType, ScaffoldSystemDefaults, ScaffoldCatalogItem, ScaffoldScenario,
} from '../types';

// ─── PARAMETRIC RULES ENGINE — SYSTEM CONFIG ─────────────────────────────────
// This is the single place that encodes "what makes each scaffold system
// different". The calculation engine (utils/scaffoldEngine.ts) never checks
// `if (systemType === 'ringlock')` anywhere — it only ever reads values out
// of this table. Adding a brand new system (e.g. "Layher Allround") means
// adding one entry here + matching catalog rows below; nothing else changes.
export const SCAFFOLD_SYSTEM_DEFAULTS: Record<ScaffoldSystemType, ScaffoldSystemDefaults> = {
  ringlock: {
    id: 'ringlock', label: 'Ringlock / Rosette',
    description: 'Modular rosette-node system. Fast erection, high load ratings, minimal loose fittings.',
    standardEn: 'EN 12811-1 · AS/NZS 1576',
    defaultBayWidth: 2.5, defaultLiftHeight: 2.0, standardStockLength: 3.0,
    nodeSpacing: 0.5, usesLooseCouplers: false, usesFrames: false,
    erectionKgPerManHour: 110, dismantleFactor: 0.65,
    braceBayInterval: 4,
    tieSpacingHorizontalM: { sheltered: 8, normal: 6, exposed: 4, severe: 3 },
    tieSpacingVerticalM:   { sheltered: 6, normal: 4, exposed: 4, severe: 3 },
    maxUnbracedHeightM: 24, waterAndDamageAllowancePercent: 3,
  },
  cuplock: {
    id: 'cuplock', label: 'Cuplock',
    description: 'Cup-and-blade node system. Similar speed to Ringlock, very common on industrial sites.',
    standardEn: 'EN 12811-1 · BS 5975',
    defaultBayWidth: 2.4, defaultLiftHeight: 2.0, standardStockLength: 3.0,
    nodeSpacing: 0.5, usesLooseCouplers: false, usesFrames: false,
    erectionKgPerManHour: 105, dismantleFactor: 0.65,
    braceBayInterval: 4,
    tieSpacingHorizontalM: { sheltered: 8, normal: 6, exposed: 4, severe: 3 },
    tieSpacingVerticalM:   { sheltered: 6, normal: 4, exposed: 4, severe: 3 },
    maxUnbracedHeightM: 24, waterAndDamageAllowancePercent: 3,
  },
  kwikstage: {
    id: 'kwikstage', label: 'Kwikstage / Kwikform',
    description: 'Wedge-connection modular system. Very fast erection, popular for facade access.',
    standardEn: 'EN 12811-1 · AS/NZS 1576',
    defaultBayWidth: 2.1, defaultLiftHeight: 2.0, standardStockLength: 3.0,
    nodeSpacing: 0.5, usesLooseCouplers: false, usesFrames: false,
    erectionKgPerManHour: 115, dismantleFactor: 0.6,
    braceBayInterval: 3,
    tieSpacingHorizontalM: { sheltered: 8, normal: 6, exposed: 4, severe: 3 },
    tieSpacingVerticalM:   { sheltered: 6, normal: 4, exposed: 4, severe: 3 },
    maxUnbracedHeightM: 24, waterAndDamageAllowancePercent: 3,
  },
  tube_coupler: {
    id: 'tube_coupler', label: 'Tube & Coupler (Traditional)',
    description: 'Fully bespoke, continuous tube with loose couplers. Slowest to erect but most flexible for irregular geometry.',
    standardEn: 'EN 12811-1 · BS 5975 · OSHA 1926.452',
    defaultBayWidth: 2.0, defaultLiftHeight: 2.0, standardStockLength: 6.4,
    nodeSpacing: null, usesLooseCouplers: true, usesFrames: false,
    erectionKgPerManHour: 65, dismantleFactor: 0.7,
    braceBayInterval: 3,
    tieSpacingHorizontalM: { sheltered: 6, normal: 4, exposed: 4, severe: 3 },
    tieSpacingVerticalM:   { sheltered: 4, normal: 4, exposed: 3.6, severe: 3 },
    maxUnbracedHeightM: 21, waterAndDamageAllowancePercent: 5,
  },
  frame: {
    id: 'frame', label: 'Frame / American Style (H-Frame)',
    description: 'Pre-welded H-frames with cross braces. Fast for simple rectangular access towers.',
    standardEn: 'OSHA 1926 Subpart L · ANSI A10.8',
    defaultBayWidth: 2.1, defaultLiftHeight: 1.9, standardStockLength: 1.9,
    nodeSpacing: null, usesLooseCouplers: false, usesFrames: true,
    erectionKgPerManHour: 130, dismantleFactor: 0.6,
    braceBayInterval: 3,
    tieSpacingHorizontalM: { sheltered: 9, normal: 6, exposed: 4.5, severe: 3 },
    tieSpacingVerticalM:   { sheltered: 6, normal: 4, exposed: 4, severe: 3 },
    maxUnbracedHeightM: 18, waterAndDamageAllowancePercent: 3,
  },
};

export const SCAFFOLD_SYSTEM_OPTIONS = Object.values(SCAFFOLD_SYSTEM_DEFAULTS).map(s => ({ value: s.id, label: s.label }));

export const SCAFFOLD_CONFIG_LABELS: Record<string, string> = {
  single_sided: 'Single-Sided Facade', double_sided: 'Double-Sided Facade',
  birdcage: 'Birdcage (Independent Tower Grid)', hanging: 'Hanging / Suspended',
  mobile: 'Mobile Tower (Castors)', stair_tower: 'Stair Access Tower',
};

// ─── DEFAULT MATERIAL CATALOG ────────────────────────────────────────────────
// Weights/costs are representative industry planning figures (NGN), editable
// per-project via catalogOverrides on each scenario. `systems` controls which
// scaffold systems draw on a given row — this is what lets Tube & Coupler
// pull in loose couplers while system scaffolds skip straight to boards.
const ALL_SYSTEM_SCAFFOLDS: ScaffoldSystemType[] = ['ringlock', 'cuplock', 'kwikstage'];

export function buildDefaultScaffoldCatalog(): ScaffoldCatalogItem[] {
  return [
    // Standards (verticals) — one modular row per system + one generic tube row for T&C
    { key: 'standard_ringlock', label: 'Ringlock Standard (3.0m, rosette @0.5m)', category: 'standards', unit: 'each', unitWeightKg: 11.8, unitCost: 18500, hireCostPerWeek: 550, systems: ['ringlock'] },
    { key: 'standard_cuplock', label: 'Cuplock Standard (3.0m)', category: 'standards', unit: 'each', unitWeightKg: 12.4, unitCost: 17800, hireCostPerWeek: 520, systems: ['cuplock'] },
    { key: 'standard_kwikstage', label: 'Kwikstage Standard (3.0m)', category: 'standards', unit: 'each', unitWeightKg: 11.2, unitCost: 17200, hireCostPerWeek: 500, systems: ['kwikstage'] },
    { key: 'tube_48mm', label: 'Scaffold Tube 48.3mm OD (per m, cut to length)', category: 'standards', unit: 'm', unitWeightKg: 4.5, unitCost: 4200, hireCostPerWeek: 120, systems: ['tube_coupler'] },
    { key: 'frame_hframe', label: 'H-Frame (1.9m x 1.5m)', category: 'standards', unit: 'each', unitWeightKg: 22.5, unitCost: 42000, hireCostPerWeek: 1250, systems: ['frame'] },

    // Ledgers
    { key: 'ledger_system', label: 'Ledger (system bay-length)', category: 'ledgers', unit: 'each', unitWeightKg: 6.8, unitCost: 9800, hireCostPerWeek: 280, systems: ALL_SYSTEM_SCAFFOLDS },
    { key: 'ledger_tube', label: 'Ledger Tube (per m, cut to length)', category: 'ledgers', unit: 'm', unitWeightKg: 4.5, unitCost: 4200, hireCostPerWeek: 120, systems: ['tube_coupler'] },
    { key: 'cross_brace_frame', label: 'Cross Brace (X-brace pair)', category: 'ledgers', unit: 'set', unitWeightKg: 9.5, unitCost: 21000, hireCostPerWeek: 620, systems: ['frame'] },

    // Transoms
    { key: 'transom_system', label: 'Transom (working-width span)', category: 'transoms', unit: 'each', unitWeightKg: 5.4, unitCost: 8600, hireCostPerWeek: 240, systems: ALL_SYSTEM_SCAFFOLDS },
    { key: 'transom_tube', label: 'Transom Tube (per m, cut to length)', category: 'transoms', unit: 'm', unitWeightKg: 4.5, unitCost: 4200, hireCostPerWeek: 120, systems: ['tube_coupler'] },

    // Bracing
    { key: 'brace_system', label: 'Diagonal / Facade Brace', category: 'bracing', unit: 'each', unitWeightKg: 7.2, unitCost: 11500, hireCostPerWeek: 330, systems: [...ALL_SYSTEM_SCAFFOLDS, 'frame'] },
    { key: 'brace_tube', label: 'Diagonal Brace Tube (per m)', category: 'bracing', unit: 'm', unitWeightKg: 4.5, unitCost: 4200, hireCostPerWeek: 120, systems: ['tube_coupler'] },

    // Couplers — Tube & Coupler only
    { key: 'coupler_right_angle', label: 'Right-Angle Coupler', category: 'couplers', unit: 'each', unitWeightKg: 1.35, unitCost: 3200, hireCostPerWeek: 90, systems: ['tube_coupler'] },
    { key: 'coupler_swivel', label: 'Swivel Coupler', category: 'couplers', unit: 'each', unitWeightKg: 1.4, unitCost: 3600, hireCostPerWeek: 100, systems: ['tube_coupler'] },
    { key: 'coupler_sleeve', label: 'Sleeve / Joint Pin Coupler', category: 'couplers', unit: 'each', unitWeightKg: 0.9, unitCost: 2100, hireCostPerWeek: 60, systems: ['tube_coupler'] },

    // Base
    { key: 'base_plate', label: 'Adjustable Base Plate / Jack', category: 'base', unit: 'each', unitWeightKg: 3.6, unitCost: 8500, hireCostPerWeek: 220, systems: [...ALL_SYSTEM_SCAFFOLDS, 'tube_coupler', 'frame'] },
    { key: 'sole_board', label: 'Sole Board (soft ground distribution)', category: 'base', unit: 'each', unitWeightKg: 9.0, unitCost: 6200, systems: [...ALL_SYSTEM_SCAFFOLDS, 'tube_coupler', 'frame'] },
    { key: 'castor', label: 'Braked Castor Wheel (mobile towers)', category: 'base', unit: 'each', unitWeightKg: 5.4, unitCost: 24500, hireCostPerWeek: 700, systems: [...ALL_SYSTEM_SCAFFOLDS, 'tube_coupler', 'frame'] },

    // Platforms
    { key: 'plank_steel', label: 'Steel Platform Board (225mm x 3.0m)', category: 'platforms', unit: 'each', unitWeightKg: 19.5, unitCost: 26500, hireCostPerWeek: 380, systems: [...ALL_SYSTEM_SCAFFOLDS, 'tube_coupler', 'frame'] },

    // Guardrails / toeboards
    { key: 'guardrail_tube', label: 'Guardrail Tube/Clip (top + mid rail, per m run)', category: 'guardrails', unit: 'm', unitWeightKg: 3.6, unitCost: 3800, hireCostPerWeek: 95, systems: [...ALL_SYSTEM_SCAFFOLDS, 'tube_coupler', 'frame'] },
    { key: 'toeboard', label: 'Toeboard (150mm, per m run)', category: 'guardrails', unit: 'm', unitWeightKg: 4.2, unitCost: 3200, hireCostPerWeek: 80, systems: [...ALL_SYSTEM_SCAFFOLDS, 'tube_coupler', 'frame'] },

    // Ties
    { key: 'tie_assembly', label: 'Tie Assembly (through-tie + reveal pin/ring bolt)', category: 'ties', unit: 'set', unitWeightKg: 2.4, unitCost: 12500, systems: [...ALL_SYSTEM_SCAFFOLDS, 'tube_coupler', 'frame'] },

    // Access
    { key: 'ladder_section', label: 'Internal Ladder Section (per lift)', category: 'access', unit: 'each', unitWeightKg: 14.0, unitCost: 32000, hireCostPerWeek: 480, systems: [...ALL_SYSTEM_SCAFFOLDS, 'tube_coupler', 'frame'] },
    { key: 'access_hatch', label: 'Platform Access Hatch / Trapdoor', category: 'access', unit: 'each', unitWeightKg: 8.5, unitCost: 22000, systems: [...ALL_SYSTEM_SCAFFOLDS, 'tube_coupler', 'frame'] },

    // Ancillary
    { key: 'debris_netting', label: 'Debris Netting / Safety Fan (per m²)', category: 'ancillary', unit: 'm2', unitWeightKg: 0.35, unitCost: 850, systems: [...ALL_SYSTEM_SCAFFOLDS, 'tube_coupler', 'frame'] },
    { key: 'signage_kit', label: 'Scafftag / Inspection Signage Kit', category: 'ancillary', unit: 'set', unitWeightKg: 0.2, unitCost: 15000, systems: [...ALL_SYSTEM_SCAFFOLDS, 'tube_coupler', 'frame'] },
  ];
}

export function buildDefaultScaffoldScenario(systemType: ScaffoldSystemType = 'ringlock'): Omit<ScaffoldScenario, 'id' | 'createdAt'> {
  const sys = SCAFFOLD_SYSTEM_DEFAULTS[systemType];
  return {
    name: `${sys.label} Scenario`,
    description: '',
    included: true,
    systemType,
    configuration: 'single_sided',
    dimensions: { length: 40, height: 12, width: 1.2 },
    bayWidth: sys.defaultBayWidth,
    liftHeight: sys.defaultLiftHeight,
    siteConditions: { windZone: 'normal', groundType: 'firm_paved' },
    procurementMode: 'hire',
    hireDurationWeeks: 8,
    salvagePercent: 20,
    boardingMode: 'top_lift_only',
    wastagePercent: 0,
    labourRatePerManHour: 1200,
    supervisionPercent: 10,
    crewSize: 6,
    catalogOverrides: {},
    notes: '',
  };
}
