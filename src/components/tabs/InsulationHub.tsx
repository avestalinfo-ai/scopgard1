import React, { useState } from 'react';
import { ChevronLeft, ChevronRight } from 'lucide-react';
import { InsulationTab } from '../tabs/InsulationTab';

type InsulationSubTab = 'setup' | 'system' | 'team' | 'baseline' | 'breakdown';

const SUB_TABS: { id: InsulationSubTab; label: string }[] = [
  { id: 'setup', label: 'Setup' },
  { id: 'system', label: 'Insulation Spec' },
  { id: 'team', label: 'Add Team' },
  { id: 'baseline', label: 'Final Cost Baseline' },
  { id: 'breakdown', label: 'Cost Breakdown' },
];

export const InsulationHub: React.FC = () => {
  const [sub, setSub] = useState<InsulationSubTab>('setup');

  const idx = SUB_TABS.findIndex(t => t.id === sub);
  const prev = idx > 0 ? SUB_TABS[idx - 1] : null;
  const next = idx < SUB_TABS.length - 1 ? SUB_TABS[idx + 1] : null;

  return (
    <div className="h-full flex flex-col overflow-hidden">
      <div className="flex-shrink-0 bg-white border-b border-gray-100 px-4 pt-3">
        <h2 className="text-sm font-bold text-gray-800">Insulation</h2>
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

      <div className="flex-1 overflow-hidden">
        {sub === 'setup' && <InsulationTab visibleSection="setup" />}
        {sub === 'system' && <InsulationTab visibleSection="system" />}
        {sub === 'team' && <InsulationTab visibleSection="resources" />}
        {sub === 'baseline' && <InsulationTab visibleSection="scope" />}
        {sub === 'breakdown' && <InsulationTab visibleSection="final" />}
      </div>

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
