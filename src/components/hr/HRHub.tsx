import React, { useState } from 'react';
import { ChevronLeft, ChevronRight } from 'lucide-react';
import { useStore } from '../../store';
import { EmployeeDirectory } from './EmployeeDirectory';
import { TeamManagement } from './TeamManagement';
import { LeaveManagement } from './LeaveManagement';
import { SkillsCertifications } from './SkillsCertifications';
import { DigitalSignOffs } from './DigitalSignOffs';
import { ComplianceDashboard } from './ComplianceDashboard';
import { Designations } from './Designations';
import { OrgChart } from './OrgChart';

type HRSubTab = 'directory' | 'teams' | 'leave' | 'certifications' | 'orgchart' | 'designations' | 'compliance' | 'signoffs';

// Order follows the guided-workflow spec: Employee Directory → Teams → Leave
// → Certifications → Org Chart → Designations, with Compliance and Sign-offs
// (cross-cutting, not part of the core onboarding flow) at the end.
const SUB_TABS: { id: HRSubTab; label: string }[] = [
  { id: 'directory', label: 'Employee Directory' },
  { id: 'teams', label: 'Team Management' },
  { id: 'leave', label: 'Leave Management' },
  { id: 'certifications', label: 'Skills & Certifications' },
  { id: 'orgchart', label: 'Org Chart' },
  { id: 'designations', label: 'Designations' },
  { id: 'compliance', label: 'Compliance Dashboard' },
  { id: 'signoffs', label: 'Digital Sign-offs' },
];

export const HRHub: React.FC = () => {
  const [sub, setSub] = useState<HRSubTab>('directory');
  const { isCloudMode, hrSyncError, setHrSyncError, hrHydrating } = useStore();
  const cloud = isCloudMode();

  const idx = SUB_TABS.findIndex(t => t.id === sub);
  const prev = idx > 0 ? SUB_TABS[idx - 1] : null;
  const next = idx < SUB_TABS.length - 1 ? SUB_TABS[idx + 1] : null;

  return (
    <div className="h-full flex flex-col overflow-hidden">
      <div className="flex-shrink-0 bg-white border-b border-gray-100 px-4 pt-3 w-full lg:w-2/3">
        <div className="flex items-center justify-between">
          <h2 className="text-sm font-bold text-gray-800">Human Resources</h2>
          <span className={`text-xs px-2 py-0.5 rounded-full font-medium ${cloud ? 'bg-teal-50 text-teal-700 border border-teal-200' : 'bg-gray-100 text-gray-500 border border-gray-200'}`}>
            {cloud ? (hrHydrating ? 'Syncing…' : 'Synced to cloud') : 'Local demo mode'}
          </span>
        </div>
        <div className="flex items-center justify-between mt-2">
          <div className="flex gap-1 overflow-x-auto scrollbar-hide">
            {SUB_TABS.map(t => (
              <button key={t.id} onClick={() => setSub(t.id)}
                className={`text-xs font-medium px-3 py-2 border-b-2 whitespace-nowrap transition-colors
                  ${sub === t.id ? 'border-navy-600 text-navy-700' : 'border-transparent text-gray-500 hover:text-gray-700'}`}>
                {t.label}
              </button>
            ))}
          </div>
          <span className="hidden sm:inline text-[11px] text-gray-400 font-medium flex-shrink-0 ml-3">{idx + 1}/{SUB_TABS.length}</span>
        </div>
      </div>
      {/* Thin indeterminate progress bar — visible while hydrateHRFromCloud()
          is in flight in cloud mode, so a slow connection shows "refreshing"
          rather than silently letting stale local/demo data sit there
          looking authoritative until the real data arrives. */}
      {cloud && hrHydrating && (
        <div className="h-0.5 w-full bg-teal-50 overflow-hidden flex-shrink-0">
          <div className="h-full w-1/3 bg-teal-500 animate-pulse" />
        </div>
      )}
      {hrSyncError && (
        <div className="flex-shrink-0 bg-amber-50 border-b border-amber-200 px-4 py-2 flex items-center gap-3">
          <svg className="w-4 h-4 text-amber-600 flex-shrink-0" fill="none" viewBox="0 0 24 24" stroke="currentColor"><path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M12 9v2m0 4h.01m-6.938 4h13.856c1.54 0 2.502-1.667 1.732-3L13.732 4c-.77-1.333-2.694-1.333-3.464 0L3.34 16c-.77 1.333.192 3 1.732 3z"/></svg>
          <p className="text-amber-800 text-xs font-medium flex-1">{hrSyncError} — your local view is up to date, but this change hasn't been saved to the cloud yet.</p>
          <button onClick={() => setHrSyncError(null)} className="text-xs text-amber-600 hover:text-amber-800 flex-shrink-0">Dismiss</button>
        </div>
      )}
      <div className={`flex-1 overflow-y-auto transition-opacity duration-200 ${cloud && hrHydrating ? 'opacity-60' : ''}`}>
        {sub === 'directory' && <EmployeeDirectory />}
        {sub === 'teams' && <TeamManagement />}
        {sub === 'leave' && <LeaveManagement />}
        {sub === 'certifications' && <SkillsCertifications />}
        {sub === 'orgchart' && <OrgChart />}
        {sub === 'designations' && <Designations />}
        {sub === 'compliance' && <ComplianceDashboard />}
        {sub === 'signoffs' && <DigitalSignOffs />}
      </div>

      {/* Guided prev/next, consistent with the rest of the app's step flow */}
      <div className="flex-shrink-0 bg-white border-t border-gray-100 px-4 py-2 flex items-center justify-between gap-3">
        <button
          onClick={() => prev && setSub(prev.id)}
          disabled={!prev}
          className="inline-flex items-center gap-1.5 text-xs font-medium text-gray-600 hover:text-gray-800 disabled:opacity-0 disabled:pointer-events-none px-2.5 py-1.5 rounded-lg hover:bg-gray-50"
        >
          <ChevronLeft className="w-3.5 h-3.5" /> {prev ? prev.label : ''}
        </button>
        {next && (
          <button
            onClick={() => setSub(next.id)}
            className="inline-flex items-center gap-1.5 text-xs font-medium text-navy-700 hover:text-navy-900 px-2.5 py-1.5 rounded-lg hover:bg-navy-50"
          >
            {next.label} <ChevronRight className="w-3.5 h-3.5" />
          </button>
        )}
      </div>
    </div>
  );
};
