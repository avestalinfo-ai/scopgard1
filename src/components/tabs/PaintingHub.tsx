import React, { useState } from 'react';
import { ChevronLeft, ChevronRight } from 'lucide-react';
import { PaintingTab } from '../tabs/PaintingTab';
import { PaintingSystemsStep } from '../tabs/PaintingSystemsStep';

type PaintingSubTab = 'setup' | 'system' | 'team' | 'baseline' | 'breakdown';

const SUB_TABS: { id: PaintingSubTab; label: string }[] = [
  { id: 'setup', label: 'Setup' },
  { id: 'system', label: 'Painting System' },
  { id: 'team', label: 'Add Team' },
  { id: 'baseline', label: 'Final Cost Baseline' },
  { id: 'breakdown', label: 'Cost Breakdown' },
];

export const PaintingHub: React.FC = () => {
  const [sub, setSub] = useState<PaintingSubTab>('setup');

  const idx = SUB_TABS.findIndex(t => t.id === sub);
  const prev = idx > 0 ? SUB_TABS[idx - 1] : null;
  const next = idx < SUB_TABS.length - 1 ? SUB_TABS[idx + 1] : null;

  return (
    <div className="h-full flex flex-col overflow-hidden">
      <div className="flex-shrink-0 bg-white dark:bg-navy-800 border-b border-gray-100 dark:border-navy-700 px-4 pt-3">
        <h2 className="text-sm font-bold text-gray-800 dark:text-navy-50">Painting</h2>
        <div className="flex items-center justify-between mt-2">
          <div className="flex gap-1 overflow-x-auto scrollbar-hide">
            {SUB_TABS.map(t => (
              <button key={t.id} onClick={() => setSub(t.id)}
                className={`text-xs font-medium px-3 py-2 border-b-2 whitespace-nowrap transition-colors
                  ${sub === t.id ? 'border-navy-600 dark:border-teal-400 text-navy-700 dark:text-teal-300' : 'border-transparent text-gray-500 dark:text-navy-400 hover:text-gray-700 dark:hover:text-navy-200'}`}>
                {t.label}
              </button>
            ))}
          </div>
          <span className="hidden sm:inline text-[11px] text-gray-400 dark:text-navy-400 font-medium flex-shrink-0 ml-3">{idx + 1}/{SUB_TABS.length}</span>
        </div>
      </div>

      <div className="flex-1 overflow-hidden">
        {sub === 'setup' && <PaintingTab visibleSection="setup" />}
        {sub === 'system' && <PaintingSystemsStep />}
        {sub === 'team' && <PaintingTab visibleSection="resources" />}
        {sub === 'baseline' && <PaintingTab visibleSection="scope" />}
        {sub === 'breakdown' && <PaintingTab visibleSection="final" />}
      </div>

      {/* Guided prev/next, consistent with the rest of the app's step flow */}
      <div className="flex-shrink-0 bg-white dark:bg-navy-800 border-t border-gray-100 dark:border-navy-700 px-4 py-2 flex items-center justify-between gap-3">
        <button
          onClick={() => prev && setSub(prev.id)}
          disabled={!prev}
          className="inline-flex items-center gap-1.5 text-xs font-medium text-gray-600 dark:text-navy-300 hover:text-gray-800 dark:hover:text-navy-100 disabled:opacity-0 disabled:pointer-events-none px-2.5 py-1.5 rounded-lg hover:bg-gray-50 dark:hover:bg-navy-700"
        >
          <ChevronLeft className="w-3.5 h-3.5" /> {prev ? prev.label : ''}
        </button>
        {next && (
          <button
            onClick={() => setSub(next.id)}
            className="inline-flex items-center gap-1.5 text-xs font-medium text-navy-700 dark:text-teal-300 hover:text-navy-900 dark:hover:text-teal-200 px-2.5 py-1.5 rounded-lg hover:bg-navy-50 dark:hover:bg-navy-700"
          >
            {next.label} <ChevronRight className="w-3.5 h-3.5" />
          </button>
        )}
      </div>
    </div>
  );
};
