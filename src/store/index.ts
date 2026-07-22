import { create } from 'zustand';
import { persist } from 'zustand/middleware';
import type {
  AppState, User, TabId, RoleId, PermissionKey,
  ScopeItem, PaintingItem, PipeItem, InsulationItem, ResourceTeam,
  TeamMember, Equipment, ConsumableResource, AdditionalScope, AdditionalScopeItem,
  WhatIfConfig, ProjectMeta, PaintingSystem, PaintingLayer,
  InsulationSpec, ProjectSetup, DisciplineId,
  DailyProgressLog, ProductionTarget, FieldNote, TabTemplate,
  Employee, TeamRecord, LeaveRequest, Certification, DigitalSignOff, AppNotification, Designation,
  ScaffoldScenario, AuditLogEntry, AuditAction,
} from '../types';
import {
  DEFAULT_ROLES, DEFAULT_USERS, DEFAULT_COMPANY, buildSampleProject, buildBlankProject,
  DEFAULT_EMPLOYEES, DEFAULT_TEAMS, DEFAULT_LEAVE_REQUESTS, DEFAULT_CERTIFICATIONS, DEFAULT_SIGN_OFFS,
  DEFAULT_NOTIFICATIONS, DEFAULT_DESIGNATIONS, DEFAULT_PROGRESS_LOGS, DEFAULT_PRODUCTION_TARGETS,
  BLANK_USERS, BLANK_EMPLOYEES, BLANK_TEAMS, BLANK_LEAVE_REQUESTS, BLANK_CERTIFICATIONS,
  BLANK_SIGN_OFFS, BLANK_DESIGNATIONS,
} from '../data/defaults';
import { CURRENT_TERMS_VERSION, CURRENT_PRIVACY_VERSION } from '../data/legalVersions';
import { acceptTermsCloud, hasAcceptedTermsCloud } from '../lib/supabase/termsService';
import { computeProjectNotifications } from '../utils/projectNotifications';
import { logAuditEventCloud, pullAuditLogs, type AuditLogFilters } from '../lib/supabase/auditLogService';
import { isIndexedDBAvailable } from '../lib/db/schema';
import { runMigrationIfNeeded } from '../lib/db/migration';
import {
  listProjects, getProject, saveProject as savePersistedProject,
  deleteProject as deletePersistedProject, duplicateProject as duplicatePersistedProject,
} from '../lib/persistence/projectService';
import {
  listSnapshots, createManualSnapshot, restoreSnapshot as restorePersistedSnapshot,
  deleteSnapshot as deletePersistedSnapshot,
} from '../lib/persistence/snapshotService';
import { logUsageEvent } from '../lib/supabase/usageLogger';
import { isCloudConfigured } from '../lib/supabase/client';
import { signOutCloud } from '../lib/supabase/authService';
import { pullNotifications, markNotificationReadCloud, markAllNotificationsReadCloud } from '../lib/supabase/notificationService';
import { computeDemoNotifications } from '../utils/complianceEngine';
import {
  pushProjectToCloud, pullCloudProjectSummaries, pullCloudProject, deleteCloudProject,
  pushSnapshotToCloud, pullCloudSnapshots, deleteCloudSnapshot, getCloudProjectUpdatedAt,
} from '../lib/supabase/projectCloudService';
import {
  upsertEmployee, deleteEmployeeCloud, upsertTeam, upsertLeaveRequest,
  upsertCertification, insertSignOff, countersignSignOffCloud,
  pullEmployees, pullTeams, pullLeaveRequests, pullCertifications, pullSignOffs,
  upsertDesignation, deleteDesignationCloud, pullDesignations,
} from '../lib/supabase/hrService';

const uid  = () => Math.random().toString(36).slice(2, 10);
const now  = () => new Date().toISOString();

// Combines whatever notifications already exist (HR/cloud-sourced, ids not
// starting with 'proj-') with a freshly-computed set of project-derived
// notifications (ids starting with 'proj-'), preserving `readAt` for any
// project notification whose id is unchanged across the recompute — so
// dismissing one doesn't un-dismiss itself a moment later.
function mergeProjectNotifications(existing: AppNotification[], freshProject: AppNotification[]): AppNotification[] {
  const nonProject = existing.filter(n => !n.id.startsWith('proj-'));
  const prevProjectById = new Map(existing.filter(n => n.id.startsWith('proj-')).map(n => [n.id, n]));
  const mergedProject = freshProject.map(n => prevProjectById.has(n.id) ? { ...n, readAt: prevProjectById.get(n.id)!.readAt } : n);
  return [...mergedProject, ...nonProject];
}

const DEFAULT_WHATIF: WhatIfConfig = {
  labourMultiplier:1, materialMultiplier:1, overheadMultiplier:1
};

interface Store extends AppState {
  // Auth
  login: (userId: string) => void;
  loginCloud: (user: User) => void;
  logout: () => void;
  can: (perm: PermissionKey) => boolean;
  isCloudMode: () => boolean;
  // Navigation
  setTab: (tab: TabId) => void;
  // Getting Started wizard (popup sequence: Setup -> Define Scope -> Assign
  // Team -> Manpower & Resources). Not persisted — always closed on reload.
  gettingStartedOpen: boolean;
  gettingStartedStep: number; // 0-3
  openGettingStarted: (atStep?: number) => void;
  closeGettingStarted: () => void;
  setGettingStartedStep: (step: number) => void;
  // Whether the top step-progress bar (WorkflowChrome) is shown. Persisted —
  // a user's "hide this" choice should stick across sessions.
  progressBarVisible: boolean;
  toggleProgressBarVisible: () => void;
  // Project
  updateMeta: (meta: Partial<ProjectMeta>) => void;
  updateSetup: (setup: Partial<ProjectSetup>) => void;
  updateMarkup: (overhead?: number, profit?: number, contingency?: number) => void;
  updateVAT: (vatPercent: number, vatEnabled: boolean) => void;
  updateWastage: (wastagePercent: number) => void;
  newProject: (blank?: boolean) => void;
  loadSampleProject: () => void;
  loadBlankProject: () => void;
  // Per-tab Reset / Save Template
  tabTemplates: TabTemplate[];
  resetTab: (tab: TabId) => void;
  saveTabTemplate: (tab: TabId, label: string) => void;
  loadTabTemplate: (id: string) => void;
  deleteTabTemplate: (id: string) => void;
  // Scopes
  addScope: (scope: Omit<ScopeItem,'id'|'createdAt'>) => void;
  updateScope: (id: string, updates: Partial<ScopeItem>) => void;
  deleteScope: (id: string) => void;
  toggleScope: (id: string) => void;
  // Painting items
  addPaintingItem: (item: Omit<PaintingItem,'id'>) => void;
  updatePaintingItem: (id: string, updates: Partial<PaintingItem>) => void;
  deletePaintingItem: (id: string) => void;
  // Pipe items
  addPipeItem: (item: Omit<PipeItem,'id'>) => void;
  updatePipeItem: (id: string, updates: Partial<PipeItem>) => void;
  deletePipeItem: (id: string) => void;
  // Painting systems (layers)
  addPaintingSystem: (sys: Omit<PaintingSystem,'id'|'createdAt'>) => void;
  updatePaintingSystem: (id: string, updates: Partial<PaintingSystem>) => void;
  deletePaintingSystem: (id: string) => void;
  addLayer: (systemId: string, layer: Omit<PaintingLayer,'id'>) => void;
  updateLayer: (systemId: string, layerId: string, updates: Partial<PaintingLayer>) => void;
  deleteLayer: (systemId: string, layerId: string) => void;
  reorderLayers: (systemId: string, layers: PaintingLayer[]) => void;
  // Insulation
  addInsulationItem: (item: Omit<InsulationItem,'id'>) => void;
  updateInsulationItem: (id: string, updates: Partial<InsulationItem>) => void;
  deleteInsulationItem: (id: string) => void;
  addInsulationSpec: (spec: Omit<InsulationSpec,'id'>) => void;
  updateInsulationSpec: (id: string, updates: Partial<InsulationSpec>) => void;
  deleteInsulationSpec: (id: string) => void;
  // Resources
  addResourceTeam: (team: Omit<ResourceTeam,'id'>) => void;
  updateResourceTeam: (id: string, updates: Partial<ResourceTeam>) => void;
  deleteResourceTeam: (id: string) => void;
  addTeamMember: (member: Omit<TeamMember,'id'>) => void;
  updateTeamMember: (id: string, updates: Partial<TeamMember>) => void;
  deleteTeamMember: (id: string) => void;
  addEquipment: (eq: Omit<Equipment,'id'>) => void;
  updateEquipment: (id: string, updates: Partial<Equipment>) => void;
  deleteEquipment: (id: string) => void;
  addConsumable: (c: Omit<ConsumableResource,'id'>) => void;
  updateConsumable: (id: string, updates: Partial<ConsumableResource>) => void;
  deleteConsumable: (id: string) => void;
  // Additional scopes
  addAdditionalScope: (scope: Omit<AdditionalScope,'id'>) => void;
  updateAdditionalScope: (id: string, updates: Partial<AdditionalScope>) => void;
  deleteAdditionalScope: (id: string) => void;
  toggleAdditionalScope: (id: string) => void;
  addAdditionalScopeItem: (scopeId: string, item: Omit<AdditionalScopeItem,'id'>) => void;
  updateAdditionalScopeItem: (scopeId: string, itemId: string, u: Partial<AdditionalScopeItem>) => void;
  // Scaffold scenarios
  addScaffoldScenario: (scenario: Omit<ScaffoldScenario,'id'|'createdAt'>) => void;
  updateScaffoldScenario: (id: string, updates: Partial<ScaffoldScenario>) => void;
  deleteScaffoldScenario: (id: string) => void;
  duplicateScaffoldScenario: (id: string) => void;
  deleteAdditionalScopeItem: (scopeId: string, itemId: string) => void;
  // Snapshots — now durably backed by IndexedDB (was localStorage-only before)
  takeSnapshot: (label: string) => Promise<void>;
  restoreSnapshot: (id: string) => Promise<void>;
  deleteSnapshot: (id: string) => Promise<void>;
  refreshSnapshots: () => Promise<void>;
  // Library — now actually persists full project data (previously only saved project.meta)
  saveProjectToLibrary: (force?: boolean) => Promise<void>;
  loadProjectFromLibrary: (id: string) => Promise<void>;
  deleteProjectFromLibrary: (id: string) => Promise<void>;
  duplicateProjectInLibrary: (id: string, newName?: string) => Promise<void>;
  refreshLibrary: () => Promise<void>;
  librarySearchQuery: string;
  libraryStatusFilter: string;
  setLibrarySearchQuery: (q: string) => void;
  setLibraryStatusFilter: (status: string) => void;
  // Conflict detection on save — tracks the cloud `updated_at` this session
  // last loaded/saved from, so a stale save (someone else changed the cloud
  // copy since we opened it) can warn instead of silently overwriting.
  projectSyncBaseline: string | null;
  projectSaveConflict: { cloudUpdatedAt: string; localUpdatedAt: string } | null;
  dismissProjectSaveConflict: () => void;
  // Persistence bootstrap — call once on app mount
  storageAvailable: boolean;
  storageError: string | null;
  setStorageError: (msg: string | null) => void;
  bootstrapPersistence: () => Promise<void>;
  hydrateHRFromCloud: () => Promise<void>;
  hrHydrating: boolean;
  hrSyncError: string | null;
  setHrSyncError: (msg: string | null) => void;
  // Company
  updateCompany: (updates: Partial<AppState['company']>) => void;
  // Roles & users
  updateRolePermission: (roleId: RoleId, perm: PermissionKey, value: boolean) => void;
  updateRoleLabel: (roleId: RoleId, label: string, description: string) => void;
  addUser: (user: Omit<User,'id'|'joinedAt'>) => void;
  updateUser: (id: string, updates: Partial<User>) => void;
  removeUser: (id: string) => void;
  changeUserRole: (userId: string, roleId: RoleId) => void;
  // What-if
  updateWhatIf: (updates: Partial<WhatIfConfig>) => void;
  resetWhatIf: () => void;
  // Progress / EVM
  progressLogs: DailyProgressLog[];
  productionTargets: ProductionTarget[];
  fieldNotes: FieldNote[];
  addProgressLog: (log: Omit<DailyProgressLog,'id'|'createdAt'>) => void;
  updateProgressLog: (id: string, updates: Partial<DailyProgressLog>) => void;
  deleteProgressLog: (id: string) => void;
  setProductionTarget: (target: ProductionTarget) => void;
  removeProductionTarget: (discipline: string) => void;
  addFieldNote: (note: Omit<FieldNote,'id'|'createdAt'>) => void;
  resolveFieldNote: (id: string) => void;
  deleteFieldNote: (id: string) => void;
  // Session / UI
  dismissSessionRecovery: () => void;
  recoverSession: () => void;
  toggleSidebar: () => void;
  dismissWelcome: () => void;

  // HR module (Phase 1)
  employees: Employee[];
  teams: TeamRecord[];
  leaveRequests: LeaveRequest[];
  certifications: Certification[];
  signOffs: DigitalSignOff[];
  addEmployee: (e: Omit<Employee,'id'|'createdAt'>) => void;
  updateEmployee: (id: string, updates: Partial<Employee>) => void;
  removeEmployee: (id: string) => void;
  addTeamRecord: (t: Omit<TeamRecord,'id'|'createdAt'>) => void;
  updateTeamRecord: (id: string, updates: Partial<TeamRecord>) => void;
  deleteTeamRecord: (id: string) => void;
  submitLeaveRequest: (l: Omit<LeaveRequest,'id'|'requestedAt'|'status'>) => void;
  decideLeaveRequest: (id: string, status: 'approved'|'rejected', decidedBy: string, notes?: string) => void;
  addCertification: (c: Omit<Certification,'id'|'status'> & { status?: Certification['status'] }) => void;
  updateCertification: (id: string, updates: Partial<Certification>) => void;
  deleteCertification: (id: string) => void;
  submitSignOff: (s: Omit<DigitalSignOff,'id'|'createdAt'|'status'|'signatureHash'>) => void;
  countersignSignOff: (id: string, employeeId: string) => void;
  logEvent: (eventType: string, metadata?: Record<string, unknown>, projectIdOverride?: string) => void;

  // Designations (job titles) — propose/approve/reject workflow
  designations: Designation[];
  proposeDesignation: (d: Pick<Designation,'title'|'department'|'level'|'description'>) => void;
  decideDesignation: (id: string, status: 'approved'|'rejected', rejectionReason?: string) => void;
  deleteDesignation: (id: string) => void;

  // Beta onboarding checklist
  betaOnboardingDismissed: boolean;
  dismissBetaOnboarding: () => void;

  // Terms & Privacy acceptance gate (Beta requirement — see src/legal/)
  termsAcceptedVersion: string | null;
  termsAcceptedAt: string | null;
  privacyAcceptedVersion: string | null;
  privacyAcceptedAt: string | null;
  legalCheckPending: boolean;
  hasAcceptedCurrentLegal: () => boolean;
  acceptLegalDocs: () => Promise<void>;
  syncLegalAcceptanceFromCloud: () => Promise<void>;


  // Notifications (Phase 2.1)
  notifications: AppNotification[];
  refreshNotifications: () => Promise<void>;
  markNotificationRead: (id: string) => void;
  markAllNotificationsRead: () => void;
  refreshProjectNotifications: () => void;

  // Audit Log / Activity Trail
  auditLogs: AuditLogEntry[];
  logAuditEvent: (entry: {
    action: AuditAction; entityType: string; entityId?: string; entityLabel?: string; module: string;
    oldValue?: unknown; newValue?: unknown; metadata?: Record<string, unknown>;
  }) => void;
  fetchCloudAuditLogs: (filters: AuditLogFilters) => Promise<AuditLogEntry[] | null>;
}

export const useStore = create<Store>()(
  persist(
    (set, get) => ({
      currentUser:null, activeTab:'summary' as TabId,
      project:buildBlankProject(), snapshots:[], projectLibrary:[],
      tabTemplates:[],
      librarySearchQuery:'', libraryStatusFilter:'all',
      projectSyncBaseline: null, projectSaveConflict: null,
      storageAvailable:true, storageError:null, hrSyncError:null, hrHydrating:false,
      // A fresh install starts empty at the org level — no pre-populated
      // designations, employees, or team records — so a new tester/company
      // isn't handed someone else's fictional org chart to work around.
      // `users` keeps a single bootstrap Admin profile so local/demo-mode
      // sign-in (which works by picking a profile) has something to click.
      // Use "Load Sample Data" (loadSampleProject) to populate the full
      // demo dataset instead, for exploring/testing every tab.
      company:DEFAULT_COMPANY, roles:DEFAULT_ROLES, users:BLANK_USERS,
      whatIf:DEFAULT_WHATIF, showWelcome:true,
      hasUnsavedSession:false, sessionBackup:null, sidebarOpen:false,
      progressLogs:[], productionTargets:[], fieldNotes:[],
      employees:BLANK_EMPLOYEES, teams:BLANK_TEAMS,
      leaveRequests:BLANK_LEAVE_REQUESTS, certifications:BLANK_CERTIFICATIONS,
      signOffs:BLANK_SIGN_OFFS, notifications:DEFAULT_NOTIFICATIONS, auditLogs:[],
      designations:BLANK_DESIGNATIONS, betaOnboardingDismissed:false,
      termsAcceptedVersion:null, termsAcceptedAt:null,
      privacyAcceptedVersion:null, privacyAcceptedAt:null, legalCheckPending:false,

      // Auth
      login: (userId) => {
        const user = get().users.find(u=>u.id===userId) ?? null;
        set({ currentUser: user });
        if (user) logUsageEvent(user, 'login', get().project.meta.id, { mode: 'demo' });
      },
      // Called once a Supabase auth session + profiles row resolves (see App.tsx bootstrap).
      loginCloud: (user) => {
        set(s => ({
          currentUser: user,
          users: s.users.some(u=>u.id===user.id) ? s.users.map(u=>u.id===user.id?user:u) : [...s.users, user],
        }));
        logUsageEvent(user, 'login', get().project.meta.id, { mode: 'cloud' });
        // A fresh sign-in should refresh HR data + the project library
        // immediately rather than waiting for the next full page load —
        // both were gated behind an authenticated session existing (see
        // hydrateHRFromCloud()'s comment), so bootstrapPersistence()'s
        // earlier, pre-login call to refreshLibrary() only ever loaded
        // local projects.
        void get().hydrateHRFromCloud();
        void get().refreshLibrary();
        // Check server-side whether this account already accepted the
        // current Terms/Privacy versions (covers a returning user on a
        // fresh browser whose local storage doesn't have it recorded).
        void get().syncLegalAcceptanceFromCloud();
      },
      logout: () => {
        const user = get().currentUser;
        if (user) logUsageEvent(user, 'logout', get().project.meta.id);
        if (isCloudConfigured()) void signOutCloud();
        set({ currentUser:null });
      },
      can: (perm) => {
        const { currentUser, roles } = get();
        if (!currentUser) return false;
        return roles[currentUser.roleId]?.permissions[perm] ?? false;
      },
      isCloudMode: () => isCloudConfigured(),
      logEvent: (eventType, metadata, projectIdOverride) => {
        const { currentUser, project } = get();
        // Collaborator management can happen from the Project Dashboard for a
        // project that isn't the one currently loaded in the editor — pass an
        // explicit projectIdOverride there rather than logging against
        // whatever project happens to be open in this session.
        void logUsageEvent(currentUser, eventType, projectIdOverride ?? project.meta.id, metadata);
      },

      // Navigation
      setTab: (tab) => {
        set({ activeTab:tab });
        const { currentUser, project } = get();
        void logUsageEvent(currentUser, 'tab_view', project.meta.id, { tab });
      },

      gettingStartedOpen: false,
      gettingStartedStep: 0,
      openGettingStarted: (atStep = 0) => set({ gettingStartedOpen: true, gettingStartedStep: atStep }),
      closeGettingStarted: () => set({ gettingStartedOpen: false }),
      setGettingStartedStep: (step) => set({ gettingStartedStep: step }),

      progressBarVisible: true,
      toggleProgressBarVisible: () => set(s => ({ progressBarVisible: !s.progressBarVisible })),

      // Project meta + setup — synced both ways
      updateMeta: (meta) => set(s=>({ project:{ ...s.project, meta:{ ...s.project.meta, ...meta, updatedAt:now() } } })),
      updateSetup: (setup) => set(s=>({
        project:{
          ...s.project,
          setup:{ ...s.project.setup, ...setup },
          meta:{
            ...s.project.meta,
            name:       setup.name        ?? s.project.meta.name,
            clientName: setup.clientName  ?? s.project.meta.clientName,
            projectNumber: setup.projectNumber ?? s.project.meta.projectNumber,
            location:   setup.location    ?? s.project.meta.location,
            usdRate:    setup.usdRate     ?? s.project.meta.usdRate,
            status:     (setup.status     ?? s.project.meta.status) as any,
            updatedAt:  now(),
          },
          overheadPercent:    setup.overheadPercent    ?? s.project.overheadPercent,
          profitPercent:      setup.profitPercent      ?? s.project.profitPercent,
          contingencyPercent: setup.contingencyPercent ?? s.project.contingencyPercent,
          wastagePercent:     setup.wastagePercent     ?? s.project.wastagePercent,
          vatPercent:         setup.vatPercent         ?? s.project.vatPercent,
          vatEnabled:         setup.vatEnabled         ?? s.project.vatEnabled,
        }
      })),
      updateMarkup: (oh,pr,co) => set(s=>({ project:{ ...s.project, overheadPercent:oh??s.project.overheadPercent, profitPercent:pr??s.project.profitPercent, contingencyPercent:co??s.project.contingencyPercent } })),
      updateVAT: (v,e) => set(s=>({ project:{ ...s.project, vatPercent:v, vatEnabled:e, setup:{ ...s.project.setup, vatPercent:v, vatEnabled:e } } })),
      updateWastage: (w) => set(s=>({ project:{ ...s.project, wastagePercent:w, setup:{ ...s.project.setup, wastagePercent:w } } })),
      newProject: (blank=false) => set({ project: blank ? buildBlankProject() : buildSampleProject(), snapshots:[], activeTab:'summary', whatIf:DEFAULT_WHATIF, projectSyncBaseline: null, projectSaveConflict: null }),
      // Loads the full demo dataset — project AND org-level HR data (users,
      // employees, designations, teams, leave, certifications, sign-offs,
      // progress logs) — so every tab has something to look at for testing.
      // Fictitious data throughout, per the Beta Terms §4.
      loadSampleProject: () => set({
        project: buildSampleProject(), snapshots:[], activeTab:'summary',
        whatIf:DEFAULT_WHATIF, projectSyncBaseline: null, projectSaveConflict: null,
        users:DEFAULT_USERS, employees:DEFAULT_EMPLOYEES, teams:DEFAULT_TEAMS,
        leaveRequests:DEFAULT_LEAVE_REQUESTS, certifications:DEFAULT_CERTIFICATIONS,
        signOffs:DEFAULT_SIGN_OFFS, designations:DEFAULT_DESIGNATIONS,
        progressLogs:DEFAULT_PROGRESS_LOGS, productionTargets:DEFAULT_PRODUCTION_TARGETS,
      }),
      // Resets to a genuinely empty org — no pre-populated designations,
      // employees, teams, leave, certifications, or sign-offs. Keeps a
      // single bootstrap Admin profile so local/demo-mode sign-in still
      // has a profile to select.
      loadBlankProject: () => set({
        project: buildBlankProject(), snapshots:[], activeTab:'summary',
        whatIf:DEFAULT_WHATIF, projectSyncBaseline: null, projectSaveConflict: null,
        users:BLANK_USERS, employees:BLANK_EMPLOYEES, teams:BLANK_TEAMS,
        leaveRequests:BLANK_LEAVE_REQUESTS, certifications:BLANK_CERTIFICATIONS,
        signOffs:BLANK_SIGN_OFFS, designations:BLANK_DESIGNATIONS,
        progressLogs:[], productionTargets:[],
      }),

      resetTab: (tab) => set(s => {
        const p = s.project;
        const teamsOf = (disc: DisciplineId) => new Set(p.resourceTeams.filter(t=>t.discipline===disc).map(t=>t.id));
        switch (tab) {
          case 'painting': {
            const ids = teamsOf('painting');
            return { project:{ ...p,
              paintingItems:[], pipeItems:[],
              resourceTeams:p.resourceTeams.filter(t=>t.discipline!=='painting'),
              teamMembers:p.teamMembers.filter(m=>!ids.has(m.teamId)),
              equipment:p.equipment.filter(e=>!ids.has(e.teamId)),
              consumables:(p.consumables??[]).filter(c=>!ids.has(c.teamId)),
            }};
          }
          case 'insulation': {
            const ids = teamsOf('insulation');
            return { project:{ ...p,
              insulationItems:[],
              resourceTeams:p.resourceTeams.filter(t=>t.discipline!=='insulation'),
              teamMembers:p.teamMembers.filter(m=>!ids.has(m.teamId)),
              equipment:p.equipment.filter(e=>!ids.has(e.teamId)),
              consumables:(p.consumables??[]).filter(c=>!ids.has(c.teamId)),
            }};
          }
          case 'resources': {
            const ids = teamsOf('general');
            return { project:{ ...p,
              resourceTeams:p.resourceTeams.filter(t=>t.discipline!=='general'),
              teamMembers:p.teamMembers.filter(m=>!ids.has(m.teamId)),
              equipment:p.equipment.filter(e=>!ids.has(e.teamId)),
              consumables:(p.consumables??[]).filter(c=>!ids.has(c.teamId)),
            }};
          }
          case 'additional':
            return { project:{ ...p, additionalScopes:[] } };
          case 'scaffolding':
            return { project:{ ...p, scaffoldScenarios:[] } };
          case 'progress':
            return { progressLogs:[], productionTargets:[], fieldNotes:[] } as any;
          default:
            return {};
        }
      }),

      saveTabTemplate: (tab, label) => {
        const p = get().project;
        let data: any = {};
        if (tab === 'painting') data = { paintingItems:p.paintingItems, pipeItems:p.pipeItems };
        else if (tab === 'insulation') data = { insulationItems:p.insulationItems };
        else if (tab === 'resources') {
          const ids = new Set(p.resourceTeams.filter(t=>t.discipline==='general').map(t=>t.id));
          data = {
            resourceTeams:p.resourceTeams.filter(t=>t.discipline==='general'),
            teamMembers:p.teamMembers.filter(m=>ids.has(m.teamId)),
            equipment:p.equipment.filter(e=>ids.has(e.teamId)),
            consumables:(p.consumables??[]).filter(c=>ids.has(c.teamId)),
          };
        }
        else if (tab === 'additional') data = { additionalScopes:p.additionalScopes };
        else if (tab === 'scaffolding') data = { scaffoldScenarios:p.scaffoldScenarios };
        else return;
        set(s => ({ tabTemplates:[{ id:uid(), tab, label, createdAt:now(), data:JSON.parse(JSON.stringify(data)) }, ...s.tabTemplates] }));
      },

      loadTabTemplate: (id) => {
        const tpl = get().tabTemplates.find(t=>t.id===id);
        if (!tpl) return;
        const remapId = (oldId: string, map: Record<string,string>) => map[oldId] ?? oldId;
        set(s => {
          const p = s.project;
          if (tpl.tab === 'painting') {
            const pItems = (tpl.data.paintingItems ?? []).map((it:PaintingItem) => ({ ...it, id:uid() }));
            const pipes  = (tpl.data.pipeItems ?? []).map((it:PipeItem) => ({ ...it, id:uid() }));
            return { project:{ ...p, paintingItems:[...p.paintingItems, ...pItems], pipeItems:[...p.pipeItems, ...pipes] } };
          }
          if (tpl.tab === 'insulation') {
            const iItems = (tpl.data.insulationItems ?? []).map((it:InsulationItem) => ({ ...it, id:uid() }));
            return { project:{ ...p, insulationItems:[...p.insulationItems, ...iItems] } };
          }
          if (tpl.tab === 'resources') {
            const teamMap: Record<string,string> = {};
            const newTeams = (tpl.data.resourceTeams ?? []).map((t:ResourceTeam) => { const nid=uid(); teamMap[t.id]=nid; return { ...t, id:nid }; });
            const newMembers = (tpl.data.teamMembers ?? []).map((m:TeamMember) => ({ ...m, id:uid(), teamId:remapId(m.teamId, teamMap) }));
            const newEquip = (tpl.data.equipment ?? []).map((e:Equipment) => ({ ...e, id:uid(), teamId:remapId(e.teamId, teamMap) }));
            const newCons = (tpl.data.consumables ?? []).map((c:ConsumableResource) => ({ ...c, id:uid(), teamId:remapId(c.teamId, teamMap) }));
            return { project:{ ...p,
              resourceTeams:[...p.resourceTeams, ...newTeams],
              teamMembers:[...p.teamMembers, ...newMembers],
              equipment:[...p.equipment, ...newEquip],
              consumables:[...(p.consumables??[]), ...newCons],
            }};
          }
          if (tpl.tab === 'additional') {
            const scopes = (tpl.data.additionalScopes ?? []).map((sc:AdditionalScope) => ({ ...sc, id:uid(), items:sc.items.map(it=>({ ...it, id:uid() })) }));
            return { project:{ ...p, additionalScopes:[...p.additionalScopes, ...scopes] } };
          }
          if (tpl.tab === 'scaffolding') {
            const scenarios = (tpl.data.scaffoldScenarios ?? []).map((sc:ScaffoldScenario) => ({ ...sc, id:uid(), createdAt:now() }));
            return { project:{ ...p, scaffoldScenarios:[...(p.scaffoldScenarios??[]), ...scenarios] } };
          }
          return {};
        });
      },

      deleteTabTemplate: (id) => set(s => ({ tabTemplates:s.tabTemplates.filter(t=>t.id!==id) })),

      // Scopes
      addScope: (scope) => set(s=>({ project:{ ...s.project, scopes:[...s.project.scopes,{ ...scope, id:uid(), createdAt:now() }] } })),
      updateScope: (id,u) => set(s=>({ project:{ ...s.project, scopes:s.project.scopes.map(sc=>sc.id===id?{ ...sc,...u }:sc) } })),
      deleteScope: (id) => set(s=>({ project:{ ...s.project, scopes:s.project.scopes.filter(sc=>sc.id!==id) } })),
      toggleScope: (id) => set(s=>({ project:{ ...s.project, scopes:s.project.scopes.map(sc=>sc.id===id?{ ...sc, included:!sc.included }:sc) } })),

      // Painting items
      addPaintingItem: (item) => set(s=>({ project:{ ...s.project, paintingItems:[...s.project.paintingItems,{ ...item, id:uid() }] } })),
      updatePaintingItem: (id,u) => set(s=>({ project:{ ...s.project, paintingItems:s.project.paintingItems.map(p=>p.id===id?{ ...p,...u }:p) } })),
      deletePaintingItem: (id) => set(s=>({ project:{ ...s.project, paintingItems:s.project.paintingItems.filter(p=>p.id!==id) } })),

      // Pipe items
      addPipeItem: (item) => set(s=>({ project:{ ...s.project, pipeItems:[...s.project.pipeItems,{ ...item, id:uid() }] } })),
      updatePipeItem: (id,u) => set(s=>({ project:{ ...s.project, pipeItems:s.project.pipeItems.map(p=>p.id===id?{ ...p,...u }:p) } })),
      deletePipeItem: (id) => set(s=>({ project:{ ...s.project, pipeItems:s.project.pipeItems.filter(p=>p.id!==id) } })),

      // Painting systems
      addPaintingSystem: (sys) => set(s=>({ project:{ ...s.project, paintingSystems:[...s.project.paintingSystems,{ ...sys, id:uid(), createdAt:now() }] } })),
      updatePaintingSystem: (id,u) => set(s=>({ project:{ ...s.project, paintingSystems:s.project.paintingSystems.map(ps=>ps.id===id?{ ...ps,...u }:ps) } })),
      deletePaintingSystem: (id) => set(s=>({ project:{ ...s.project, paintingSystems:s.project.paintingSystems.filter(ps=>ps.id!==id) } })),
      addLayer: (systemId,layer) => set(s=>({ project:{ ...s.project, paintingSystems:s.project.paintingSystems.map(ps=>ps.id===systemId?{ ...ps, layers:[...ps.layers,{ ...layer, id:uid() }] }:ps) } })),
      updateLayer: (systemId,layerId,u) => set(s=>({ project:{ ...s.project, paintingSystems:s.project.paintingSystems.map(ps=>ps.id===systemId?{ ...ps, layers:ps.layers.map(l=>l.id===layerId?{ ...l,...u }:l) }:ps) } })),
      deleteLayer: (systemId,layerId) => set(s=>({ project:{ ...s.project, paintingSystems:s.project.paintingSystems.map(ps=>ps.id===systemId?{ ...ps, layers:ps.layers.filter(l=>l.id!==layerId) }:ps) } })),
      reorderLayers: (systemId,layers) => set(s=>({ project:{ ...s.project, paintingSystems:s.project.paintingSystems.map(ps=>ps.id===systemId?{ ...ps, layers }:ps) } })),

      // Insulation
      addInsulationItem: (item) => set(s=>({ project:{ ...s.project, insulationItems:[...s.project.insulationItems,{ ...item, id:uid() }] } })),
      updateInsulationItem: (id,u) => set(s=>({ project:{ ...s.project, insulationItems:s.project.insulationItems.map(i=>i.id===id?{ ...i,...u }:i) } })),
      deleteInsulationItem: (id) => set(s=>({ project:{ ...s.project, insulationItems:s.project.insulationItems.filter(i=>i.id!==id) } })),
      addInsulationSpec: (spec) => set(s=>({ project:{ ...s.project, insulationSpecs:[...s.project.insulationSpecs,{ ...spec, id:uid() }] } })),
      updateInsulationSpec: (id,u) => set(s=>({ project:{ ...s.project, insulationSpecs:s.project.insulationSpecs.map(sp=>sp.id===id?{ ...sp,...u }:sp) } })),
      deleteInsulationSpec: (id) => set(s=>({ project:{ ...s.project, insulationSpecs:s.project.insulationSpecs.filter(sp=>sp.id!==id) } })),

      // Resources
      addResourceTeam: (team) => set(s=>({ project:{ ...s.project, resourceTeams:[...s.project.resourceTeams,{ ...team, id:uid() }] } })),
      updateResourceTeam: (id,u) => set(s=>({ project:{ ...s.project, resourceTeams:s.project.resourceTeams.map(t=>t.id===id?{ ...t,...u }:t) } })),
      deleteResourceTeam: (id) => set(s=>({ project:{ ...s.project, resourceTeams:s.project.resourceTeams.filter(t=>t.id!==id), teamMembers:s.project.teamMembers.filter(m=>m.teamId!==id), equipment:s.project.equipment.filter(e=>e.teamId!==id) } })),
      addTeamMember: (m) => set(s=>({ project:{ ...s.project, teamMembers:[...s.project.teamMembers,{ ...m, id:uid() }] } })),
      updateTeamMember: (id,u) => set(s=>({ project:{ ...s.project, teamMembers:s.project.teamMembers.map(m=>m.id===id?{ ...m,...u }:m) } })),
      deleteTeamMember: (id) => set(s=>({ project:{ ...s.project, teamMembers:s.project.teamMembers.filter(m=>m.id!==id) } })),
      addEquipment: (eq) => set(s=>({ project:{ ...s.project, equipment:[...s.project.equipment,{ ...eq, id:uid() }] } })),
      updateEquipment: (id,u) => set(s=>({ project:{ ...s.project, equipment:s.project.equipment.map(e=>e.id===id?{ ...e,...u }:e) } })),
      deleteEquipment: (id) => set(s=>({ project:{ ...s.project, equipment:s.project.equipment.filter(e=>e.id!==id) } })),
      addConsumable: (c) => set(s=>({ project:{ ...s.project, consumables:[...s.project.consumables,{ ...c, id:uid() }] } })),
      updateConsumable: (id,u) => set(s=>({ project:{ ...s.project, consumables:s.project.consumables.map(c=>c.id===id?{ ...c,...u }:c) } })),
      deleteConsumable: (id) => set(s=>({ project:{ ...s.project, consumables:s.project.consumables.filter(c=>c.id!==id) } })),

      // Additional scopes
      addAdditionalScope: (scope) => {
        const id = uid();
        set(s=>({ project:{ ...s.project, additionalScopes:[...s.project.additionalScopes,{ ...scope, id }] } }));
        get().logAuditEvent({ action:'create', entityType:'additional_scope', entityId:id, entityLabel:scope.name, module:'additional', newValue:scope });
      },
      updateAdditionalScope: (id,u) => set(s=>({ project:{ ...s.project, additionalScopes:s.project.additionalScopes.map(sc=>sc.id===id?{ ...sc,...u }:sc) } })),
      deleteAdditionalScope: (id) => {
        const before = get().project.additionalScopes.find(sc=>sc.id===id);
        set(s=>({ project:{ ...s.project, additionalScopes:s.project.additionalScopes.filter(sc=>sc.id!==id) } }));
        if (before) get().logAuditEvent({ action:'delete', entityType:'additional_scope', entityId:id, entityLabel:before.name, module:'additional', oldValue:before });
      },
      toggleAdditionalScope: (id) => set(s=>({ project:{ ...s.project, additionalScopes:s.project.additionalScopes.map(sc=>sc.id===id?{ ...sc, included:!sc.included }:sc) } })),
      addAdditionalScopeItem: (scopeId,item) => set(s=>({ project:{ ...s.project, additionalScopes:s.project.additionalScopes.map(sc=>sc.id===scopeId?{ ...sc, items:[...sc.items,{ ...item, id:uid() }] }:sc) } })),
      updateAdditionalScopeItem: (scopeId,itemId,u) => set(s=>({ project:{ ...s.project, additionalScopes:s.project.additionalScopes.map(sc=>sc.id===scopeId?{ ...sc, items:sc.items.map(i=>i.id===itemId?{ ...i,...u }:i) }:sc) } })),

      // Scaffold scenarios
      addScaffoldScenario: (sc) => {
        const id = uid();
        set(s=>({ project:{ ...s.project, scaffoldScenarios:[...(s.project.scaffoldScenarios??[]),{ ...sc, id, createdAt:now() }] } }));
        get().logAuditEvent({ action:'create', entityType:'scaffold_scenario', entityId:id, entityLabel:sc.name, module:'scaffolding', newValue:sc });
      },
      updateScaffoldScenario: (id,u) => set(s=>({ project:{ ...s.project, scaffoldScenarios:(s.project.scaffoldScenarios??[]).map(sc=>sc.id===id?{ ...sc,...u }:sc) } })),
      deleteScaffoldScenario: (id) => {
        const before = get().project.scaffoldScenarios?.find(sc=>sc.id===id);
        set(s=>({ project:{ ...s.project, scaffoldScenarios:(s.project.scaffoldScenarios??[]).filter(sc=>sc.id!==id) } }));
        if (before) get().logAuditEvent({ action:'delete', entityType:'scaffold_scenario', entityId:id, entityLabel:before.name, module:'scaffolding', oldValue:before });
      },
      duplicateScaffoldScenario: (id) => set(s=>{
        const src = (s.project.scaffoldScenarios??[]).find(sc=>sc.id===id);
        if (!src) return {};
        const copy: ScaffoldScenario = { ...src, id:uid(), name:`Copy of ${src.name}`, createdAt:now() };
        return { project:{ ...s.project, scaffoldScenarios:[...(s.project.scaffoldScenarios??[]), copy] } };
      }),
      deleteAdditionalScopeItem: (scopeId,itemId) => set(s=>({ project:{ ...s.project, additionalScopes:s.project.additionalScopes.map(sc=>sc.id===scopeId?{ ...sc, items:sc.items.filter(i=>i.id!==itemId) }:sc) } })),

      // Snapshots — durable version history (IndexedDB locally; also synced
      // to Supabase's project_snapshots when cloud mode is configured, so a
      // teammate on another device can see and restore the same history).
      // `snapshots` in state holds only the currently open project's history —
      // refreshed explicitly rather than kept in sync automatically, so callers
      // that need it after a project switch should call refreshSnapshots().
      takeSnapshot: async (label) => {
        const { project, currentUser } = get();
        try {
          const snapshot = await createManualSnapshot(project, label, currentUser?.name ?? 'Unknown');
          if (isCloudConfigured() && currentUser?.authUserId) {
            void pushSnapshotToCloud(snapshot, currentUser.authUserId);
          }
          await get().refreshSnapshots();
        } catch (err) {
          set({ storageError: err instanceof Error ? err.message : 'Failed to save snapshot.' });
        }
      },
      restoreSnapshot: async (id) => {
        try {
          // Restoring loads the snapshot into the editor but does NOT save it —
          // the user reviews it and explicitly saves afterward, so a bad
          // restore is always recoverable via undo-by-not-saving.
          let restored = await restorePersistedSnapshot(id);
          if (!restored && isCloudConfigured()) {
            // Not in local IndexedDB (e.g. created by a teammate on another
            // device) — fall back to the cloud copy.
            const cloudSnaps = await pullCloudSnapshots(get().project.meta.id);
            restored = cloudSnaps?.find(s => s.id === id)?.data;
          }
          if (restored) set({ project: restored });
        } catch (err) {
          set({ storageError: err instanceof Error ? err.message : 'Failed to restore snapshot.' });
        }
      },
      deleteSnapshot: async (id) => {
        await deletePersistedSnapshot(id);
        if (isCloudConfigured()) void deleteCloudSnapshot(id);
        await get().refreshSnapshots();
      },
      refreshSnapshots: async () => {
        const { project } = get();
        const local = await listSnapshots(project.meta.id);
        if (isCloudConfigured()) {
          const cloud = await pullCloudSnapshots(project.meta.id);
          if (cloud) {
            const merged = new Map(local.map(s => [s.id, s]));
            for (const s of cloud) if (!merged.has(s.id)) merged.set(s.id, s);
            set({ snapshots: [...merged.values()].sort((a, b) => new Date(b.createdAt).getTime() - new Date(a.createdAt).getTime()) });
            return;
          }
        }
        set({ snapshots: local });
      },

      // Library — now actually persists and reloads FULL project data, both
      // locally (IndexedDB, always) and to Supabase's `projects` table
      // (whenever cloud mode is configured and the current user has a real
      // auth session) — this is the piece that actually makes Scopgard a
      // cloud *collaboration* platform rather than local storage with extra
      // steps: a teammate signed in on another device sees the same project.
      saveProjectToLibrary: async (force = false) => {
        const { project, currentUser, projectSyncBaseline } = get();
        try {
          // Conflict check: if this project already has a cloud copy and it
          // was updated more recently than the version this session last
          // loaded/saved from, someone else changed it in the meantime.
          // Skip the check on `force` (user already confirmed "save anyway").
          if (!force && isCloudConfigured() && currentUser?.authUserId) {
            const cloudUpdatedAt = await getCloudProjectUpdatedAt(project.meta.id);
            if (cloudUpdatedAt && projectSyncBaseline && new Date(cloudUpdatedAt).getTime() > new Date(projectSyncBaseline).getTime()) {
              set({ projectSaveConflict: { cloudUpdatedAt, localUpdatedAt: projectSyncBaseline } });
              return;
            }
          }
          const savedAt = now();
          const savedProject = { ...project, meta: { ...project.meta, updatedAt: savedAt } };
          await savePersistedProject(savedProject, { takeSnapshot: true });
          if (isCloudConfigured() && currentUser?.authUserId) {
            void pushProjectToCloud(savedProject, currentUser.authUserId);
          }
          set({ project: savedProject, projectSyncBaseline: savedAt, projectSaveConflict: null, storageError: null });
          await get().refreshLibrary();
          await get().refreshSnapshots();
          get().logEvent('project_saved', { projectId: savedProject.meta.id, projectName: savedProject.meta.name });
        } catch (err) {
          set({ storageError: err instanceof Error ? err.message : 'Save failed — your changes are still in the editor, but were not saved to storage.' });
        }
      },
      dismissProjectSaveConflict: () => set({ projectSaveConflict: null }),
      loadProjectFromLibrary: async (id) => {
        try {
          // Cloud-first when configured: a project another teammate saved
          // may not exist in this device's local IndexedDB at all.
          let full = isCloudConfigured() ? await pullCloudProject(id) : null;
          if (!full) full = (await getProject(id)) ?? null;
          if (!full) { set({ storageError: `Project could not be found in storage.` }); return; }
          set({ project: full, activeTab:'summary', whatIf:DEFAULT_WHATIF, projectSyncBaseline: full.meta.updatedAt, projectSaveConflict: null });
          await get().refreshSnapshots();
        } catch (err) {
          set({ storageError: err instanceof Error ? err.message : 'Failed to open project.' });
        }
      },
      deleteProjectFromLibrary: async (id) => {
        await deletePersistedProject(id);
        if (isCloudConfigured()) void deleteCloudProject(id);
        await get().refreshLibrary();
      },
      duplicateProjectInLibrary: async (id, newName) => {
        const clone = await duplicatePersistedProject(id, newName);
        const { currentUser } = get();
        if (isCloudConfigured() && currentUser?.authUserId) {
          void pushProjectToCloud(clone, currentUser.authUserId);
        }
        await get().refreshLibrary();
      },
      refreshLibrary: async () => {
        const local = await listProjects();
        // Cloud pulls require an authenticated session — RLS denies every
        // one of these tables to an anonymous request anyway, so attempting
        // it pre-login was pure wasted work (a burst of guaranteed-to-fail
        // cross-origin requests on every single visit to the login screen,
        // before this guard existed — see hydrateHRFromCloud() for the full
        // story, this had the same bug).
        if (isCloudConfigured() && get().currentUser) {
          const cloud = await pullCloudProjectSummaries();
          if (cloud) {
            const merged = new Map(local.map(p => [p.id, p]));
            for (const p of cloud) {
              const existing = merged.get(p.id);
              // Prefer whichever copy was updated more recently — a project
              // saved from another device should win over a stale local copy.
              if (!existing || new Date(p.updatedAt) >= new Date(existing.updatedAt)) merged.set(p.id, p);
            }
            set({ projectLibrary: [...merged.values()].sort((a, b) => new Date(b.updatedAt).getTime() - new Date(a.updatedAt).getTime()) });
            return;
          }
        }
        set({ projectLibrary: local });
      },
      setLibrarySearchQuery: (q) => set({ librarySearchQuery: q }),
      setLibraryStatusFilter: (status) => set({ libraryStatusFilter: status }),

      setStorageError: (msg) => set({ storageError: msg }),
      setHrSyncError: (msg) => set({ hrSyncError: msg }),

      // Persistence bootstrap — run once from App.tsx on mount.
      // Migrates any pre-Phase-0 localStorage data into IndexedDB, then
      // hydrates the library list and current project's snapshot history.
      bootstrapPersistence: async () => {
        const available = await isIndexedDBAvailable();
        set({ storageAvailable: available });
        if (!available) return;

        const result = await runMigrationIfNeeded();
        if (result.migratedProject) {
          const { project } = get();
          const migrated = await getProject(project.meta.id);
          if (migrated) set({ project: migrated });
        }
        if (result.unrecoverableLibraryEntries.length > 0) {
          set({
            storageError: `${result.unrecoverableLibraryEntries.length} project(s) from your old library list ` +
              `could not be recovered (their data was never actually saved due to a bug in earlier versions): ` +
              `${result.unrecoverableLibraryEntries.join(', ')}`,
          });
        }
        await get().refreshLibrary();
        await get().refreshSnapshots();
        // NOTE: hydrateHRFromCloud() is deliberately NOT called here anymore —
        // see the comment on hydrateHRFromCloud() itself for why running any
        // cloud pull before a real session exists was a real bug, not just
        // wasted work.
      },

      // Pulls employees/teams/leave requests/certifications/sign-offs from
      // Supabase and replaces the corresponding store arrays wholesale (cloud
      // is the source of truth once configured). No-op in demo mode. Any
      // individual pull that fails (network error, RLS denial, etc.) just
      // leaves that slice of local/demo data untouched rather than crashing.
      //
      // IMPORTANT: only call this once `currentUser` is actually set. This
      // used to run unconditionally from bootstrapPersistence() on every app
      // mount — including on the login screen, before any session exists —
      // which fired 6 parallel Supabase queries that RLS was guaranteed to
      // reject every single time (every HR table requires auth.uid() to
      // resolve to a real, org-scoped user). Verified with a real headless
      // browser against the actual deployed project: under real-world
      // network conditions, a burst of 6+ simultaneous failing cross-origin
      // requests firing on *every visit to the login screen* was enough to
      // lock up the page hard enough to trigger the browser's own "Page
      // Unresponsive" dialog. It's now called explicitly right after login
      // succeeds (see App.tsx) instead of unconditionally on mount.
      hydrateHRFromCloud: async () => {
        if (!isCloudConfigured() || !get().currentUser) return;
        set({ hrHydrating: true });
        try {
          const [employees, teams, leaveRequests, certifications, signOffs, designations] = await Promise.all([
            pullEmployees(), pullTeams(), pullLeaveRequests(), pullCertifications(), pullSignOffs(), pullDesignations(),
          ]);
          const updates: Partial<AppState> = {};
          if (employees) updates.employees = employees;
          if (teams) updates.teams = teams;
          if (leaveRequests) updates.leaveRequests = leaveRequests;
          if (certifications) updates.certifications = certifications;
          if (signOffs) updates.signOffs = signOffs;
          if (designations) updates.designations = designations;
          if (Object.keys(updates).length > 0) set(updates);
        } finally {
          set({ hrHydrating: false });
        }
      },

      // Company
      updateCompany: (updates) => set(s=>({ company:{ ...s.company, ...updates } })),

      // Roles & users
      updateRolePermission: (roleId,perm,value) => set(s=>({ roles:{ ...s.roles, [roleId]:{ ...s.roles[roleId], permissions:{ ...s.roles[roleId].permissions, [perm]:value } } } })),
      updateRoleLabel: (roleId,label,description) => set(s=>({ roles:{ ...s.roles, [roleId]:{ ...s.roles[roleId], label, description } } })),
      addUser: (user) => set(s=>({ users:[...s.users,{ ...user, id:uid(), joinedAt:now() }] })),
      updateUser: (id,u) => set(s=>({ users:s.users.map(u2=>u2.id===id?{ ...u2,...u }:u2) })),
      removeUser: (id) => set(s=>({ users:s.users.filter(u=>u.id!==id) })),
      changeUserRole: (userId,roleId) => set(s=>({ users:s.users.map(u=>u.id===userId?{ ...u, roleId }:u) })),

      // What-if
      updateWhatIf: (updates) => set(s=>({ whatIf:{ ...s.whatIf, ...updates } })),
      resetWhatIf: () => set({ whatIf:DEFAULT_WHATIF }),

      // Progress / EVM
      addProgressLog: (log) => set(s=>({ progressLogs:[{ ...log, id:uid(), createdAt:now() }, ...s.progressLogs] })),
      updateProgressLog: (id,u) => set(s=>({ progressLogs:s.progressLogs.map(l=>l.id===id?{ ...l,...u }:l) })),
      deleteProgressLog: (id) => set(s=>({ progressLogs:s.progressLogs.filter(l=>l.id!==id) })),
      setProductionTarget: (target) => set(s=>({ productionTargets:[...s.productionTargets.filter(t=>t.discipline!==target.discipline), target] })),
      removeProductionTarget: (discipline) => set(s=>({ productionTargets:s.productionTargets.filter(t=>t.discipline!==discipline) })),
      addFieldNote: (note) => set(s=>({ fieldNotes:[{ ...note, id:uid(), createdAt:now() }, ...s.fieldNotes] })),
      resolveFieldNote: (id) => set(s=>({ fieldNotes:s.fieldNotes.map(n=>n.id===id?{ ...n, resolved:true, resolvedAt:now() }:n) })),
      deleteFieldNote: (id) => set(s=>({ fieldNotes:s.fieldNotes.filter(n=>n.id!==id) })),

      // Session / UI
      dismissSessionRecovery: () => set({ hasUnsavedSession:false, sessionBackup:null }),
      recoverSession: () => { const b=get().sessionBackup; if(b) set({ project:b, hasUnsavedSession:false, sessionBackup:null }); },
      toggleSidebar: () => set(s=>({ sidebarOpen:!s.sidebarOpen })),
      dismissWelcome: () => set({ showWelcome:false }),

      // ─── HR module (Phase 1) ────────────────────────────────────────────────
      // Every mutation updates local state immediately (so the UI is instant
      // and works fully offline), then awaits the matching Supabase call in
      // the background when cloud mode is configured. A rejected cloud write
      // (RLS denial, FK violation, network drop, etc.) no longer disappears
      // silently — it's surfaced via hrSyncError so the UI can show it. Local
      // state is still the source of truth for the current session; we don't
      // roll back the optimistic update on failure, since that could yank
      // in-progress work out from under the user, but the error is visible
      // so they know to retry or contact an admin.
      addEmployee: async (e) => {
        const employee: Employee = { ...e, id: uid(), createdAt: now() };
        set(s => ({ employees: [...s.employees, employee] }));
        const result = await upsertEmployee(employee);
        if (!result.ok) get().setHrSyncError(`Failed to save employee "${employee.name}" to the cloud: ${result.error}`);
        get().logEvent('hr_employee_added', { employeeId: employee.id });
      },
      updateEmployee: async (id, updates) => {
        set(s => ({ employees: s.employees.map(e => e.id === id ? { ...e, ...updates } : e) }));
        const updated = get().employees.find(e => e.id === id);
        if (updated) {
          const result = await upsertEmployee(updated);
          if (!result.ok) get().setHrSyncError(`Failed to update employee "${updated.name}" in the cloud: ${result.error}`);
        }
      },
      removeEmployee: async (id) => {
        const existing = get().employees.find(e => e.id === id);
        set(s => ({ employees: s.employees.filter(e => e.id !== id) }));
        const result = await deleteEmployeeCloud(id);
        if (!result.ok) get().setHrSyncError(`Failed to delete employee "${existing?.name ?? id}" from the cloud: ${result.error}`);
      },
      addTeamRecord: async (t) => {
        const team: TeamRecord = { ...t, id: uid(), createdAt: now() };
        set(s => ({ teams: [...s.teams, team] }));
        const result = await upsertTeam(team);
        if (!result.ok) get().setHrSyncError(`Failed to save team "${team.name}" to the cloud: ${result.error}`);
      },
      updateTeamRecord: async (id, updates) => {
        set(s => ({ teams: s.teams.map(t => t.id === id ? { ...t, ...updates } : t) }));
        const updated = get().teams.find(t => t.id === id);
        if (updated) {
          const result = await upsertTeam(updated);
          if (!result.ok) get().setHrSyncError(`Failed to update team "${updated.name}" in the cloud: ${result.error}`);
        }
      },
      deleteTeamRecord: (id) => set(s => ({ teams: s.teams.filter(t => t.id !== id) })),
      submitLeaveRequest: async (l) => {
        const request: LeaveRequest = { ...l, id: uid(), requestedAt: now(), status: 'pending' };
        set(s => ({ leaveRequests: [request, ...s.leaveRequests] }));
        const result = await upsertLeaveRequest(request);
        if (!result.ok) get().setHrSyncError(`Failed to submit leave request to the cloud: ${result.error}`);
        get().logEvent('leave_request_submitted', { leaveId: request.id, leaveType: request.leaveType });
      },
      decideLeaveRequest: async (id, status, decidedBy, notes) => {
        set(s => ({
          leaveRequests: s.leaveRequests.map(l => l.id === id
            ? { ...l, status, decidedBy, decidedAt: now(), decisionNotes: notes }
            : l),
        }));
        const updated = get().leaveRequests.find(l => l.id === id);
        if (updated) {
          const result = await upsertLeaveRequest(updated);
          if (!result.ok) get().setHrSyncError(`Failed to save leave decision to the cloud: ${result.error}`);
        }
        get().logEvent('leave_request_decided', { leaveId: id, status });
      },
      addCertification: async (c) => {
        const expiry = c.expiryDate;
        const status: Certification['status'] = c.status ?? (
          !expiry ? 'valid'
          : new Date(expiry) < new Date() ? 'expired'
          : new Date(expiry) < new Date(Date.now() + 60*24*60*60*1000) ? 'expiring_soon'
          : 'valid'
        );
        const cert: Certification = { ...c, id: uid(), status };
        set(s => ({ certifications: [...s.certifications, cert] }));
        const result = await upsertCertification(cert);
        if (!result.ok) get().setHrSyncError(`Failed to save certification "${cert.name}" to the cloud: ${result.error}`);
      },
      updateCertification: async (id, updates) => {
        set(s => ({ certifications: s.certifications.map(c => c.id === id ? { ...c, ...updates } : c) }));
        const updated = get().certifications.find(c => c.id === id);
        if (updated) {
          const result = await upsertCertification(updated);
          if (!result.ok) get().setHrSyncError(`Failed to update certification "${updated.name}" in the cloud: ${result.error}`);
        }
      },
      deleteCertification: (id) => set(s => ({ certifications: s.certifications.filter(c => c.id !== id) })),
      submitSignOff: async (s) => {
        const record: DigitalSignOff = {
          ...s, id: uid(), createdAt: now(), status: 'submitted',
          signatureHash: `sig_${uid()}_${Date.now()}`,
        };
        set(st => ({ signOffs: [record, ...st.signOffs] }));
        const result = await insertSignOff(record);
        if (!result.ok) get().setHrSyncError(`Failed to save sign-off "${record.title}" to the cloud: ${result.error}`);
        get().logEvent('sign_off_submitted', { signOffId: record.id, type: record.type });
      },
      countersignSignOff: async (id, employeeId) => {
        set(s => ({
          signOffs: s.signOffs.map(so => so.id === id
            ? { ...so, countersignedByEmployeeId: employeeId, countersignedAt: now(), status: 'countersigned' as const }
            : so),
        }));
        const result = await countersignSignOffCloud(id, employeeId);
        if (!result.ok) get().setHrSyncError(`Failed to save countersignature to the cloud: ${result.error}`);
        get().logEvent('sign_off_countersigned', { signOffId: id });
      },

      // ─── Designations (job titles) ───────────────────────────────────────────
      // A proposer with approveDesignations (currently admin only) is the
      // "higher manager" the process is naming — their own proposals go
      // straight to 'approved' since there's no one above them to sign off.
      // Everyone else (e.g. field_supervisor via manageDesignations) creates a
      // 'pending' row that sits in the Designations list until an admin
      // approves or rejects it. Only 'approved' designations are offered as
      // Job Title choices when adding/editing an employee.
      proposeDesignation: async (d) => {
        const { currentUser, can } = get();
        if (!currentUser) return;
        const autoApprove = can('approveDesignations');
        const designation: Designation = {
          ...d, id: uid(), createdBy: currentUser.id, createdAt: now(),
          status: autoApprove ? 'approved' : 'pending',
          ...(autoApprove ? { approvedBy: currentUser.id, approvedAt: now() } : {}),
        };
        set(s => ({ designations: [...s.designations, designation] }));
        const result = await upsertDesignation(designation);
        if (!result.ok) get().setHrSyncError(`Failed to save designation "${designation.title}" to the cloud: ${result.error}`);
        get().logEvent('designation_proposed', { designationId: designation.id, autoApproved: autoApprove });
      },
      decideDesignation: async (id, status, rejectionReason) => {
        const { currentUser } = get();
        set(s => ({
          designations: s.designations.map(d => d.id === id
            ? { ...d, status, approvedBy: currentUser?.id, approvedAt: now(), rejectionReason }
            : d),
        }));
        const updated = get().designations.find(d => d.id === id);
        if (updated) {
          const result = await upsertDesignation(updated);
          if (!result.ok) get().setHrSyncError(`Failed to save designation decision to the cloud: ${result.error}`);
        }
        get().logEvent('designation_decided', { designationId: id, status });
      },
      deleteDesignation: async (id) => {
        set(s => ({ designations: s.designations.filter(d => d.id !== id) }));
        const result = await deleteDesignationCloud(id);
        if (!result.ok) get().setHrSyncError(`Failed to delete designation from the cloud: ${result.error}`);
      },

      dismissBetaOnboarding: () => set({ betaOnboardingDismissed: true }),

      hasAcceptedCurrentLegal: () => {
        const s = get();
        return s.termsAcceptedVersion === CURRENT_TERMS_VERSION
          && s.privacyAcceptedVersion === CURRENT_PRIVACY_VERSION;
      },
      acceptLegalDocs: async () => {
        const ts = now();
        set({
          termsAcceptedVersion: CURRENT_TERMS_VERSION, termsAcceptedAt: ts,
          privacyAcceptedVersion: CURRENT_PRIVACY_VERSION, privacyAcceptedAt: ts,
        });
        if (isCloudConfigured() && get().currentUser) {
          // Fire-and-forget: the local flags above already unblock the UI;
          // if these cloud calls fail (e.g. transient network issue), the
          // syncLegalAcceptanceFromCloud() check on next login will simply
          // re-show the gate rather than silently losing the audit record.
          await Promise.all([
            acceptTermsCloud('terms', CURRENT_TERMS_VERSION),
            acceptTermsCloud('privacy', CURRENT_PRIVACY_VERSION),
          ]);
        }
      },
      syncLegalAcceptanceFromCloud: async () => {
        if (!isCloudConfigured()) return;
        set({ legalCheckPending: true });
        try {
          const [termsOk, privacyOk] = await Promise.all([
            hasAcceptedTermsCloud('terms', CURRENT_TERMS_VERSION),
            hasAcceptedTermsCloud('privacy', CURRENT_PRIVACY_VERSION),
          ]);
          if (termsOk && privacyOk) {
            const ts = now();
            set({
              termsAcceptedVersion: CURRENT_TERMS_VERSION, termsAcceptedAt: ts,
              privacyAcceptedVersion: CURRENT_PRIVACY_VERSION, privacyAcceptedAt: ts,
            });
          }
          // If either is false, leave local state as-is — the gate will show
          // (or stay showing) and acceptLegalDocs() will record it properly.
        } finally {
          set({ legalCheckPending: false });
        }
      },

      // ─── Notifications (Phase 2.1) ──────────────────────────────────────────
      // Cloud mode: pull real rows written by the certification-expiry-check
      // Edge Function. Demo mode: derive the same 90/60/30/7-day alerts
      // client-side from local certification data so the bell isn't empty.
      refreshNotifications: async () => {
        const project = get().project;
        const projectDerived = computeProjectNotifications(project);
        if (isCloudConfigured()) {
          const cloudNotifications = await pullNotifications();
          if (cloudNotifications) {
            set(s => ({ notifications: mergeProjectNotifications([...cloudNotifications, ...s.notifications], projectDerived) }));
            return;
          }
        }
        const { employees, certifications, currentUser } = get();
        const myEmployee = employees.find(e => e.userId === currentUser?.id);
        const demo = computeDemoNotifications(employees, certifications, myEmployee?.id);
        set(s => ({ notifications: mergeProjectNotifications([...demo, ...s.notifications], projectDerived) }));
      },
      // Recomputes just the project-derived notifications (e.g. baseline
      // drift, overdue progress logs) without re-fetching HR/cert
      // notifications from the cloud — cheap enough to call after most
      // project edits without worrying about it.
      refreshProjectNotifications: () => {
        const fresh = computeProjectNotifications(get().project);
        set(s => ({ notifications: mergeProjectNotifications(s.notifications, fresh) }));
      },
      markNotificationRead: (id) => {
        set(s => ({ notifications: s.notifications.map(n => n.id === id ? { ...n, readAt: now() } : n) }));
        void markNotificationReadCloud(id);
      },
      markAllNotificationsRead: () => {
        const ids = get().notifications.filter(n => !n.readAt).map(n => n.id);
        set(s => ({ notifications: s.notifications.map(n => n.readAt ? n : { ...n, readAt: now() }) }));
        void markAllNotificationsReadCloud(ids);
      },

      // ─── Audit Log / Activity Trail ─────────────────────────────────────────
      // Local-first: every call appends to the in-memory `auditLogs` cache
      // immediately (capped at 300 entries so it can't grow unbounded across
      // a long session) so the Activity tab feels instant. In cloud mode it
      // also fires an async write to the `audit_log` table, which is the
      // actual system of record — `auditLogs` here is a live UI cache, not
      // persisted to local storage (see partialize below).
      logAuditEvent: (entry) => {
        const { currentUser, project } = get();
        const full: AuditLogEntry = {
          id: uid(),
          projectId: project?.meta?.id ?? null,
          projectName: project?.meta?.name,
          userId: currentUser?.id ?? null,
          userName: currentUser?.name ?? 'Unknown',
          userEmail: currentUser?.email,
          userRole: currentUser?.roleId,
          createdAt: now(),
          ...entry,
        };
        set(s => ({ auditLogs: [full, ...s.auditLogs].slice(0, 300) }));
        if (isCloudConfigured() && currentUser) void logAuditEventCloud(full);
      },
      fetchCloudAuditLogs: async (filters) => {
        if (!isCloudConfigured()) return null;
        return pullAuditLogs(filters);
      },
    }),
    {
      name: 'scopgard-v1',
      partialize: (state) => ({
        project:state.project,
        // snapshots & projectLibrary intentionally REMOVED from here — both are
        // now sourced live from IndexedDB (see lib/persistence/), not localStorage.
        // Keeping them here would let this array go stale again, which is the
        // exact bug Phase 0 fixes.
        company:state.company,
        tabTemplates:state.tabTemplates,
        roles:state.roles, users:state.users, showWelcome:state.showWelcome,
        progressLogs:state.progressLogs, productionTargets:state.productionTargets,
        fieldNotes:state.fieldNotes,
        employees:state.employees, teams:state.teams, leaveRequests:state.leaveRequests,
        certifications:state.certifications, signOffs:state.signOffs,
        designations:state.designations, betaOnboardingDismissed:state.betaOnboardingDismissed,
        termsAcceptedVersion:state.termsAcceptedVersion, termsAcceptedAt:state.termsAcceptedAt,
        privacyAcceptedVersion:state.privacyAcceptedVersion, privacyAcceptedAt:state.privacyAcceptedAt,
        progressBarVisible:state.progressBarVisible,
      }),
    }
  )
);
