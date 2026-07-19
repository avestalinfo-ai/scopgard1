import {
  ClipboardList, PaintBucket, Layers, Users, Construction,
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
   * One or more existing pages/tabs shown under this step. A step with more
   * than one page renders a sub-tab bar (see WorkflowChrome) so you can move
   * between e.g. Painting and Insulation without leaving "Step 2 of 7".
   */
  pages: WorkflowPage[];
}

export interface WorkspaceItem {
  id: TabId;
  label: string;
  icon: LucideIcon;
  permission?: PermissionKey; // at least one of these must pass
  anyPermissions?: PermissionKey[];
}

// ─── THE GUIDED ESTIMATION WORKFLOW ────────────────────────────────────────────
// Matches the 7-step example in the spec 1:1 (grouping existing tabs under a
// step where the spec names one step but the app has more than one existing
// page for it — e.g. "Scope Definition" covers both Painting and Insulation).
// This is the single source of truth: sidebar order, the Previous/Next
// buttons, and the top progress bar all read from it.
export const WORKFLOW_STEPS: WorkflowStep[] = [
  {
    id: 'setup', step: 1, label: 'Project Setup', shortLabel: 'Setup',
    description: 'Company basics, currency, dates & markup rates',
    icon: ClipboardList,
    pages: [{ id: 'setup', label: 'Project Setup' }],
  },
  {
    id: 'scope-definition', step: 2, label: 'Scope Definition', shortLabel: 'Scope',
    description: 'Scopes, painting & insulation items, inclusion toggles',
    icon: Layers,
    pages: [
      { id: 'painting', label: 'Painting' },
      { id: 'insulation', label: 'Insulation' },
    ],
  },
  {
    id: 'painting-systems', step: 3, label: 'Painting Systems', shortLabel: 'Systems',
    description: 'Coating build-ups used by Painting scope items',
    icon: PaintBucket,
    pages: [{ id: 'systems', label: 'Painting Systems' }],
  },
  {
    id: 'resources', step: 4, label: 'Resources & Teams', shortLabel: 'Resources',
    description: 'Discipline resourcing across the project',
    icon: Users,
    pages: [{ id: 'resources', label: 'Resources & Teams' }],
  },
  {
    id: 'scaffolding-additional', step: 5, label: 'Scaffolding / Additional', shortLabel: 'Scaffolding',
    description: 'Scaffold scenarios and any other scopes outside the core disciplines',
    icon: Construction,
    pages: [
      { id: 'scaffolding', label: 'Scaffolding' },
      { id: 'additional', label: 'Additional' },
    ],
  },
  {
    id: 'analysis-summary', step: 6, label: 'Analysis & Summary', shortLabel: 'Summary',
    description: 'Costs, charts, KPIs, EVM & baseline analysis',
    icon: BarChart3,
    pages: [
      { id: 'summary', label: 'Summary' },
      { id: 'progress', label: 'EVM & Baseline' },
    ],
  },
  {
    id: 'reports-export', step: 7, label: 'Reports & Export', shortLabel: 'Reports',
    description: 'PDF/Excel, invoices, project history & activity log',
    icon: FolderOpen,
    pages: [
      { id: 'library', label: 'Library & Export' },
      { id: 'activity', label: 'Activity Log' },
    ],
  },
];

export const TOTAL_WORKFLOW_STEPS = WORKFLOW_STEPS.length;

// ─── NON-LINEAR WORKSPACE AREAS ────────────────────────────────────────────────
// These don't belong to a single ordered pipeline (you might check the
// Dashboard at any point), so they get their own sidebar section without
// step numbering, but the same "one focused page" treatment.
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

/** Finds the step that contains the given page (TabId), or -1. */
export function stepIndexFor(tab: TabId): number {
  return WORKFLOW_STEPS.findIndex(s => s.pages.some(p => p.id === tab));
}

export function stepFor(tab: TabId): WorkflowStep | null {
  return WORKFLOW_STEPS.find(s => s.pages.some(p => p.id === tab)) ?? null;
}

export function isWorkflowStep(tab: TabId): boolean {
  return stepIndexFor(tab) !== -1;
}
