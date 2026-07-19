import type {
  Role, RoleId, User, CompanyProfile, PaintingSystem,
  InsulationSpec, ProjectData, PermissionKey,
  Employee, TeamRecord, LeaveRequest, Certification, DigitalSignOff, AppNotification,
  Designation, DailyProgressLog, ProductionTarget,
} from '../types';
import { ALL_SCOPES } from '../types';
import { buildDefaultScaffoldScenario } from './scaffoldDefaults';

// ─── TWO DATA PROFILES ────────────────────────────────────────────────────────
// SAMPLE  (DEFAULT_*): a fully-populated, fictitious demo dataset spanning
//         every tab — Painting, Insulation, Resources, Additional, Summary,
//         Progress/EVM, and HR (employees/designations/teams/leave/certs/
//         sign-offs). Loaded via loadSampleProject(). Per the Beta Terms
//         §4, all names/emails/companies here are invented — any
//         resemblance to real people or organizations is coincidental.
// BLANK   (BLANK_*): a genuinely empty org — no pre-populated designations,
//         employees, teams, leave, certifications, or sign-offs — so a new
//         tester/company starts with a clean slate and defines their own.
//         Keeps exactly one bootstrap Admin profile so local/demo-mode
//         sign-in (pick-a-profile) still has something to select. This is
//         what a fresh install now starts with — see store/index.ts.

// ─── PERMISSION FACTORY ───────────────────────────────────────────────────────
const p = (overrides: Partial<Record<PermissionKey, boolean>>): Record<PermissionKey, boolean> => ({
  editCalculations: false, editPricesOnly: false, applyMarkup: false,
  manageTeam: false, viewProjectLibrary: false, editProjectLibrary: false,
  viewMaterialCosts: false, prominentMaterialCosts: false,
  exportPDF: false, exportJSON: false, defineScope: false, viewScope: false,
  useWhatIfSliders: false, viewSnapshots: false, manageSnapshots: false,
  viewInvoice: false, editCompanyProfile: false, viewMarketBenchmark: false,
  viewTeam: false, addRemoveUsers: false, logDailyProgress: false,
  viewEVM: false, editProductionTargets: false, dropFieldNotes: false,
  viewWonQuotation: false, importExcel: false,
  // HR / cloud platform (Phase 1)
  manageHR: false, viewHR: false, requestLeave: false, approveLeave: false,
  manageCertifications: false, signOff: false, reviewSignOffs: false,
  manageInventory: false, manageQualityChecks: false, manageRisk: false,
  viewDashboard: false, manageDesignations: false, approveDesignations: false,
  viewAuditLog: false, exportAuditLog: false,
  ...overrides,
});

// ─── DEFAULT ROLES ────────────────────────────────────────────────────────────
export const DEFAULT_ROLES: Record<RoleId, Role> = {
  admin: {
    id: 'admin', label: 'Admin / PM', description: 'Full access. Creates users, assigns roles, views won quotations and EVM.', color: 'blue',
    permissions: p({ editCalculations:true, editPricesOnly:true, applyMarkup:true, manageTeam:true, viewProjectLibrary:true, editProjectLibrary:true, viewMaterialCosts:true, exportPDF:true, exportJSON:true, defineScope:true, viewScope:true, useWhatIfSliders:true, viewSnapshots:true, manageSnapshots:true, viewInvoice:true, editCompanyProfile:true, viewMarketBenchmark:true, viewTeam:true, addRemoveUsers:true, logDailyProgress:true, viewEVM:true, editProductionTargets:true, dropFieldNotes:true, viewWonQuotation:true, importExcel:true,
      manageHR:true, viewHR:true, requestLeave:true, approveLeave:true, manageCertifications:true, signOff:true, reviewSignOffs:true, manageInventory:true, manageQualityChecks:true, manageRisk:true, viewDashboard:true,
      manageDesignations:true, approveDesignations:true, viewAuditLog:true, exportAuditLog:true }),
  },
  senior_estimator: {
    id: 'senior_estimator', label: 'Senior Estimator', description: 'Full calculation + painting system access. Sets production targets.', color: 'teal',
    permissions: p({ editCalculations:true, editPricesOnly:true, manageTeam:false, viewProjectLibrary:true, editProjectLibrary:true, viewMaterialCosts:true, exportPDF:true, exportJSON:true, defineScope:true, viewScope:true, useWhatIfSliders:true, viewSnapshots:true, manageSnapshots:true, viewInvoice:true, viewMarketBenchmark:true, viewTeam:true, viewEVM:true, editProductionTargets:true, importExcel:true, viewAuditLog:true, exportAuditLog:true }),
  },
  estimator: {
    id: 'estimator', label: 'Estimator', description: 'Full calculation access. Can set production targets.', color: 'teal',
    permissions: p({ editCalculations:true, editPricesOnly:true, viewProjectLibrary:true, editProjectLibrary:false, viewMaterialCosts:true, exportPDF:true, exportJSON:true, defineScope:true, viewScope:true, useWhatIfSliders:true, viewSnapshots:true, viewInvoice:true, viewMarketBenchmark:true, viewEVM:true, editProductionTargets:true, importExcel:true }),
  },
  accountant: {
    id: 'accountant', label: 'Accountant', description: 'Read-only on raw inputs. Applies markup, tax, contingency. Generates final quote PDF.', color: 'purple',
    permissions: p({ applyMarkup:true, viewProjectLibrary:true, viewMaterialCosts:true, prominentMaterialCosts:true, exportPDF:true, exportJSON:true, viewScope:true, useWhatIfSliders:true, viewSnapshots:true, viewInvoice:true, viewMarketBenchmark:true, viewEVM:true, viewWonQuotation:true }),
  },
  procurement: {
    id: 'procurement', label: 'Procurement', description: 'Edits material prices only. Prominent cost view.', color: 'indigo',
    permissions: p({ editPricesOnly:true, viewProjectLibrary:true, viewMaterialCosts:true, prominentMaterialCosts:true, exportPDF:true, exportJSON:true, viewScope:true, useWhatIfSliders:true, viewSnapshots:true, viewInvoice:true, viewMarketBenchmark:true }),
  },
  hse: {
    id: 'hse', label: 'HSE Officer', description: 'Read-only scope and safety view. Views EVM.', color: 'green',
    permissions: p({ viewProjectLibrary:true, viewMaterialCosts:true, viewScope:true, viewSnapshots:true, viewEVM:true }),
  },
  viewer: {
    id: 'viewer', label: 'Viewer', description: 'Read-only access to all content.', color: 'gray',
    permissions: p({ viewProjectLibrary:true, viewMaterialCosts:true, viewScope:true, viewSnapshots:true }),
  },
  field_tracker: {
    id: 'field_tracker', label: 'Field Tracker', description: 'Logs daily site progress. Views EVM dashboard. Receives PM field notes.', color: 'orange',
    permissions: p({ viewScope:true, viewSnapshots:true, logDailyProgress:true, viewEVM:true, requestLeave:true, signOff:true }),
  },
  // ─── New roles (Phase 1) ────────────────────────────────────────────────────
  field_operator: {
    id: 'field_operator', label: 'Field Operator', description: 'Front-line crew member. Logs progress, signs off daily work, requests leave.', color: 'amber',
    permissions: p({ viewScope:true, logDailyProgress:true, viewEVM:false, requestLeave:true, signOff:true, viewHR:false }),
  },
  field_supervisor: {
    id: 'field_supervisor', label: 'Field Supervisor', description: 'Manages a crew. Approves leave, countersigns sign-offs, views EVM and HR.', color: 'orange',
    permissions: p({ viewScope:true, viewSnapshots:true, logDailyProgress:true, viewEVM:true, editProductionTargets:true, dropFieldNotes:true, requestLeave:true, approveLeave:true, signOff:true, reviewSignOffs:true, viewHR:true, manageTeam:true, viewTeam:true, viewDashboard:true,
      manageDesignations:true, viewAuditLog:true }),
  },
  quality_inspector: {
    id: 'quality_inspector', label: 'Quality Inspector', description: 'Runs QA checklists and inspections. Reviews and countersigns quality sign-offs.', color: 'cyan',
    permissions: p({ viewScope:true, viewSnapshots:true, viewEVM:true, requestLeave:true, signOff:true, reviewSignOffs:true, manageQualityChecks:true, manageCertifications:true, viewHR:true, viewDashboard:true, viewAuditLog:true }),
  },
  risk_manager: {
    id: 'risk_manager', label: 'Risk Manager', description: 'Owns the risk register and HSE incident tracking. Manages certifications and reviews sign-offs.', color: 'red',
    permissions: p({ viewScope:true, viewSnapshots:true, viewEVM:true, requestLeave:true, reviewSignOffs:true, manageRisk:true, manageCertifications:true, viewHR:true, viewDashboard:true, exportPDF:true, viewAuditLog:true, exportAuditLog:true }),
  },
  inventory_manager: {
    id: 'inventory_manager', label: 'Inventory Manager', description: 'Manages material stock, receipts and consumption. Prominent cost view.', color: 'lime',
    permissions: p({ viewProjectLibrary:true, viewMaterialCosts:true, prominentMaterialCosts:true, requestLeave:true, signOff:true, manageInventory:true, viewDashboard:true, exportJSON:true }),
  },
};

// ─── DEFAULT USERS ────────────────────────────────────────────────────────────
export const DEFAULT_USERS: User[] = [
  { id:'u1', name:'Val Okonkwo',    email:'val@demo-scopgard.test',      roleId:'admin',            avatar:'VO', isActive:true, joinedAt:'2023-01-01' },
  { id:'u2', name:'Chidi Nwosu',    email:'chidi@demo-scopgard.test',    roleId:'senior_estimator', avatar:'CN', isActive:true, joinedAt:'2023-02-15' },
  { id:'u3', name:'Emeka Eze',      email:'emeka@demo-scopgard.test',    roleId:'estimator',        avatar:'EE', isActive:true, joinedAt:'2023-03-10' },
  { id:'u4', name:'Emma Adeyemi',   email:'emma@demo-scopgard.test',     roleId:'accountant',       avatar:'EA', isActive:true, joinedAt:'2023-04-01' },
  { id:'u5', name:'Ken Tamuno',     email:'ken@demo-scopgard.test',      roleId:'hse',              avatar:'KT', isActive:true, joinedAt:'2023-05-20' },
  { id:'u6', name:'Philemon Dike',  email:'philemon@demo-scopgard.test', roleId:'viewer',           avatar:'PD', isActive:true, joinedAt:'2023-06-01' },
  { id:'u7', name:'Tunde Adeyemi',  email:'tunde@demo-scopgard.test',    roleId:'field_tracker',    avatar:'TA', isActive:true, joinedAt:'2023-07-01' },
  { id:'u8', name:'Ibrahim Musa',   email:'ibrahim@demo-scopgard.test',  roleId:'field_supervisor', avatar:'IM', isActive:true, joinedAt:'2023-08-01' },
  { id:'u9', name:'Grace Bassey',   email:'grace@demo-scopgard.test',    roleId:'field_operator',   avatar:'GB', isActive:true, joinedAt:'2023-09-01' },
  { id:'u10', name:'Segun Alade',   email:'segun@demo-scopgard.test',    roleId:'quality_inspector',avatar:'SA', isActive:true, joinedAt:'2023-10-01' },
  { id:'u11', name:'Ada Chukwu',    email:'ada@demo-scopgard.test',      roleId:'risk_manager',     avatar:'AC', isActive:true, joinedAt:'2023-11-01' },
  { id:'u12', name:'Bola Ogunleye', email:'bola@demo-scopgard.test',     roleId:'inventory_manager',avatar:'BO', isActive:true, joinedAt:'2023-12-01' },
];

// ─── HR MODULE SAMPLE DATA (Phase 1) ──────────────────────────────────────────
export const DEFAULT_EMPLOYEES: Employee[] = [
  { id:'e1', userId:'u1', name:'Val Okonkwo', email:'val@demo-scopgard.test', phone:'+234 803 000 0001', jobTitle:'Project Manager', department:'Management', roleId:'admin', employmentType:'full_time', status:'active', hireDate:'2023-01-01', siteLocation:'Port Harcourt HQ', avatar:'VO', createdAt:'2023-01-01' },
  { id:'e2', userId:'u8', name:'Ibrahim Musa', email:'ibrahim@demo-scopgard.test', phone:'+234 803 000 0008', jobTitle:'Field Supervisor', department:'Field Operations', roleId:'field_supervisor', employmentType:'full_time', status:'active', hireDate:'2023-08-01', siteLocation:'Bonny Terminal', avatar:'IM', createdAt:'2023-08-01' },
  { id:'e3', userId:'u9', name:'Grace Bassey', email:'grace@demo-scopgard.test', phone:'+234 803 000 0009', jobTitle:'Field Operator', department:'Field Operations', roleId:'field_operator', supervisorId:'e2', employmentType:'contract', status:'active', hireDate:'2023-09-01', siteLocation:'Bonny Terminal', avatar:'GB', createdAt:'2023-09-01' },
  { id:'e4', userId:'u10', name:'Segun Alade', email:'segun@demo-scopgard.test', phone:'+234 803 000 0010', jobTitle:'Quality Inspector', department:'QA/QC', roleId:'quality_inspector', employmentType:'full_time', status:'active', hireDate:'2023-10-01', siteLocation:'Bonny Terminal', avatar:'SA', createdAt:'2023-10-01' },
  { id:'e5', userId:'u11', name:'Ada Chukwu', email:'ada@demo-scopgard.test', phone:'+234 803 000 0011', jobTitle:'Risk Manager', department:'HSE', roleId:'risk_manager', employmentType:'full_time', status:'active', hireDate:'2023-11-01', siteLocation:'Port Harcourt HQ', avatar:'AC', createdAt:'2023-11-01' },
  { id:'e6', userId:'u12', name:'Bola Ogunleye', email:'bola@demo-scopgard.test', phone:'+234 803 000 0012', jobTitle:'Inventory Manager', department:'Procurement', roleId:'inventory_manager', employmentType:'full_time', status:'on_leave', hireDate:'2023-12-01', siteLocation:'Port Harcourt HQ', avatar:'BO', createdAt:'2023-12-01' },
];

export const DEFAULT_TEAMS: TeamRecord[] = [
  { id:'t1', name:'Blast & Paint Crew A', disciplineArea:'painting', supervisorId:'e2', memberIds:['e3'], createdAt:'2023-09-01' },
];

export const DEFAULT_LEAVE_REQUESTS: LeaveRequest[] = [
  { id:'l1', employeeId:'e6', leaveType:'annual', startDate:'2026-07-01', endDate:'2026-07-10', daysRequested:8, reason:'Annual leave', status:'approved', requestedAt:'2026-06-15T09:00:00Z', decidedBy:'e1', decidedAt:'2026-06-16T10:00:00Z' },
  { id:'l2', employeeId:'e3', leaveType:'sick', startDate:'2026-07-08', endDate:'2026-07-09', daysRequested:2, reason:'Medical', status:'pending', requestedAt:'2026-07-03T08:30:00Z' },
];

export const DEFAULT_CERTIFICATIONS: Certification[] = [
  { id:'c1', employeeId:'e4', name:'NACE CIP Level 2', category:'NACE', issuingBody:'NACE International', certificateNumber:'NACE-2021-4471', issueDate:'2021-05-10', expiryDate:'2026-05-10', status:'expiring_soon' },
  { id:'c2', employeeId:'e3', name:'IRATA Rope Access L1', category:'rigging', issuingBody:'IRATA International', certificateNumber:'IRATA-88213', issueDate:'2024-02-01', expiryDate:'2027-02-01', status:'valid' },
  { id:'c3', employeeId:'e2', name:'NEBOSH IGC', category:'HSE', issuingBody:'NEBOSH', certificateNumber:'NEBOSH-99201', issueDate:'2020-01-15', expiryDate:'2025-01-15', status:'expired' },
  // ─── Requirement templates (employeeId = null) — define which certs are
  // mandatory for a role. The Compliance Dashboard checks every employee in
  // a role against the templates that list that role in requiredForRoles.
  { id:'req1', employeeId:null, name:'NACE CIP Level 2', category:'NACE', issuingBody:'NACE International', certificateNumber:'', issueDate:'', expiryDate:null, status:'valid', requiredForRoles:['quality_inspector'] },
  { id:'req2', employeeId:null, name:'NEBOSH IGC', category:'HSE', issuingBody:'NEBOSH', certificateNumber:'', issueDate:'', expiryDate:null, status:'valid', requiredForRoles:['field_supervisor','risk_manager'] },
  { id:'req3', employeeId:null, name:'IRATA Rope Access L1', category:'rigging', issuingBody:'IRATA International', certificateNumber:'', issueDate:'', expiryDate:null, status:'valid', requiredForRoles:['field_operator'] },
];

// ─── DESIGNATIONS (job titles, managed + approval workflow) ───────────────────
export const DEFAULT_DESIGNATIONS: Designation[] = [
  { id:'d1', title:'Project Manager',    department:'Management',       level:1, status:'approved', createdBy:'u1', createdAt:'2023-01-01', approvedBy:'u1', approvedAt:'2023-01-01' },
  { id:'d2', title:'Field Supervisor',   department:'Field Operations', level:2, status:'approved', createdBy:'u1', createdAt:'2023-01-01', approvedBy:'u1', approvedAt:'2023-01-01' },
  { id:'d3', title:'Field Operator',     department:'Field Operations', level:4, status:'approved', createdBy:'u1', createdAt:'2023-01-01', approvedBy:'u1', approvedAt:'2023-01-01' },
  { id:'d4', title:'Quality Inspector',  department:'QA/QC',            level:3, status:'approved', createdBy:'u1', createdAt:'2023-01-01', approvedBy:'u1', approvedAt:'2023-01-01' },
  { id:'d5', title:'Risk Manager',       department:'HSE',              level:2, status:'approved', createdBy:'u1', createdAt:'2023-01-01', approvedBy:'u1', approvedAt:'2023-01-01' },
  { id:'d6', title:'Inventory Manager',  department:'Procurement',      level:3, status:'approved', createdBy:'u1', createdAt:'2023-01-01', approvedBy:'u1', approvedAt:'2023-01-01' },
  // Sample of a supervisor-proposed designation awaiting admin sign-off — shows
  // the approval workflow in the demo without needing a second account.
  { id:'d7', title:'Senior Blasting Technician', department:'Field Operations', level:3, status:'pending', createdBy:'u8', createdAt:'2026-07-05T09:00:00Z' },
];

export const DEFAULT_NOTIFICATIONS: AppNotification[] = [];

export const DEFAULT_SIGN_OFFS: DigitalSignOff[] = [
  { id:'s1', type:'daily_progress', title:'Blast & Paint Crew A — Daily Progress', description:'120 m² blasted, 95 m² primer applied.', signedByEmployeeId:'e3', signedByName:'Grace Bassey', signedByRole:'field_operator', signatureHash:'sig_demo_0001', status:'countersigned', countersignedByEmployeeId:'e2', countersignedAt:'2026-07-02T17:00:00Z', createdAt:'2026-07-02T16:30:00Z' },
];

// ─── DEFAULT COMPANY ──────────────────────────────────────────────────────────
export const DEFAULT_COMPANY: CompanyProfile = {
  name:'Avescor Limited', tagline:'Corrosion Engineering & Asset Integrity Solutions',
  address:'14 Aba Road, Port Harcourt, Rivers State, Nigeria',
  phone:'+234 803 000 0000', email:'info@avescor.com.ng',
  website:'www.avescor.com.ng', rcNumber:'RC 1234567', logo:null,
  bankName:'First Bank of Nigeria PLC', accountName:'Avescor Limited',
  accountNumber:'3012345678',
  paymentTerms:'50% mobilisation on award · 40% at midpoint · 10% on completion',
};

// ─── DEFAULT PAINTING SYSTEMS ─────────────────────────────────────────────────
export const DEFAULT_PAINTING_SYSTEMS: PaintingSystem[] = [
  {
    id:'ps1', name:'C3 Standard — Zinc/Epoxy/PU', description:'3-coat system for C3 onshore environment',
    surface:'Carbon Steel', environment:'C3', isTemplate:true, createdAt: new Date().toISOString(),
    layers: [
      { id:'pl1', layerType:'primer', customLabel:'', paintName:'Zinc Phosphate Epoxy Primer', costPerLitre:4800, dftMicrons:75, tsr:7.2, lossFactor:20, thinnerRatioPct:10, costPerLitreTinner:1200, abrasive:{ enabled:true, type:'steel_grit', customType:'', rateM2PerKg:5.5, costPerKg:320 } },
      { id:'pl2', layerType:'midcoat', customLabel:'', paintName:'High-Build Epoxy Midcoat', costPerLitre:5200, dftMicrons:100, tsr:6.0, lossFactor:15, thinnerRatioPct:8, costPerLitreTinner:1200, abrasive:{ enabled:false, type:'steel_grit', customType:'', rateM2PerKg:0, costPerKg:0 } },
      { id:'pl3', layerType:'topcoat', customLabel:'', paintName:'Aliphatic Polyurethane Topcoat', costPerLitre:6800, dftMicrons:65, tsr:8.5, lossFactor:18, thinnerRatioPct:10, costPerLitreTinner:1400, abrasive:{ enabled:false, type:'steel_grit', customType:'', rateM2PerKg:0, costPerKg:0 } },
    ],
  },
  {
    id:'ps2', name:'C5-M Marine — IOZ/Epoxy MIO/PU', description:'High performance marine & offshore',
    surface:'Carbon Steel', environment:'C5-M', isTemplate:true, createdAt: new Date().toISOString(),
    layers: [
      { id:'pl4', layerType:'primer', customLabel:'', paintName:'Inorganic Zinc Silicate', costPerLitre:9200, dftMicrons:75, tsr:5.8, lossFactor:25, thinnerRatioPct:5, costPerLitreTinner:1500, abrasive:{ enabled:true, type:'garnet', customType:'', rateM2PerKg:6.0, costPerKg:280 } },
      { id:'pl5', layerType:'midcoat', customLabel:'', paintName:'Epoxy MIO', costPerLitre:6500, dftMicrons:125, tsr:5.2, lossFactor:20, thinnerRatioPct:10, costPerLitreTinner:1200, abrasive:{ enabled:false, type:'steel_grit', customType:'', rateM2PerKg:0, costPerKg:0 } },
      { id:'pl6', layerType:'topcoat', customLabel:'', paintName:'Aliphatic PU Topcoat', costPerLitre:8500, dftMicrons:65, tsr:7.0, lossFactor:20, thinnerRatioPct:12, costPerLitreTinner:1400, abrasive:{ enabled:false, type:'steel_grit', customType:'', rateM2PerKg:0, costPerKg:0 } },
    ],
  },
  {
    id:'ps3', name:'Im2 Immersion — Glass Flake Epoxy', description:'Tank lining, immersion service',
    surface:'Carbon Steel', environment:'Im2', isTemplate:true, createdAt: new Date().toISOString(),
    layers: [
      { id:'pl7', layerType:'primer', customLabel:'', paintName:'Amine-Cured Epoxy Primer', costPerLitre:7200, dftMicrons:100, tsr:4.8, lossFactor:15, thinnerRatioPct:5, costPerLitreTinner:1200, abrasive:{ enabled:true, type:'steel_grit', customType:'', rateM2PerKg:4.5, costPerKg:380 } },
      { id:'pl8', layerType:'midcoat', customLabel:'', paintName:'Glass Flake Epoxy', costPerLitre:11500, dftMicrons:200, tsr:3.5, lossFactor:10, thinnerRatioPct:5, costPerLitreTinner:1200, abrasive:{ enabled:false, type:'steel_grit', customType:'', rateM2PerKg:0, costPerKg:0 } },
      { id:'pl9', layerType:'topcoat', customLabel:'Seal Coat', paintName:'Glass Flake Epoxy Seal', costPerLitre:11500, dftMicrons:200, tsr:3.5, lossFactor:10, thinnerRatioPct:5, costPerLitreTinner:1200, abrasive:{ enabled:false, type:'steel_grit', customType:'', rateM2PerKg:0, costPerKg:0 } },
    ],
  },
  {
    id:'ps4', name:'HT High-Temp — Silicone/Ceramic', description:'High temperature pipework, >400°C',
    surface:'Carbon Steel', environment:'HT', isTemplate:true, createdAt: new Date().toISOString(),
    layers: [
      { id:'pl10', layerType:'primer', customLabel:'', paintName:'Silicone Aluminium Primer', costPerLitre:9800, dftMicrons:30, tsr:9.5, lossFactor:20, thinnerRatioPct:10, costPerLitreTinner:1500, abrasive:{ enabled:true, type:'aluminium_oxide', customType:'', rateM2PerKg:7.0, costPerKg:420 } },
      { id:'pl11', layerType:'topcoat', customLabel:'', paintName:'Silicone Ceramic', costPerLitre:12500, dftMicrons:60, tsr:8.0, lossFactor:20, thinnerRatioPct:10, costPerLitreTinner:1500, abrasive:{ enabled:false, type:'steel_grit', customType:'', rateM2PerKg:0, costPerKg:0 } },
    ],
  },
];

// ─── DEFAULT INSULATION SPECS ─────────────────────────────────────────────────
export const DEFAULT_INSULATION_SPECS: InsulationSpec[] = [
  { id:'is1', name:'CaSi Hot — 75mm',     insulationMaterial:'Calcium Silicate', jacketing:'Aluminium 0.9mm', thickness:75,  materialCostPerM2:8500,  labourCostPerM2:3200, convectionLayerEnabled:false, convectionLayerCostPerM2:0, sealantCostPerM2:280, minTemp:120, maxTemp:650,  isTemplate:true },
  { id:'is2', name:'CaSi Hot — 100mm',    insulationMaterial:'Calcium Silicate', jacketing:'Aluminium 1.2mm', thickness:100, materialCostPerM2:10500, labourCostPerM2:3800, convectionLayerEnabled:false, convectionLayerCostPerM2:0, sealantCostPerM2:320, minTemp:120, maxTemp:650,  isTemplate:true },
  { id:'is3', name:'PIR Cold — 75mm',     insulationMaterial:'PIR Foam',         jacketing:'SS 304 0.6mm',    thickness:75,  materialCostPerM2:11000, labourCostPerM2:4000, convectionLayerEnabled:true,  convectionLayerCostPerM2:650, sealantCostPerM2:450, minTemp:-200,maxTemp:120,  isTemplate:true },
  { id:'is4', name:'PIR Cold — 100mm',    insulationMaterial:'PIR Foam',         jacketing:'SS 304 0.6mm',    thickness:100, materialCostPerM2:13500, labourCostPerM2:4500, convectionLayerEnabled:true,  convectionLayerCostPerM2:650, sealantCostPerM2:500, minTemp:-200,maxTemp:120,  isTemplate:true },
  { id:'is5', name:'MW Acoustic — 50mm',  insulationMaterial:'Mineral Wool',     jacketing:'Galvanised Steel',thickness:50,  materialCostPerM2:5200,  labourCostPerM2:2500, convectionLayerEnabled:false, convectionLayerCostPerM2:0, sealantCostPerM2:200, minTemp:-20, maxTemp:300,  isTemplate:true },
  { id:'is6', name:'Aerogel Blanket 25mm',insulationMaterial:'Aerogel',          jacketing:'SS 316 0.6mm',    thickness:25,  materialCostPerM2:28000, labourCostPerM2:5000, convectionLayerEnabled:false, convectionLayerCostPerM2:0, sealantCostPerM2:380, minTemp:-200,maxTemp:650,  isTemplate:true },
];

// ─── SAMPLE PROJECT ───────────────────────────────────────────────────────────
const now = () => new Date().toISOString();

export function buildSampleProject(): ProjectData {
  const ts = now();
  return {
    meta: {
      id:'proj-001', name:'Bonny Terminal Tank Farm Rehabilitation',
      clientName:'Meridian Energy Terminals (Demo Client)', projectNumber:'AVC-2024-001',
      location:'Bonny Island, Rivers State', currency:'NGN', usdRate:1580,
      createdAt:ts, updatedAt:ts, createdBy:'u1', status:'draft',
    },
    setup: {
      name:'Bonny Terminal Tank Farm Rehabilitation',
      clientName:'Meridian Energy Terminals (Demo Client)', projectNumber:'AVC-2024-001',
      location:'Bonny Island, Rivers State', startDate:'2024-03-01', endDate:'2024-09-30',
      engineer:'Chidi Nwosu', status:'draft', currency:'NGN', currencySymbol:'₦', usdRate:1580,
      overheadPercent:12, profitPercent:15, contingencyPercent:5,
      wastagePercent:15, vatPercent:7.5, vatEnabled:false,
      rateViewMode:'per_area',
    },
    scopes:[
      { id:'sc1', tab:'painting',   name:'External Tank Shell',      description:'12 storage tanks external',    areaQtyRef:'~4,200 m²',   included:true,  color:'blue',   createdAt:ts, estimatedDailyProductionRate:65 },
      { id:'sc2', tab:'painting',   name:'Internal Tank Lining',     description:'Glass flake epoxy lining',     areaQtyRef:'~2,800 m²',   included:true,  color:'teal',   createdAt:ts, estimatedDailyProductionRate:45 },
      { id:'sc3', tab:'painting',   name:'Structural Steelwork',     description:'Pipe racks, walkways',         areaQtyRef:'~1,100 m²',   included:true,  color:'purple', createdAt:ts, estimatedDailyProductionRate:80 },
      { id:'sc4', tab:'insulation', name:'Hot Service Piping',       description:'Process lines >120°C',         areaQtyRef:'~650 m²',     included:true,  color:'orange', createdAt:ts, estimatedDailyProductionRate:25 },
      { id:'sc5', tab:'insulation', name:'Cold Service Vessels',     description:'LPG vessels PIR foam',         areaQtyRef:'~420 m²',     included:true,  color:'blue',   createdAt:ts, estimatedDailyProductionRate:20 },
      { id:'sc6', tab:'resources',  name:'Blasting & Painting Crew', description:'Blast + coat application',    areaQtyRef:'30 personnel', included:true,  color:'teal',   createdAt:ts },
      { id:'sc7', tab:'resources',  name:'Insulation Crew',          description:'Insulation installation',     areaQtyRef:'12 personnel', included:true,  color:'green',  createdAt:ts },
      { id:'sc8', tab:'additional', name:'Scaffolding & Access',     description:'Erection & dismantling',      areaQtyRef:'Lump sum',    included:true,  color:'amber',  createdAt:ts },
    ],
    paintingItems:[
      { id:'p1', scopeId:'sc1', description:'Tank T-01 to T-06 External', surfaceArea:2100, paintingSystemId:'ps2', wastagePercent:15, labourRate:650, blastStandard:'Sa 2.5', notes:'ISO 8501-1' },
      { id:'p2', scopeId:'sc1', description:'Tank T-07 to T-12 External', surfaceArea:2100, paintingSystemId:'ps2', wastagePercent:15, labourRate:650, blastStandard:'Sa 2.5', notes:'' },
      { id:'p3', scopeId:'sc2', description:'Internal Lining All Tanks',  surfaceArea:2800, paintingSystemId:'ps3', wastagePercent:10, labourRate:900, blastStandard:'Sa 3.0', notes:'Glass flake' },
      { id:'p4', scopeId:'sc3', description:'Pipe Rack Structural Steel', surfaceArea:780,  paintingSystemId:'ps1', wastagePercent:15, labourRate:580, blastStandard:'Sa 2.5', notes:'' },
      { id:'p5', scopeId:'sc3', description:'Walkways & Stairways',       surfaceArea:320,  paintingSystemId:'ps1', wastagePercent:15, labourRate:580, blastStandard:'Sa 2.5', notes:'' },
    ],
    pipeItems:[
      { id:'pi1', tag:'P-001', nominalBore:'4"',  outerDiameter:114.3, length:45,  quantity:1, schedule:'Std', material:'Carbon Steel' },
      { id:'pi2', tag:'P-002', nominalBore:'6"',  outerDiameter:168.3, length:80,  quantity:2, schedule:'Std', material:'Carbon Steel' },
      { id:'pi3', tag:'P-003', nominalBore:'8"',  outerDiameter:219.1, length:60,  quantity:1, schedule:'XS',  material:'Carbon Steel' },
      { id:'pi4', tag:'P-004', nominalBore:'10"', outerDiameter:273.0, length:120, quantity:1, schedule:'Std', material:'Carbon Steel' },
      { id:'pi5', tag:'P-005', nominalBore:'12"', outerDiameter:323.9, length:95,  quantity:2, schedule:'Std', material:'Carbon Steel' },
    ],
    paintingSystems: DEFAULT_PAINTING_SYSTEMS,
    insulationSpecs: DEFAULT_INSULATION_SPECS,
    insulationItems:[
      { id:'i1', scopeId:'sc4', description:'Process Piping 6" Hot',  itemType:'pipe',   surfaceArea:380, thickness:75,  insulationMaterial:'calcium_silicate', customMaterial:'', materialCostPerM2:8500,  jacketing:'Aluminium 0.9mm', convectionLayerEnabled:false, convectionLayerCostPerM2:0,   claddingSheetCost:8500, claddingSheetCoverage:2.5, bandingSpacingMm:450, bandingCostPerMetre:850, boltWasherQty:4, boltWasherUnitCost:120, sealantCostPerM2:280, labourCostPerM2:3200, operatingTemp:180, notes:'180°C service' },
      { id:'i2', scopeId:'sc4', description:'Process Piping 8" Hot',  itemType:'pipe',   surfaceArea:270, thickness:75,  insulationMaterial:'calcium_silicate', customMaterial:'', materialCostPerM2:8500,  jacketing:'Aluminium 0.9mm', convectionLayerEnabled:false, convectionLayerCostPerM2:0,   claddingSheetCost:8500, claddingSheetCoverage:2.5, bandingSpacingMm:450, bandingCostPerMetre:850, boltWasherQty:4, boltWasherUnitCost:120, sealantCostPerM2:280, labourCostPerM2:3400, operatingTemp:180, notes:'' },
      { id:'i3', scopeId:'sc5', description:'LPG Vessel V-101',       itemType:'vessel', surfaceArea:280, thickness:100, insulationMaterial:'pu_foam',           customMaterial:'', materialCostPerM2:11000, jacketing:'SS 304 0.6mm',    convectionLayerEnabled:true,  convectionLayerCostPerM2:650, claddingSheetCost:12000,claddingSheetCoverage:2.0, bandingSpacingMm:600, bandingCostPerMetre:1200,boltWasherQty:6, boltWasherUnitCost:150, sealantCostPerM2:450, labourCostPerM2:4200, operatingTemp:-20,  notes:'Cold service -20°C — vapor barrier required' },
      { id:'i4', scopeId:'sc5', description:'LPG Vessel V-102',       itemType:'vessel', surfaceArea:140, thickness:100, insulationMaterial:'pu_foam',           customMaterial:'', materialCostPerM2:11000, jacketing:'SS 304 0.6mm',    convectionLayerEnabled:true,  convectionLayerCostPerM2:650, claddingSheetCost:12000,claddingSheetCoverage:2.0, bandingSpacingMm:600, bandingCostPerMetre:1200,boltWasherQty:6, boltWasherUnitCost:150, sealantCostPerM2:450, labourCostPerM2:4200, operatingTemp:-20,  notes:'' },
    ],
    resourceTeams:[
      { id:'rt1', scopeIds:[ALL_SCOPES], name:'Blasting & Painting Crew', discipline:'painting',   description:'Blast + coat crew' },
      { id:'rt2', scopeIds:[ALL_SCOPES], name:'Insulation & Jacketing',   discipline:'insulation', description:'Insulation crew' },
    ],
    teamMembers:[
      { id:'tm1', teamId:'rt1', role:'Blasting Operator',   trade:'Blaster',   count:4, dailyRate:18000, durationDays:45 },
      { id:'tm2', teamId:'rt1', role:'Painter (Spray)',     trade:'Painter',   count:6, dailyRate:16000, durationDays:60 },
      { id:'tm3', teamId:'rt1', role:'Scaffolder',          trade:'Scaffolder',count:8, dailyRate:15000, durationDays:70 },
      { id:'tm4', teamId:'rt1', role:'Painting Supervisor', trade:'Supervisor',count:2, dailyRate:35000, durationDays:75 },
      { id:'tm5', teamId:'rt2', role:'Insulation Fitter',   trade:'Fitter',    count:6, dailyRate:17000, durationDays:35 },
      { id:'tm6', teamId:'rt2', role:'Jacketer',            trade:'Fitter',    count:4, dailyRate:15000, durationDays:35 },
    ],
    equipment:[
      { id:'eq1', teamId:'rt1', name:'Air Compressor 375 CFM', category:'Compressor', count:2, dailyRate:45000,  durationDays:45 },
      { id:'eq2', teamId:'rt1', name:'Blast Pot',              category:'Blasting',   count:2, dailyRate:18000,  durationDays:45 },
      { id:'eq3', teamId:'rt1', name:'Airless Spray Unit',     category:'Painting',   count:3, dailyRate:22000,  durationDays:60 },
      { id:'eq4', teamId:'rt1', name:'Scaffolding Hire',       category:'Scaffold',   count:1, dailyRate:850000, durationDays:70 },
      { id:'eq5', teamId:'rt2', name:'Band Saw & Hand Tools',  category:'Tools',      count:1, dailyRate:8500,   durationDays:35 },
    ],
    consumables:[],
    additionalScopes:[
      { id:'as1', name:'Scaffolding & Access', description:'Erection, hire & dismantling', included:true, color:'amber', items:[
        { id:'asi1', description:'Scaffold Erection & Dismantling', quantity:1,   unit:'Lot',  unitRate:4500000, notes:'' },
        { id:'asi2', description:'Scaffold Hire (per week)',        quantity:10,  unit:'Week', unitRate:350000,  notes:'10-week hire' },
        { id:'asi3', description:'Safety Nets & Debris Netting',   quantity:1200,unit:'m²',   unitRate:850,     notes:'' },
      ]},
      { id:'as2', name:'Surface Prep Materials', description:'Abrasives, solvents, consumables', included:true, color:'blue', items:[
        { id:'asi4', description:'Steel Grit G25 Abrasive', quantity:24,  unit:'Tonne', unitRate:185000, notes:'' },
        { id:'asi5', description:'Solvent / Thinner',       quantity:400, unit:'Litre', unitRate:2800,   notes:'' },
      ]},
    ],
    overheadPercent:12, profitPercent:15, contingencyPercent:5,
    wastagePercent:15, vatPercent:7.5, vatEnabled:false,
    scaffoldScenarios:[
      { id:'sf1', createdAt:ts, ...buildDefaultScaffoldScenario('ringlock'),
        name:'Tank Farm Access — Ringlock', description:'Perimeter access scaffold for blasting & painting crews',
        dimensions:{ length:64, height:9, width:1.2 }, configuration:'double_sided',
        siteConditions:{ windZone:'normal', groundType:'firm_paved' }, notes:'Shared with painting scope sc1/sc2' },
    ],
  };
}

export function buildBlankProject(): ProjectData {
  const ts = now();
  return {
    meta:{ id:`proj-${Date.now()}`, name:'New Project', clientName:'', projectNumber:'', location:'', currency:'USD', usdRate:1580, createdAt:ts, updatedAt:ts, createdBy:'', status:'draft' },
    setup:{ name:'New Project', clientName:'', projectNumber:'', location:'', startDate:'', endDate:'', engineer:'', status:'draft', currency:'USD', currencySymbol:'$', usdRate:1580, overheadPercent:12, profitPercent:15, contingencyPercent:5, wastagePercent:15, vatPercent:7.5, vatEnabled:false, rateViewMode:'per_area' },
    scopes:[], paintingItems:[], pipeItems:[],
    paintingSystems:DEFAULT_PAINTING_SYSTEMS, insulationSpecs:DEFAULT_INSULATION_SPECS,
    insulationItems:[], resourceTeams:[], teamMembers:[], equipment:[], consumables:[],
    additionalScopes:[], scaffoldScenarios:[],
    overheadPercent:12, profitPercent:15, contingencyPercent:5, wastagePercent:15, vatPercent:7.5, vatEnabled:false,
  };
}

// ─── SAMPLE PROGRESS / EVM DATA ────────────────────────────────────────────────
// Gives the Progress tab (daily logs + production targets + EVM dashboard)
// something to show immediately when the sample dataset is loaded, rather
// than starting empty even though every other tab has data.
export const DEFAULT_PRODUCTION_TARGETS: ProductionTarget[] = [
  { discipline:'painting',   targetDailyProduction:65, totalScopeArea:5200, startDate:'2024-03-01', plannedEndDate:'2024-08-15' },
  { discipline:'insulation', targetDailyProduction:22, totalScopeArea:1070, startDate:'2024-04-01', plannedEndDate:'2024-08-31' },
];

export const DEFAULT_PROGRESS_LOGS: DailyProgressLog[] = [
  { id:'dpl1', projectId:'proj-001', logDate:'2024-03-10', loggedBy:'u7', loggedByName:'Tunde Adeyemi', discipline:'blasting',   squareMetersCompleted:180, hoursWorked:8, labourCount:8,  siteNotes:'Blasting T-01 external, Sa 2.5 achieved.', weatherCondition:'clear',  createdAt:'2024-03-10T17:00:00Z' },
  { id:'dpl2', projectId:'proj-001', logDate:'2024-03-24', loggedBy:'u7', loggedByName:'Tunde Adeyemi', discipline:'painting',   squareMetersCompleted:210, hoursWorked:8, labourCount:6,  siteNotes:'Primer coat T-01, T-02.', weatherCondition:'cloudy', createdAt:'2024-03-24T17:00:00Z' },
  { id:'dpl3', projectId:'proj-001', logDate:'2024-04-07', loggedBy:'u7', loggedByName:'Tunde Adeyemi', discipline:'painting',   squareMetersCompleted:245, hoursWorked:9, labourCount:6,  siteNotes:'Midcoat progressing, on schedule.', weatherCondition:'clear', createdAt:'2024-04-07T17:00:00Z' },
  { id:'dpl4', projectId:'proj-001', logDate:'2024-04-21', loggedBy:'u9', loggedByName:'Grace Bassey',  discipline:'insulation', squareMetersCompleted:65,  hoursWorked:8, labourCount:6,  siteNotes:'Hot service piping insulation started.', weatherCondition:'clear', createdAt:'2024-04-21T17:00:00Z' },
  { id:'dpl5', projectId:'proj-001', logDate:'2024-05-05', loggedBy:'u7', loggedByName:'Tunde Adeyemi', discipline:'painting',   squareMetersCompleted:190, hoursWorked:7, labourCount:6,  siteNotes:'Rain delay in the afternoon, reduced output.', weatherCondition:'rain', createdAt:'2024-05-05T17:00:00Z' },
  { id:'dpl6', projectId:'proj-001', logDate:'2024-05-19', loggedBy:'u9', loggedByName:'Grace Bassey',  discipline:'insulation', squareMetersCompleted:58,  hoursWorked:8, labourCount:6,  siteNotes:'Cold service vessel V-101 jacketing.', weatherCondition:'clear', createdAt:'2024-05-19T17:00:00Z' },
  { id:'dpl7', projectId:'proj-001', logDate:'2024-06-02', loggedBy:'u7', loggedByName:'Tunde Adeyemi', discipline:'painting',   squareMetersCompleted:230, hoursWorked:8, labourCount:6,  siteNotes:'Topcoat T-01 to T-04 complete.', weatherCondition:'clear', createdAt:'2024-06-02T17:00:00Z' },
];

// ─── BLANK ORG DATA (fresh install / "start with nothing") ───────────────────
// Exactly one bootstrap Admin so local/demo-mode sign-in (pick-a-profile)
// still has a profile to select. Everything else starts empty.
export const BLANK_USERS: User[] = [
  { id:'u-admin', name:'Admin', email:'', roleId:'admin', avatar:'A', isActive:true, joinedAt: now() },
];
export const BLANK_EMPLOYEES: Employee[] = [];
export const BLANK_TEAMS: TeamRecord[] = [];
export const BLANK_LEAVE_REQUESTS: LeaveRequest[] = [];
export const BLANK_CERTIFICATIONS: Certification[] = [];
export const BLANK_SIGN_OFFS: DigitalSignOff[] = [];
export const BLANK_DESIGNATIONS: Designation[] = [];
