import React, { useState } from 'react';
import { Menu, X, Check, ChevronsLeft, ChevronsRight } from 'lucide-react';
import { useStore } from '../../store';
import { useTabProgress } from './Navigation';
import {
  TOTAL_WORKFLOW_STEPS, getVisibleWorkflowSteps, getVisibleWorkspaceItems, progressTabsFor,
  type WorkflowStep,
} from '../../config/workflow';
import type { TabId } from '../../types';

/**
 * A grouped step is "done" if any of its progress-tracked TabIds report
 * done/always — e.g. the wizard shouldn't block progress just because a
 * project legitimately has no insulation scope.
 */
function isStepDone(step: WorkflowStep, progress: Record<TabId, string>): boolean {
  return progressTabsFor(step).some(id => progress[id] === 'done' || progress[id] === 'always');
}

/** How many workflow steps are "done" — drives the overall progress bar / %. */
export function useWorkflowCompletion() {
  const { can } = useStore();
  const progress = useTabProgress();
  const steps = getVisibleWorkflowSteps(can);
  const doneCount = steps.filter(s => isStepDone(s, progress)).length;
  const percent = steps.length ? Math.round((doneCount / steps.length) * 100) : 0;
  return { doneCount, total: steps.length, percent };
}

const NavRow: React.FC<{
  active: boolean; onClick: () => void; icon: React.ReactNode; label: string;
  trailing?: React.ReactNode; collapsed?: boolean;
}> = ({ active, onClick, icon, label, trailing, collapsed }) => (
  <button
    onClick={onClick}
    title={collapsed ? label : undefined}
    className={`w-full flex items-center gap-2.5 rounded-lg text-xs font-medium transition-colors
      ${collapsed ? 'justify-center px-2 py-2.5' : 'px-3 py-2.5'}
      ${active
        ? 'bg-teal-500/15 text-teal-300 ring-1 ring-teal-500/30'
        : 'text-navy-200 hover:bg-white/5 hover:text-white'
      }`}
  >
    <span className={`flex-shrink-0 ${active ? 'text-teal-300' : 'text-navy-400'}`}>{icon}</span>
    {!collapsed && <span className="truncate flex-1 text-left">{label}</span>}
    {!collapsed && trailing}
  </button>
);

interface SidebarBodyProps {
  activeTab: TabId;
  setTab: (t: TabId) => void;
  collapsed: boolean;
  onNavigate?: () => void;
}

const SidebarBody: React.FC<SidebarBodyProps> = ({ activeTab, setTab, collapsed, onNavigate }) => {
  const { can, openGettingStarted } = useStore();
  const progress = useTabProgress();
  const steps = getVisibleWorkflowSteps(can);
  const workspaceItems = getVisibleWorkspaceItems(can);
  const { doneCount, total, percent } = useWorkflowCompletion();

  const go = (id: TabId) => { setTab(id); onNavigate?.(); };
  const openWizard = () => { openGettingStarted(0); onNavigate?.(); };

  return (
    <div className="flex flex-col h-full">
      {/* Overall workflow progress */}
      <div className={`flex-shrink-0 border-b border-white/5 ${collapsed ? 'px-2 py-3' : 'px-3 py-3'}`}>
        {!collapsed ? (
          <>
            <div className="flex items-center justify-between mb-1.5">
              <p className="text-[11px] font-semibold text-navy-300 uppercase tracking-wider">Estimation Workflow</p>
              <span className="text-[11px] font-medium text-teal-300">{doneCount}/{total}</span>
            </div>
            <div className="h-1.5 w-full bg-navy-700 rounded-full overflow-hidden">
              <div className="h-full bg-teal-500 rounded-full transition-all duration-300" style={{ width: `${percent}%` }} />
            </div>
          </>
        ) : (
          <div className="h-1.5 w-full bg-navy-700 rounded-full overflow-hidden">
            <div className="h-full bg-teal-500 rounded-full transition-all duration-300" style={{ width: `${percent}%` }} />
          </div>
        )}
      </div>

      {/* Ordered workflow steps */}
      <nav className={`flex-1 overflow-y-auto py-2 space-y-0.5 ${collapsed ? 'px-1.5' : 'px-2'}`}>
        {steps.map(step => {
          const Icon = step.icon;
          const isActive = step.kind === 'wizard'
            ? progressTabsFor(step).includes(activeTab)
            : step.pages.some(p => p.id === activeTab);
          const isDone = isStepDone(step, progress);
          return (
            <NavRow
              key={step.id}
              active={isActive}
              collapsed={collapsed}
              onClick={() => step.kind === 'wizard' ? openWizard() : go(step.pages[0].id)}
              icon={<Icon className="w-4 h-4" strokeWidth={1.75} />}
              label={`${step.step}. ${step.label}`}
              trailing={isDone
                ? <Check className="w-3.5 h-3.5 text-teal-400 flex-shrink-0" />
                : <span className="text-[10px] text-navy-500 flex-shrink-0">{step.step}/{TOTAL_WORKFLOW_STEPS}</span>}
            />
          );
        })}

        {/* Non-linear workspace section */}
        {workspaceItems.length > 0 && (
          <>
            <div className={`pt-3 mt-2 border-t border-white/5 ${collapsed ? 'px-0.5' : 'px-1'}`}>
              {!collapsed && <p className="text-[11px] font-semibold text-navy-300 uppercase tracking-wider mb-1.5">Workspace</p>}
            </div>
            {workspaceItems.map(item => {
              const Icon = item.icon;
              return (
                <NavRow
                  key={item.id}
                  active={activeTab === item.id}
                  collapsed={collapsed}
                  onClick={() => go(item.id)}
                  icon={<Icon className="w-4 h-4" strokeWidth={1.75} />}
                  label={item.label}
                />
              );
            })}
          </>
        )}
      </nav>
    </div>
  );
};

/**
 * Desktop: persistent left rail (collapsible to icon-only via the chevron).
 * Mobile: hidden by default, opened via the hamburger button rendered by
 * `SidebarMobileToggle`; slides in as an overlay drawer. The existing
 * MobileBottomNav stays mounted underneath as the thumb-reach fallback for
 * the handful of most-used destinations.
 */
interface SidebarProps {
  mobileOpen: boolean;
  onMobileOpenChange: (open: boolean) => void;
}

export const Sidebar: React.FC<SidebarProps> = ({ mobileOpen, onMobileOpenChange }) => {
  const { activeTab, setTab } = useStore();
  const [collapsed, setCollapsed] = useState(false);

  return (
    <>
      {/* Desktop persistent rail */}
      <aside
        className={`hidden sm:flex flex-col flex-shrink-0 bg-navy-900 border-r border-navy-800 transition-all duration-200
          ${collapsed ? 'w-14' : 'w-48'}`}
      >
        <SidebarBody activeTab={activeTab} setTab={setTab} collapsed={collapsed} />
        <button
          onClick={() => setCollapsed(c => !c)}
          className="flex-shrink-0 flex items-center justify-center gap-1.5 py-2 text-navy-400 hover:text-white hover:bg-white/5 border-t border-white/5 text-[11px]"
        >
          {collapsed ? <ChevronsRight className="w-3.5 h-3.5" /> : <><ChevronsLeft className="w-3.5 h-3.5" /> Collapse</>}
        </button>
      </aside>

      {/* Mobile drawer overlay */}
      {mobileOpen && (
        <div className="sm:hidden fixed inset-0 z-40 flex" onClick={() => onMobileOpenChange(false)}>
          <div className="absolute inset-0 bg-black/40" />
          <div
            className="relative w-72 max-w-[80vw] h-full bg-navy-900 shadow-2xl flex flex-col"
            onClick={e => e.stopPropagation()}
          >
            <div className="flex-shrink-0 flex items-center justify-between px-3 h-12 border-b border-white/5">
              <p className="text-white text-sm font-semibold">Menu</p>
              <button onClick={() => onMobileOpenChange(false)} className="text-navy-300 hover:text-white p-1">
                <X className="w-4 h-4" />
              </button>
            </div>
            <SidebarBody activeTab={activeTab} setTab={setTab} collapsed={false} onNavigate={() => onMobileOpenChange(false)} />
          </div>
        </div>
      )}
    </>
  );
};

export const SidebarMobileToggle: React.FC<{ onClick: () => void }> = ({ onClick }) => (
  <button
    onClick={onClick}
    className="sm:hidden flex-shrink-0 p-1.5 text-navy-200 hover:text-white hover:bg-white/10 rounded-lg -ml-1"
    aria-label="Open menu"
  >
    <Menu className="w-5 h-5" />
  </button>
);
