import {
  ClipboardList, PaintBucket, Layers, Construction, PlusSquare,
  BarChart3, FolderOpen, LayoutDashboard, UsersRound,
  UserCog, Settings, Building2,
} from 'lucide-react';
import type { TabId, PermissionKey } from '../types';
import type { LucideIcon } from 'lucide-react';

export interface WorkflowPage {
  id: TabId;
  label: string;
}

export interface WorkflowStep {
  /** Stable id for the *step* (grouping), distinct from any single page's TabId. */
  id: string;
  step: number;           // 1-indexed position in the guided flow
  label: string;
  shortLabel: string;     // used in tight spaces (mobile bottom nav, breadcrumbs)
  description: string;    // shown under the label / as a step subtitle
  icon: LucideIcon;
  /** Permission gate — if provided and `can(permission)` is false, the step is hidden. */
  permission?: PermissionKey;
  /**
   * 'page'   — a normal full-page step, navigated to via setTab(). Renders
   *            with the standard step chrome (progress bar, Previous/Next).
   * 'wizard' — opens the Getting Started popup wizard instead of navigating.
   */
  kind: 'page' | 'wizard';
  /**
   * For 'page' steps: the actual pages/tabs shown under this step (>1 means
   * a sub-tab bar renders — see WorkflowChrome). For 'wizard' steps: empty,
   * since nothing here is independently routable.
   */
  pages: WorkflowPage[];
  /**
   * Which TabIds' progress ('done'/'always' in useTabProgress()) determine
   * this step's completion checkmark. Defaults to `pages`' ids when omitted.
   */
  progressTabs?: TabId[];
}

export interface WorkspaceItem {
  id: TabId;
  label: string;
  icon: LucideIcon;
  permission?: PermissionKey;
  anyPermissions?: PermissionKey[];
}

// ─── THE GUIDED ESTIMATION WORKFLOW ────────────────────────────────────────────
// Painting, Insulation, Scaffolding, and Additional Scopes are separate
// top-level steps again (each a "real page", not grouped) — Painting now has
// its own internal 5-step guided flow (see PaintingHub.tsx: Setup -> Painting
// System -> Add Team -> Final Cost Baseline -> Cost Breakdown). Insulation/
// Scaffolding/Additional keep their existing single-page layout for now —
// same treatment as Painting is planned but not yet built for those three.
export const WORKFLOW_STEPS: WorkflowStep[] = [
  {
    id: 'getting-started', step: 1, label: 'Getting Started', shortLabel: 'Start',
    description: 'Project setup & team',
    icon: ClipboardList,
    kind: 'wizard',
    pages: [],
    progressTabs: ['setup'],
  },
  {
    id: 'painting', step: 2, label: 'Painting', shortLabel: 'Painting',
    description: 'Setup, system, team & final cost baseline',
    icon: PaintBucket,
    kind: 'page',
    pages: [{ id: 'painting', label: 'Painting' }],
  },
  {
    id: 'insulation', step: 3, label: 'Insulation', shortLabel: 'Insulation',
    description: 'Insulation scope, resources & costs',
    icon: Layers,
    kind: 'page',
    pages: [{ id: 'insulation', label: 'Insulation' }],
  },
  {
    id: 'scaffolding', step: 4, label: 'Scaffolding', shortLabel: 'Scaffolding',
    description: 'Scaffold scenarios & builds',
    icon: Construction,
    kind: 'page',
    pages: [{ id: 'scaffolding', label: 'Scaffolding' }],
  },
  {
    id: 'additional', step: 5, label: 'Additional Scopes', shortLabel: 'Additional',
    description: 'Any other scopes outside the core disciplines',
    icon: PlusSquare,
    kind: 'page',
    pages: [{ id: 'additional', label: 'Additional Scopes' }],
  },
  {
    id: 'analysis-summary', step: 6, label: 'Analysis & Summary', shortLabel: 'Summary',
    description: 'Costs, charts, KPIs, EVM & baseline analysis',
    icon: BarChart3,
    kind: 'page',
    pages: [
      { id: 'summary', label: 'Summary' },
      { id: 'progress', label: 'EVM & Baseline' },
    ],
  },
  {
    id: 'reports-export', step: 7, label: 'Reports & Export', shortLabel: 'Reports',
    description: 'PDF/Excel, invoices, project history & activity log',
    icon: FolderOpen,
    kind: 'page',
    pages: [
      { id: 'library', label: 'Library & Export' },
      { id: 'activity', label: 'Activity Log' },
    ],
  },
];

export const TOTAL_WORKFLOW_STEPS = WORKFLOW_STEPS.length;

// ─── NON-LINEAR WORKSPACE AREAS ────────────────────────────────────────────────
export const WORKSPACE_ITEMS: WorkspaceItem[] = [
  { id: 'dashboard', label: 'Dashboard', icon: LayoutDashboard },
  { id: 'team', label: 'Team', icon: UsersRound, anyPermissions: ['manageTeam', 'viewTeam'] },
  { id: 'org', label: 'Organizations', icon: Building2 },
  { id: 'hr', label: 'HR', icon: UserCog, anyPermissions: ['manageHR', 'viewHR', 'requestLeave', 'signOff'] },
  { id: 'preferences', label: 'Preferences', icon: Settings },
];

export function getVisibleWorkflowSteps(can: (p: PermissionKey) => boolean): WorkflowStep[] {
  return WORKFLOW_STEPS.filter(s => !s.permission || can(s.permission));
}

export function getVisibleWorkspaceItems(can: (p: PermissionKey) => boolean): WorkspaceItem[] {
  return WORKSPACE_ITEMS.filter(item => {
    if (item.permission) return can(item.permission);
    if (item.anyPermissions) return item.anyPermissions.some(p => can(p));
    return true;
  });
}

export function stepIndexFor(tab: TabId): number {
  return WORKFLOW_STEPS.findIndex(s => s.pages.some(p => p.id === tab));
}

export function stepFor(tab: TabId): WorkflowStep | null {
  return WORKFLOW_STEPS.find(s => s.pages.some(p => p.id === tab)) ?? null;
}

export function isWorkflowStep(tab: TabId): boolean {
  return stepIndexFor(tab) !== -1;
}

export function progressTabsFor(step: WorkflowStep): TabId[] {
  return step.progressTabs ?? step.pages.map(p => p.id);
}
