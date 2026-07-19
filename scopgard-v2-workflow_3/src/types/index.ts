export * from './scaffold';
import type { ScaffoldScenario } from './scaffold';

// ─── ROLES & PERMISSIONS ──────────────────────────────────────────────────────
export type PermissionKey =
  | 'editCalculations'       // estimator: change raw technical inputs
  | 'editPricesOnly'         // procurement: change prices only
  | 'applyMarkup'            // accountant/PM: apply markup/tax/contingency
  | 'manageTeam'             // admin: team management screen
  | 'viewProjectLibrary'
  | 'editProjectLibrary'
  | 'viewMaterialCosts'
  | 'prominentMaterialCosts'
  | 'exportPDF'
  | 'exportJSON'
  | 'defineScope'
  | 'viewScope'
  | 'useWhatIfSliders'
  | 'viewSnapshots'
  | 'manageSnapshots'
  | 'viewInvoice'
  | 'editCompanyProfile'
  | 'viewMarketBenchmark'
  | 'viewTeam'
  | 'addRemoveUsers'
  | 'logDailyProgress'       // field_tracker: post daily logs
  | 'viewEVM'                // view S-curve / EVM dashboard
  | 'editProductionTargets'  // estimator/admin: set daily production targets
  | 'dropFieldNotes'         // PM: drop notes for field operators
  | 'viewWonQuotation'       // PM/admin: see final won quote
  | 'importExcel'            // import Excel painting library
  // ─── HR / cloud platform permissions (Phase 1) ─────────────────────────────
  | 'manageHR'               // admin/HR: full employee directory, leave approvals, certs
  | 'viewHR'                 // read-only HR directory access
  | 'requestLeave'           // any employee: submit own leave requests
  | 'approveLeave'           // supervisor/admin: approve/reject leave
  | 'manageCertifications'   // admin/risk/QA: add/edit certs & expiries
  | 'signOff'                // field roles: apply digital sign-off to a record
  | 'reviewSignOffs'         // supervisor/QA/risk: countersign / audit sign-offs
  | 'manageInventory'        // inventory_manager: stock & materials records
  | 'manageQualityChecks'    // quality_inspector: QA checklists / inspections
  | 'manageRisk'             // risk_manager: risk register & HSE incidents
  | 'viewDashboard'          // cloud project dashboard
  | 'manageDesignations'     // HR/admin/supervisor: propose new job designations
  | 'approveDesignations'    // higher manager/admin: approve or reject proposed designations
  | 'viewAuditLog'           // view the Activity Log (project-scoped; admins also get the global view)
  | 'exportAuditLog';        // export the Activity Log to Excel

export type RoleId =
  | 'admin'
  | 'senior_estimator'
  | 'estimator'
  | 'accountant'
  | 'procurement'
  | 'hse'
  | 'viewer'
  | 'field_tracker'
  // ─── New roles (Phase 1 HR / cloud platform) ───────────────────────────────
  | 'field_operator'
  | 'field_supervisor'
  | 'quality_inspector'
  | 'risk_manager'
  | 'inventory_manager';

export interface Role {
  id: RoleId;
  label: string;
  description: string;
  color: string;
  permissions: Record<PermissionKey, boolean>;
}

export interface User {
  id: string; name: string; email: string; roleId: RoleId;
  avatar: string; isActive: boolean; joinedAt: string;
  // Cloud fields (populated once a Supabase session exists — optional so the
  // local/demo login flow keeps working unmodified).
  authUserId?: string;      // auth.users.id (Supabase)
  phone?: string;
  jobTitle?: string;
  department?: string;
  supervisorId?: string;    // links field_operator -> field_supervisor etc.
}

// ─── PROJECT SETUP ────────────────────────────────────────────────────────────
export interface ProjectSetup {
  name: string; clientName: string; projectNumber: string;
  location: string; startDate: string; endDate: string;
  engineer: string;
  status: 'draft' | 'review' | 'approved' | 'submitted' | 'won' | 'lost';
  currency: 'NGN' | 'USD' | 'GBP' | 'EUR';
  currencySymbol: string;   // derived but stored for display
  usdRate: number;
  overheadPercent: number;
  profitPercent: number;
  contingencyPercent: number;
  wastagePercent: number;   // NEW: global wastage factor (paint + abrasive)
  vatPercent: number;
  vatEnabled: boolean;
  // Rate view mode (per area / lump sum / daily rate)
  rateViewMode: 'per_area' | 'lump_sum' | 'daily_rate';
}

// ─── SCOPE ────────────────────────────────────────────────────────────────────
export type ScopeTab = 'painting' | 'insulation' | 'resources' | 'additional';
export interface ScopeItem {
  id: string; tab: ScopeTab; name: string; description: string;
  areaQtyRef: string; included: boolean; color: string; createdAt: string;
  // Central "Estimated Daily Output" for this scope (m²/day).
  // Painting/Insulation resource line items derive their Per m² / Lump Sum
  // rates from this instead of each line item carrying its own rate.
  estimatedDailyProductionRate?: number;
}

// ─── PAINTING LAYER (renamed from CoatingSystem) ─────────────────────────────
export type LayerType = 'primer' | 'midcoat' | 'topcoat' | 'custom';

export interface AbrasiveSpec {
  enabled: boolean;
  type: 'garnet' | 'copper_slag' | 'aluminium_oxide' | 'steel_shot' | 'steel_grit' | 'custom';
  customType: string;
  rateM2PerKg: number;     // m² cleaned per kg of abrasive
  costPerKg: number;       // NGN/kg
}

export interface PaintingLayer {
  id: string;
  layerType: LayerType;
  customLabel: string;       // e.g. "Stripe Coat", "Holiday Coat"
  paintName: string;         // product name
  costPerLitre: number;      // NGN/litre — always NGN, display converts
  dftMicrons: number;        // Dry Film Thickness μm
  tsr: number;               // Theoretical Spread Rate m²/L
  lossFactor: number;        // % loss (overspray, surface absorption)
  // PSR = TSR × (1 - LF/100)
  thinnerRatioPct: number;   // % thinner by volume
  costPerLitreTinner: number;// NGN/litre
  abrasive: AbrasiveSpec;    // only meaningful for primer layer
}

// ─── PAINTING SYSTEM (renamed from CoatingSystem) ────────────────────────────
export interface PaintingSystem {
  id: string;
  name: string;              // e.g. "Marine Grade 3-Coat System"
  description: string;
  surface: string;           // "Carbon Steel", "SS", etc.
  environment: string;       // "C3", "C4", "C5-M", "Im2", "HT"
  layers: PaintingLayer[];   // up to 10 layers
  isTemplate: boolean;       // saved as reusable assembly
  createdAt: string;
}

// ─── PAINTING ITEM (calculation row) ─────────────────────────────────────────
export interface PaintingItem {
  id: string; scopeId: string; description: string;
  surfaceArea: number;          // m² — always metric internally
  paintingSystemId: string;
  wastagePercent: number;       // item-level override (falls back to project wastage)
  labourRate: number;           // NGN/m² — always per m² internally
  blastStandard: string;
  notes: string;
}

// ─── PIPE SURFACE AREA ────────────────────────────────────────────────────────
export interface PipeItem {
  id: string; tag: string; nominalBore: string;
  outerDiameter: number; length: number; quantity: number;
  schedule: string; material: string;
}

// ─── INSULATION ───────────────────────────────────────────────────────────────
export interface InsulationSpec {
  id: string; name: string;
  insulationMaterial: string; jacketing: string;
  thickness: number;
  materialCostPerM2: number; labourCostPerM2: number;
  // Optional convection/vapor-barrier layer (foil, mastic, etc.) — carried
  // through to items created from this spec via "Load into new item".
  convectionLayerEnabled: boolean;
  convectionLayerCostPerM2: number;
  // Joint/seam sealant allowance.
  sealantCostPerM2: number;
  minTemp: number; maxTemp: number;
  isTemplate: boolean;
}

export interface InsulationItem {
  id: string; scopeId: string; description: string;
  itemType: 'pipe' | 'vessel' | 'tank' | 'duct' | 'equipment';
  surfaceArea: number;            // m²
  thickness: number;              // mm
  insulationMaterial: 'rock_wool' | 'fibreglass' | 'pu_foam' | 'calcium_silicate' | 'aerogel' | 'other';
  customMaterial: string;
  // The actual insulation material's cost (rock wool, fibreglass, etc.).
  // Previously the material dropdown above only set a display label and a
  // foam-vs-fibrous logic banner — it carried no cost anywhere. This is
  // that missing cost, entered directly or copied from a Spec Library entry.
  materialCostPerM2: number;      // NGN/m²
  jacketing: string;
  // Optional convection/vapor-barrier layer (foil, mastic, etc.) between
  // the insulation and the cladding.
  convectionLayerEnabled: boolean;
  convectionLayerCostPerM2: number; // NGN/m²
  // Cladding sheets
  claddingSheetCost: number;      // NGN per sheet
  claddingSheetCoverage: number;  // m² per sheet
  // Banding
  bandingSpacingMm: number;       // mm between bands
  bandingCostPerMetre: number;    // NGN/m
  // Fasteners
  boltWasherQty: number;          // qty per m²
  boltWasherUnitCost: number;     // NGN each
  // Joint/seam sealant allowance.
  sealantCostPerM2: number;       // NGN/m²
  // Labour
  labourCostPerM2: number;        // NGN/m²
  operatingTemp: number;          // °C
  notes: string;
}

// ─── DISCIPLINE RESOURCES ─────────────────────────────────────────────────────
export type DisciplineId = 'painting' | 'insulation' | 'additional' | 'general';

export interface ResourceTeam {
  id: string; name: string; description: string;
  discipline: DisciplineId;
  // A team can be linked to one scope, several scopes, or every scope in
  // its discipline (use the 'ALL' sentinel for the latter).
  scopeIds: string[];
  /** @deprecated kept for backward-compat with older saved projects; use scopeIds */
  scopeId?: string;
}
export const ALL_SCOPES = 'ALL';

export interface TeamMember {
  id: string; teamId: string; role: string; trade: string;
  count: number; dailyRate: number; durationDays: number;
  /** @deprecated production rate is now derived from the team's linked Scope(s) — see ALL_SCOPES / ResourceTeam.scopeIds */
  estimatedDailyProductionRate?: number;
}

export interface Equipment {
  id: string; teamId: string; name: string; category: string;
  count: number; dailyRate: number; durationDays: number;
  /** @deprecated production rate is now derived from the team's linked Scope(s) — see ALL_SCOPES / ResourceTeam.scopeIds */
  estimatedDailyProductionRate?: number;
}

// ─── PER-TAB TEMPLATES (Reset / Save Template feature) ──────────────────────
export interface TabTemplate {
  id: string;
  tab: TabId;
  label: string;
  createdAt: string;
  data: any; // slice of project data relevant to that tab — re-hydrated with fresh ids on load
}
export interface ConsumableResource {
  id: string; teamId: string;
  itemName: string;
  unit: string;                          // kg, litres, packs, etc.
  quantityPerDay: number;                // qty consumed per day
  unitCost: number;                      // ₦ per unit
  durationDays: number;
  /** @deprecated production rate is now derived from the team's linked Scope(s) — see ALL_SCOPES / ResourceTeam.scopeIds */
  estimatedDailyProductionRate?: number;
}

// ─── ADDITIONAL SCOPES ────────────────────────────────────────────────────────
export interface AdditionalScope {
  id: string; name: string; description: string;
  items: AdditionalScopeItem[];
  included: boolean; color: string;
}

export interface AdditionalScopeItem {
  id: string; description: string;
  quantity: number; unit: string; unitRate: number; notes: string;
  // Scope Known / Scope Unknown duration logic (see Additional tab):
  //   Scope Unknown: unit = 'Lot'|'Day', unitRate = dailyCost (cost per day/lot)
  //   Scope Known:   quantity = total scope, durationDays = quantity / dailyOutput,
  //                  unitRate = dailyCost / dailyOutput
  scopeKnown?: boolean;
  dailyCost?: number;     // ₦/day — total daily cost of the crew/resource doing this work
  dailyOutput?: number;   // unit/day — expected daily production rate (Scope Known only)
  durationDays?: number;  // computed — days the work is expected to take
}

// ─── FIELD NOTES (PM → Field Operator) ───────────────────────────────────────
export interface FieldNote {
  id: string;
  projectId: string;
  authorId: string;
  authorName: string;
  message: string;
  priority: 'info' | 'action' | 'urgent';
  resolved: boolean;
  createdAt: string;
  resolvedAt?: string;
}

// ─── FIELD TRACKING & EVM ────────────────────────────────────────────────────
export type DailyLogDiscipline = 'painting' | 'insulation' | 'blasting' | 'general';
export type WeatherCondition = 'clear' | 'cloudy' | 'rain' | 'wind' | 'extreme';

export interface DailyProgressLog {
  id: string; projectId: string;
  logDate: string; loggedBy: string; loggedByName: string;
  discipline: DailyLogDiscipline;
  squareMetersCompleted: number;
  hoursWorked: number; labourCount: number;
  siteNotes: string;
  weatherCondition: WeatherCondition;
  createdAt: string;
}

export interface ProductionTarget {
  discipline: DailyLogDiscipline;
  targetDailyProduction: number;  // m²/day
  totalScopeArea: number;
  startDate: string;
  plannedEndDate: string;
}

export interface EVMSnapshot {
  date: string; ev: number; pv: number; ac: number;
  spi: number; cpi: number; sv: number; cv: number; pctComplete: number;
}

// ─── PROJECT META + DATA ──────────────────────────────────────────────────────
export interface ProjectMeta {
  id: string; name: string; clientName: string; projectNumber: string;
  location: string; currency: 'NGN' | 'USD'; usdRate: number;
  createdAt: string; updatedAt: string; createdBy: string;
  status: 'draft' | 'review' | 'approved' | 'submitted' | 'won' | 'lost';
}

export interface Snapshot {
  id: string; projectId: string; label: string;
  createdAt: string; createdBy: string; totalNGN: number;
  data: ProjectData;
}

export interface ProjectData {
  meta: ProjectMeta;
  setup: ProjectSetup;
  scopes: ScopeItem[];
  paintingItems: PaintingItem[];
  pipeItems: PipeItem[];
  paintingSystems: PaintingSystem[];   // renamed from coatingSystems
  insulationItems: InsulationItem[];
  insulationSpecs: InsulationSpec[];
  resourceTeams: ResourceTeam[];
  teamMembers: TeamMember[];
  equipment: Equipment[];
  consumables: ConsumableResource[];
  additionalScopes: AdditionalScope[];
  scaffoldScenarios: ScaffoldScenario[];
  overheadPercent: number;
  profitPercent: number;
  contingencyPercent: number;
  wastagePercent: number;
  vatPercent: number;
  vatEnabled: boolean;
}

// ─── COMPANY PROFILE ──────────────────────────────────────────────────────────
export interface CompanyProfile {
  name: string; address: string; phone: string;
  email: string; website: string; rcNumber: string;
  logo: string | null; tagline: string;
  bankName: string; accountName: string; accountNumber: string;
  paymentTerms: string;
}

// ─── WHAT-IF ──────────────────────────────────────────────────────────────────
export interface WhatIfConfig {
  labourMultiplier: number; materialMultiplier: number;
  overheadMultiplier: number;
}

// ─── TAB IDs ──────────────────────────────────────────────────────────────────
export type TabId =
  | 'setup'
  | 'painting' | 'systems' | 'insulation' | 'resources'
  | 'additional' | 'scaffolding' | 'summary' | 'progress'
  | 'library' | 'team' | 'preferences'
  | 'dashboard' | 'hr' | 'activity' | 'org';

// ─── HR MODULE (Phase 1) ──────────────────────────────────────────────────────
export interface Employee {
  id: string;
  userId?: string;            // links back to User.id when the employee has app access
  name: string;
  email: string;
  phone: string;
  jobTitle: string;
  department: string;
  roleId: RoleId;
  supervisorId?: string;
  employmentType: 'full_time' | 'contract' | 'temporary';
  status: 'active' | 'on_leave' | 'suspended' | 'terminated';
  hireDate: string;
  siteLocation: string;
  avatar: string;
  createdAt: string;
}

// Designations are a managed lookup of job titles, separate from RoleId
// (which drives RBAC permissions). HR/admin/field_supervisor can propose one;
// it stays 'pending' until a higher manager (approveDesignations permission —
// admin by default) approves or rejects it. Only 'approved' designations are
// offered as Job Title choices when adding/editing an employee.
export type DesignationStatus = 'pending' | 'approved' | 'rejected';

export interface Designation {
  id: string;
  title: string;
  department?: string;
  level?: number;            // org hierarchy level, 1 = most senior, for future sorting
  description?: string;
  status: DesignationStatus;
  createdBy: string;         // User.id who proposed it
  createdAt: string;
  approvedBy?: string;       // User.id of the higher manager who decided
  approvedAt?: string;
  rejectionReason?: string;
}

// ─── COST BASELINE / EVM (cloud-only — Estimate → Baseline → EVM workflow) ──
// A baseline is a LOCKED snapshot of the manpower cost estimate, taken on
// contract win (v1, 'initial') or on an approved scope/cost change
// ('rebaseline', v2+, reason mandatory). EVM's Budget At Completion (BAC)
// should come from the active baseline, not the live/editable estimate
// totals — otherwise editing an estimate after work has started silently
// rewrites the budget you're being measured against.
export type BaselineType = 'initial' | 'rebaseline';

export interface BaselineManpowerLine {
  employeeId: string | null;
  designation: string;
  dailyRate: number;
  teamOutputM2: number;
  numberOfWorkers: number;
  totalCost: number;
  notes?: string | null;
}

export interface CostBaseline {
  baselineId: string;
  baselineVersion: number;
  baselineType: BaselineType;
  reason: string | null;
  totalBaselineCost: number;
  createdAt: string;
  manpower: BaselineManpowerLine[];
}

export interface BaselineHistoryEntry {
  baselineId: string;
  baselineVersion: number;
  baselineType: BaselineType;
  reason: string | null;
  totalBaselineCost: number;
  manpowerLineCount: number;
  isActive: boolean;
  createdAt: string;
  createdByName: string | null;
}

export interface ProjectEvmSnapshot {
  baselineId: string;
  baselineVersion: number;
  asOfDate: string;
  bac: number;
  pv: number | null;
  ev: number;
  ac: number;
  cv: number;
  sv: number | null;
  cpi: number | null;
  spi: number | null;
  eac: number;
  percentComplete: number;
  lastProgressDate: string | null;
}

export interface TeamRecord {
  id: string;

  name: string;                 // e.g. "Blast & Paint Crew A"
  disciplineArea: 'painting' | 'insulation' | 'scaffolding' | 'qa' | 'hse' | 'mixed';
  supervisorId: string;         // Employee.id of field_supervisor
  memberIds: string[];          // Employee.id[]
  projectMeta?: string;         // optional link to a ProjectMeta.id
  createdAt: string;
}

export type LeaveType = 'annual' | 'sick' | 'compassionate' | 'unpaid' | 'other';
export type LeaveStatus = 'pending' | 'approved' | 'rejected' | 'cancelled';

export interface LeaveRequest {
  id: string;
  employeeId: string;
  leaveType: LeaveType;
  startDate: string;
  endDate: string;
  daysRequested: number;
  reason: string;
  status: LeaveStatus;
  requestedAt: string;
  decidedBy?: string;           // Employee.id / User.id of approver
  decidedAt?: string;
  decisionNotes?: string;
}

export type CertificationStatus = 'valid' | 'expiring_soon' | 'expired';

export type CertificationCategory = 'NACE' | 'NDT' | 'welding' | 'rigging' | 'ISO' | 'HSE' | 'other';

export interface Certification {
  id: string;
  employeeId: string | null;    // null = this row is a REQUIREMENT TEMPLATE, not an employee's actual cert
  name: string;                 // e.g. "NACE CIP Level 2", "IRATA Rope Access L1"
  category: CertificationCategory;
  issuingBody: string;
  certificateNumber: string;
  issueDate: string;
  expiryDate: string | null;    // null = does not expire
  fileUrl?: string;             // Supabase storage URL to scanned cert
  status: CertificationStatus;  // derived, but cached for quick filtering
  requiredForRoles?: RoleId[];  // only set on requirement-template rows (employeeId === null)
}

// ─── NOTIFICATIONS (Phase 2.1) ─────────────────────────────────────────────────
export type NotificationSeverity = 'info' | 'warning' | 'critical';

export interface AppNotification {
  id: string;
  userId: string;
  title: string;
  body: string;
  severity: NotificationSeverity;
  readAt: string | null;
  createdAt: string;
}

export type AuditAction = 'create' | 'update' | 'delete' | 'status_change' | 'baseline_change' | 'import' | 'export' | 'sign_off' | 'approve' | 'reject' | 'login';

export interface AuditLogEntry {
  id: string;
  projectId: string | null;   // null = global/account-level event
  projectName?: string;       // denormalized for display in the "All Projects" view
  userId: string | null;
  userName: string;
  userEmail?: string;
  userRole?: string;
  action: AuditAction;
  entityType: string;         // e.g. 'painting_item', 'scaffold_scenario', 'employee'
  entityId?: string;
  entityLabel?: string;       // human-readable label at time of event
  module: string;             // tab/module the action happened in
  oldValue?: unknown;
  newValue?: unknown;
  metadata?: Record<string, unknown>;
  createdAt: string;
}

export type SignOffType = 'daily_progress' | 'quality_inspection' | 'safety_checklist' | 'material_receipt' | 'timesheet';

export interface DigitalSignOff {
  id: string;
  type: SignOffType;
  referenceId?: string;         // e.g. DailyProgressLog.id it attests to
  title: string;
  description: string;
  signedByEmployeeId: string;
  signedByName: string;
  signedByRole: RoleId;
  signatureHash: string;        // client-side signature/attestation hash, not a legal e-signature
  countersignedByEmployeeId?: string;
  countersignedAt?: string;
  status: 'submitted' | 'countersigned' | 'flagged';
  createdAt: string;
}

// ─── USAGE LOGGING (Supabase usage_events) ────────────────────────────────────
export interface UsageEvent {
  id?: string;
  userId: string;
  userName: string;
  userEmail: string;
  userRole: RoleId;
  projectId?: string;
  eventType: string;            // e.g. 'login', 'tab_view', 'export_pdf', 'leave_request_submitted'
  eventMetadata?: Record<string, unknown>;
  createdAt?: string;
}

// ─── APP STATE ────────────────────────────────────────────────────────────────
export interface AppState {
  currentUser: User | null; activeTab: TabId;
  project: ProjectData; snapshots: Snapshot[];
  projectLibrary: ProjectMeta[]; company: CompanyProfile;
  roles: Record<RoleId, Role>; users: User[];
  whatIf: WhatIfConfig; showWelcome: boolean;
  hasUnsavedSession: boolean; sessionBackup: ProjectData | null;
  sidebarOpen: boolean;
  // Progress / EVM
  progressLogs: DailyProgressLog[];
  productionTargets: ProductionTarget[];
  fieldNotes: FieldNote[];
  // HR module (Phase 1)
  employees: Employee[];
  teams: TeamRecord[];
  leaveRequests: LeaveRequest[];
  certifications: Certification[];
  signOffs: DigitalSignOff[];
  notifications: AppNotification[];
  designations: Designation[];
  betaOnboardingDismissed: boolean;
}

export interface ProjectEVM {
  projectId: string;
  budgetAtCompletion: number;
  totalPlannedArea: number;
  targetDailyProduction: number;
  productionTargets: ProductionTarget[];
  evmHistory: EVMSnapshot[];
  lastCalculated: string;
}
