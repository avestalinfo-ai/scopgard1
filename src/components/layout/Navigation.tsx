import React, { useRef } from 'react';
import { useStore } from '../../store';
import { calcGrandTotal } from '../../utils/calculations';
import { useApp } from '../../context/AppContext';
import type { TabId } from '../../types';

export interface Tab { id: TabId; label: string; icon: React.ReactNode; badge?: string }

export const TABS: Tab[] = [
  { id:'setup',       label:'Setup',        icon:<svg className="w-4 h-4" fill="none" viewBox="0 0 24 24" stroke="currentColor"><path strokeLinecap="round" strokeLinejoin="round" strokeWidth={1.5} d="M9 12h6m-6 4h6m2 5H7a2 2 0 01-2-2V5a2 2 0 012-2h5.586a1 1 0 01.707.293l5.414 5.414a1 1 0 01.293.707V19a2 2 0 01-2 2z"/></svg> },
  { id:'dashboard',   label:'Dashboard',    icon:<svg className="w-4 h-4" fill="none" viewBox="0 0 24 24" stroke="currentColor"><path strokeLinecap="round" strokeLinejoin="round" strokeWidth={1.5} d="M3 12l2-2m0 0l7-7 7 7M5 10v10a1 1 0 001 1h3m10-11l2 2m-2-2v10a1 1 0 01-1 1h-3m-6 0a1 1 0 001-1v-4a1 1 0 011-1h2a1 1 0 011 1v4a1 1 0 001 1m-6 0h6"/></svg> },
  { id:'painting',    label:'Painting',     icon:<svg className="w-4 h-4" fill="none" viewBox="0 0 24 24" stroke="currentColor"><path strokeLinecap="round" strokeLinejoin="round" strokeWidth={1.5} d="M7 21a4 4 0 01-4-4V5a2 2 0 012-2h4a2 2 0 012 2v12a4 4 0 01-4 4zm0 0h12a2 2 0 002-2v-4a2 2 0 00-2-2h-2.343M11 7.343l1.657-1.657a2 2 0 012.828 0l2.829 2.829a2 2 0 010 2.828l-8.486 8.485M7 17h.01"/></svg> },
  { id:'systems',     label:'Systems',      icon:<svg className="w-4 h-4" fill="none" viewBox="0 0 24 24" stroke="currentColor"><path strokeLinecap="round" strokeLinejoin="round" strokeWidth={1.5} d="M19 11H5m14 0a2 2 0 012 2v6a2 2 0 01-2 2H5a2 2 0 01-2-2v-6a2 2 0 012-2m14 0V9a2 2 0 00-2-2M5 11V9a2 2 0 012-2m0 0V5a2 2 0 012-2h6a2 2 0 012 2v2M7 7h10"/></svg> },
  { id:'insulation',  label:'Insulation',   icon:<svg className="w-4 h-4" fill="none" viewBox="0 0 24 24" stroke="currentColor"><path strokeLinecap="round" strokeLinejoin="round" strokeWidth={1.5} d="M4 7v10c0 2.21 3.582 4 8 4s8-1.79 8-4V7M4 7c0 2.21 3.582 4 8 4s8-1.79 8-4M4 7c0-2.21 3.582-4 8-4s8 1.79 8 4"/></svg> },
  { id:'resources',   label:'Resources',    icon:<svg className="w-4 h-4" fill="none" viewBox="0 0 24 24" stroke="currentColor"><path strokeLinecap="round" strokeLinejoin="round" strokeWidth={1.5} d="M17 20h5v-2a3 3 0 00-5.356-1.857M17 20H7m10 0v-2c0-.656-.126-1.283-.356-1.857M7 20H2v-2a3 3 0 015.356-1.857M7 20v-2c0-.656.126-1.283.356-1.857m0 0a5.002 5.002 0 019.288 0M15 7a3 3 0 11-6 0 3 3 0 016 0z"/></svg> },
  { id:'additional',  label:'Additional',   icon:<svg className="w-4 h-4" fill="none" viewBox="0 0 24 24" stroke="currentColor"><path strokeLinecap="round" strokeLinejoin="round" strokeWidth={1.5} d="M12 9v3m0 0v3m0-3h3m-3 0H9m12 0a9 9 0 11-18 0 9 9 0 0118 0z"/></svg> },
  { id:'scaffolding', label:'Scaffolding',  icon:<svg className="w-4 h-4" fill="none" viewBox="0 0 24 24" stroke="currentColor"><path strokeLinecap="round" strokeLinejoin="round" strokeWidth={1.5} d="M4 21V3m0 6h16M4 15h16M20 21V3M8 3v4m8-4v4M8 15v6m8-6v6"/></svg> },
  { id:'summary',     label:'Summary',      icon:<svg className="w-4 h-4" fill="none" viewBox="0 0 24 24" stroke="currentColor"><path strokeLinecap="round" strokeLinejoin="round" strokeWidth={1.5} d="M9 19v-6a2 2 0 00-2-2H5a2 2 0 00-2 2v6a2 2 0 002 2h2a2 2 0 002-2zm0 0V9a2 2 0 012-2h2a2 2 0 012 2v10m-6 0a2 2 0 002 2h2a2 2 0 002-2m0 0V5a2 2 0 012-2h2a2 2 0 012 2v14a2 2 0 01-2 2h-2a2 2 0 01-2-2z"/></svg> },
  { id:'progress',    label:'Progress',     icon:<svg className="w-4 h-4" fill="none" viewBox="0 0 24 24" stroke="currentColor"><path strokeLinecap="round" strokeLinejoin="round" strokeWidth={1.5} d="M13 7h8m0 0v8m0-8l-8 8-4-4-6 6"/></svg> },
  { id:'library',     label:'Library',      icon:<svg className="w-4 h-4" fill="none" viewBox="0 0 24 24" stroke="currentColor"><path strokeLinecap="round" strokeLinejoin="round" strokeWidth={1.5} d="M8 7v8a2 2 0 002 2h6M8 7V5a2 2 0 012-2h4.586a1 1 0 01.707.293l4.414 4.414a1 1 0 01.293.707V15a2 2 0 01-2 2h-2M8 7H6a2 2 0 00-2 2v10a2 2 0 002 2h8a2 2 0 002-2v-2"/></svg> },
  { id:'team',        label:'Team',         icon:<svg className="w-4 h-4" fill="none" viewBox="0 0 24 24" stroke="currentColor"><path strokeLinecap="round" strokeLinejoin="round" strokeWidth={1.5} d="M10.325 4.317c.426-1.756 2.924-1.756 3.35 0a1.724 1.724 0 002.573 1.066c1.543-.94 3.31.826 2.37 2.37a1.724 1.724 0 001.065 2.572c1.756.426 1.756 2.924 0 3.35a1.724 1.724 0 00-1.066 2.573c.94 1.543-.826 3.31-2.37 2.37a1.724 1.724 0 00-2.572 1.065c-.426 1.756-2.924 1.756-3.35 0a1.724 1.724 0 00-2.573-1.066c-1.543.94-3.31-.826-2.37-2.37a1.724 1.724 0 00-1.065-2.572c-1.756-.426-1.756-2.924 0-3.35a1.724 1.724 0 001.066-2.573c-.94-1.543.826-3.31 2.37-2.37.996.608 2.296.07 2.572-1.065z"/><path strokeLinecap="round" strokeLinejoin="round" strokeWidth={1.5} d="M15 12a3 3 0 11-6 0 3 3 0 016 0z"/></svg>, badge:'Admin' },
  { id:'hr',          label:'HR',           icon:<svg className="w-4 h-4" fill="none" viewBox="0 0 24 24" stroke="currentColor"><path strokeLinecap="round" strokeLinejoin="round" strokeWidth={1.5} d="M17 20h5v-2a3 3 0 00-5.356-1.857M9 20H4v-2a3 3 0 015.356-1.857m0 0a4 4 0 118.288 0M15 7a3 3 0 11-6 0 3 3 0 016 0z"/></svg> },
  { id:'activity',    label:'Activity Log', icon:<svg className="w-4 h-4" fill="none" viewBox="0 0 24 24" stroke="currentColor"><path strokeLinecap="round" strokeLinejoin="round" strokeWidth={1.5} d="M9 12h6m-6 4h6m2 5H7a2 2 0 01-2-2V5a2 2 0 012-2h5.586a1 1 0 01.707.293l5.414 5.414a1 1 0 01.293.707V19a2 2 0 01-2 2z"/></svg> },
  { id:'preferences', label:'Preferences',  icon:<svg className="w-4 h-4" fill="none" viewBox="0 0 24 24" stroke="currentColor"><path strokeLinecap="round" strokeLinejoin="round" strokeWidth={1.5} d="M5 3v4M3 5h4M6 17v4m-2-2h4m5-16l2.286 6.857L21 12l-5.714 2.143L13 21l-2.286-6.857L5 12l5.714-2.143L13 3z"/></svg> },
] as Tab[];

export function useTabProgress() {
  const { project } = useStore();
  return {
    setup:       (project.setup.name && project.setup.clientName) ? 'done' : 'empty',
    painting:    project.paintingItems.length > 0    ? 'done' : 'empty',
    systems:     project.paintingSystems.length > 0  ? 'done' : 'empty',
    insulation:  project.insulationItems.length > 0  ? 'done' : 'empty',
    resources:   project.resourceTeams.length > 0    ? 'done' : 'empty',
    additional:  project.additionalScopes.length > 0 ? 'done' : 'empty',
    scaffolding: (project.scaffoldScenarios??[]).length > 0 ? 'done' : 'empty',
    summary:     'always', library: 'always', team: 'always', preferences: 'always', progress: 'always',
    dashboard:   'always', hr: 'always', activity: 'always', org: 'always',
  } as Record<TabId, string>;
}

export function getVisibleTabs(can: (p: any) => boolean): Tab[] {
  return TABS.filter(tab => {
    if (tab.id === 'team') return can('manageTeam') || can('viewTeam');
    if (tab.id === 'hr') return can('manageHR') || can('viewHR') || can('requestLeave') || can('signOff');
    if (tab.id === 'activity') return can('viewAuditLog');
    if (tab.id === 'dashboard') return can('viewDashboard') || true; // dashboard is visible to everyone; content is scoped per-project
    return true;
  });
}

// ─── STICKY PROJECT AREA BAR ──────────────────────────────────────────────────
export const ProjectAreaBar: React.FC = () => {
  const { project, updateSetup, whatIf, can } = useStore();
  const { fmt } = useApp();
  const totals = calcGrandTotal(project, whatIf);
  const canEdit = can('editCalculations');
  const s = project.setup;

  return (
    <div className="bg-navy-800 border-b border-navy-700 px-3 py-1.5 flex items-center gap-3 flex-shrink-0 flex-wrap">
      {/* Project name */}
      <div className="flex items-center gap-2 min-w-0">
        <div className="w-1.5 h-1.5 rounded-full bg-teal-400 flex-shrink-0" />
        <p className="text-white text-xs font-medium truncate max-w-[200px]">{s.name}</p>
      </div>
      <div className="h-3.5 w-px bg-navy-600 hidden sm:block" />
      {/* Status */}
      <select value={s.status} disabled={!canEdit} onChange={e=>updateSetup({status:e.target.value as any})}
        className="bg-navy-700 border border-navy-600 text-xs text-white rounded-lg px-2 py-0.5 focus:outline-none focus:ring-1 focus:ring-teal-500 disabled:opacity-60">
        {['draft','review','approved','submitted'].map(st=><option key={st} value={st}>{st.charAt(0).toUpperCase()+st.slice(1)}</option>)}
      </select>
      {/* VAT badge */}
      {project.vatEnabled && <span className="text-xs bg-amber-500 text-white px-1.5 py-0.5 rounded font-medium">VAT {project.vatPercent}%</span>}
      <div className="flex-1" />
      {/* Grand total */}
      <div className="flex items-center gap-3">
        <div className="text-right hidden sm:block">
          <p className="text-navy-400 text-xs leading-none">Grand Total</p>
          <p className="text-teal-300 text-sm font-bold font-mono leading-none mt-0.5">{fmt(totals.grandTotal)}</p>
        </div>
      </div>
    </div>
  );
};

// ─── PINNED TAB NAVIGATION ────────────────────────────────────────────────────
export const TabNav: React.FC = () => {
  const { activeTab, setTab, can } = useStore();
  const progress = useTabProgress();
  const scrollRef = useRef<HTMLDivElement>(null);

  const scroll = (dir: 'left' | 'right') => {
    if (scrollRef.current) {
      scrollRef.current.scrollBy({ left: dir === 'left' ? -160 : 160, behavior: 'smooth' });
    }
  };

  const visibleTabs = getVisibleTabs(can);

  return (
    /* sticky + z-20 ensures this stays visible over scrolling content */
    <nav className="sticky top-0 z-20 bg-white border-b border-gray-100 shadow-sm flex items-center flex-shrink-0">
      {/* Left scroll button */}
      <button onClick={() => scroll('left')}
        className="flex-shrink-0 px-1.5 py-3 text-gray-400 hover:text-gray-600 hover:bg-gray-50 border-r border-gray-100 transition-colors">
        <svg className="w-3.5 h-3.5" fill="none" viewBox="0 0 24 24" stroke="currentColor"><path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M15 19l-7-7 7-7"/></svg>
      </button>

      {/* Scrollable tab list */}
      <div ref={scrollRef} className="flex overflow-x-auto scrollbar-hide flex-1">
        {visibleTabs.map(tab => {
          const isActive = activeTab === tab.id;
          const status = progress[tab.id];
          return (
            <button key={tab.id} onClick={() => setTab(tab.id)}
              className={`flex items-center gap-1.5 px-3.5 py-3 text-xs font-medium whitespace-nowrap border-b-2 transition-all flex-shrink-0 relative
                ${isActive
                  ? 'border-navy-600 text-navy-700 bg-navy-50'
                  : 'border-transparent text-gray-500 hover:text-gray-700 hover:bg-gray-50'
                }`}
            >
              <span className={isActive ? 'text-navy-600' : 'text-gray-400'}>{tab.icon}</span>
              {tab.label}
              {/* Progress dot */}
              {status === 'done' && <span className="w-1.5 h-1.5 rounded-full bg-teal-500 flex-shrink-0" />}
              {/* Admin badge */}
              {tab.badge && <span className="text-xs bg-amber-100 text-amber-700 px-1 py-0.5 rounded font-medium leading-none">{tab.badge}</span>}
            </button>
          );
        })}
      </div>

      {/* Right scroll button */}
      <button onClick={() => scroll('right')}
        className="flex-shrink-0 px-1.5 py-3 text-gray-400 hover:text-gray-600 hover:bg-gray-50 border-l border-gray-100 transition-colors">
        <svg className="w-3.5 h-3.5" fill="none" viewBox="0 0 24 24" stroke="currentColor"><path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M9 5l7 7-7 7"/></svg>
      </button>
    </nav>
  );
};

// ─── SESSION RECOVERY BANNER ──────────────────────────────────────────────────
export const SessionRecoveryBanner: React.FC = () => {
  const { hasUnsavedSession, recoverSession, dismissSessionRecovery } = useStore();
  if (!hasUnsavedSession) return null;
  return (
    <div className="bg-amber-50 border-b border-amber-200 px-4 py-2 flex items-center gap-3 flex-shrink-0">
      <svg className="w-4 h-4 text-amber-600 flex-shrink-0" fill="none" viewBox="0 0 24 24" stroke="currentColor"><path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M12 9v2m0 4h.01m-6.938 4h13.856c1.54 0 2.502-1.667 1.732-3L13.732 4c-.77-1.333-2.694-1.333-3.464 0L3.34 16c-.77 1.333.192 3 1.732 3z"/></svg>
      <p className="text-amber-800 text-xs font-medium flex-1">Unsaved session detected — recover your previous work?</p>
      <button onClick={recoverSession} className="text-xs font-semibold text-amber-700 hover:text-amber-900 bg-amber-100 hover:bg-amber-200 px-3 py-1 rounded-lg">Recover</button>
      <button onClick={dismissSessionRecovery} className="text-xs text-amber-600 hover:text-amber-800">Dismiss</button>
    </div>
  );
};

/**
 * Two related-but-distinct storage conditions, both surfaced with the same
 * strip-banner pattern as SessionRecoveryBanner for visual consistency:
 *  1. storageAvailable === false — IndexedDB can't be opened at all (private
 *     browsing, locked-down browser policy). Persistent until resolved.
 *  2. storageError — a one-off failure (e.g. a save that didn't go through).
 *     Dismissible; doesn't imply storage is broken going forward.
 */
export const StorageStatusBanner: React.FC = () => {
  const { storageAvailable, storageError, setStorageError } = useStore();

  if (!storageAvailable) {
    return (
      <div className="bg-red-50 border-b border-red-200 px-4 py-2 flex items-center gap-3 flex-shrink-0">
        <svg className="w-4 h-4 text-red-600 flex-shrink-0" fill="none" viewBox="0 0 24 24" stroke="currentColor"><path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M18.364 18.364A9 9 0 005.636 5.636m12.728 12.728A9 9 0 015.636 5.636m12.728 12.728L5.636 5.636"/></svg>
        <p className="text-red-800 text-xs font-medium flex-1">
          Your browser storage is unavailable — changes won't be saved if you close this tab. Try exiting
          private/incognito mode, or export your project (.scopgard) regularly as a manual backup.
        </p>
      </div>
    );
  }

  if (storageError) {
    return (
      <div className="bg-amber-50 border-b border-amber-200 px-4 py-2 flex items-center gap-3 flex-shrink-0">
        <svg className="w-4 h-4 text-amber-600 flex-shrink-0" fill="none" viewBox="0 0 24 24" stroke="currentColor"><path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M12 9v2m0 4h.01m-6.938 4h13.856c1.54 0 2.502-1.667 1.732-3L13.732 4c-.77-1.333-2.694-1.333-3.464 0L3.34 16c-.77 1.333.192 3 1.732 3z"/></svg>
        <p className="text-amber-800 text-xs font-medium flex-1">{storageError}</p>
        <button onClick={() => setStorageError(null)} className="text-xs text-amber-600 hover:text-amber-800">Dismiss</button>
      </div>
    );
  }

  return null;
};
