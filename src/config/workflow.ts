import {
  ClipboardList, PaintBucket, Construction,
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
   *            Its sub-steps (Setup, Define Scope, Assign Team, Manpower &
   *            Resources) live inside that modal, not as separate pages —
   *            see GettingStartedWizard.tsx.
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
   * this step's completion checkmark. Defaults to `pages`' ids when omitted
   * — only needed when a step (like the wizard) tracks progress on TabIds
   * that aren't part of its own `pages` routing list.
   */
  progressTabs?: TabId[];
}

export interface WorkspaceItem {
  id: TabId;
  label: string;
  icon: LucideIcon;
  permission?: PermissionKey; // at least one of these must pass
  anyPermissions?: PermissionKey[];
}

// ─── THE GUIDED ESTIMATION WORKFLOW ────────────────────────────────────────────
// Single source of truth: sidebar order, the Previous/Next buttons, and the
// top progress bar all read from it.
export const WORKFLOW_STEPS: WorkflowStep[] = [
  {
    id: 'getting-started', step: 1, label: 'Getting Started', shortLabel: 'Start',
    description: 'Setup, scope, team & resources — one guided popup',
    icon: ClipboardList,
    kind: 'wizard',
    pages: [],
    progressTabs: ['setup', 'painting', 'insulation', 'resources'],
  },
  {
    id: 'painting-systems', step: 2, label: 'Painting Systems', shortLabel: 'Systems',
    description: 'Coating build-ups used by Painting scope items',
    icon: PaintBucket,
    kind: 'page',
    pages: [{ id: 'systems', label: 'Painting Systems' }],
  },
  {
    id: 'scaffolding-additional', step: 3, label: 'Scaffolding / Additional', shortLabel: 'Scaffolding',
    description: 'Scaffold scenarios and any other scopes outside the core disciplines',
    icon: Construction,
    kind: 'page',
    pages: [
      { id: 'scaffolding', label: 'Scaffolding' },
      { id: 'additional', label: 'Additional' },
    ],
  },
  {
    id: 'analysis-summary', step: 4, label: 'Analysis & Summary', shortLabel: 'Summary',
    description: 'Costs, charts, KPIs, EVM & baseline analysis',
    icon: BarChart3,
    kind: 'page',
    pages: [
      { id: 'summary', label: 'Summary' },
      { id: 'progress', label: 'EVM & Baseline' },
    ],
  },
  {
    id: 'reports-export', step: 5, label: 'Reports & Export', shortLabel: 'Reports',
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
// These don't belong to a single ordered pipeline (you might check the
// Dashboard at any point), so they get their own sidebar section without
// step numbering, but the same "one focused page" treatment. Team stays
// here too (in addition to being the wizard's "Assign Team" step) so it's
// still quickly reachable for a one-off edit without reopening the wizard.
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

/** Finds the step that contains the given page (TabId) as a routable page — NOT progressTabs. */
export function stepIndexFor(tab: TabId): number {
  return WORKFLOW_STEPS.findIndex(s => s.pages.some(p => p.id === tab));
}

export function stepFor(tab: TabId): WorkflowStep | null {
  return WORKFLOW_STEPS.find(s => s.pages.some(p => p.id === tab)) ?? null;
}

export function isWorkflowStep(tab: TabId): boolean {
  return stepIndexFor(tab) !== -1;
}

/** A step's own progress-tracking TabIds — progressTabs if set, else its routable pages. */
export function progressTabsFor(step: WorkflowStep): TabId[] {
  return step.progressTabs ?? step.pages.map(p => p.id);
}
