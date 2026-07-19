import React, { useState } from 'react';
import { useStore } from '../../store';
import { getVisibleTabs, useTabProgress } from './Navigation';
import type { TabId } from '../../types';

// The handful of tabs a field user reaches for constantly — everything else
// lives one tap away behind "More". Keeping this list short is the whole
// point of a bottom nav (5 slots, thumb-reachable) rather than trying to
// cram the full desktop tab strip down here.
const PRIMARY: TabId[] = ['dashboard', 'scaffolding', 'progress', 'summary'];

export const MobileBottomNav: React.FC = () => {
  const { activeTab, setTab, can } = useStore();
  const progress = useTabProgress();
  const [moreOpen, setMoreOpen] = useState(false);

  const visible = getVisibleTabs(can);
  const primaryTabs = PRIMARY.map(id => visible.find(t => t.id === id)).filter(Boolean) as typeof visible;
  const overflowTabs = visible.filter(t => !PRIMARY.includes(t.id));

  const go = (id: TabId) => { setTab(id); setMoreOpen(false); };

  return (
    <>
      {/* Bottom sheet for the remaining tabs */}
      {moreOpen && (
        <div className="sm:hidden fixed inset-0 z-40 flex items-end" onClick={() => setMoreOpen(false)}>
          <div className="absolute inset-0 bg-black/30" />
          <div
            className="relative w-full bg-white rounded-t-2xl shadow-2xl pb-[calc(1rem+env(safe-area-inset-bottom))] pt-2 max-h-[70vh] overflow-y-auto"
            onClick={e => e.stopPropagation()}
          >
            <div className="w-10 h-1 bg-gray-200 rounded-full mx-auto mb-2" />
            <p className="px-4 pb-2 text-xs font-semibold text-gray-400 uppercase tracking-wider">More</p>
            <div className="grid grid-cols-3 gap-1 px-2">
              {overflowTabs.map(tab => {
                const isActive = activeTab === tab.id;
                return (
                  <button
                    key={tab.id}
                    onClick={() => go(tab.id)}
                    className={`flex flex-col items-center gap-1 py-3 rounded-xl transition-colors ${isActive ? 'bg-navy-50 text-navy-700' : 'text-gray-500 active:bg-gray-50'}`}
                  >
                    <span className={isActive ? 'text-navy-600' : 'text-gray-400'}>{tab.icon}</span>
                    <span className="text-[11px] font-medium">{tab.label}</span>
                    {progress[tab.id] === 'done' && <span className="w-1 h-1 rounded-full bg-teal-500" />}
                  </button>
                );
              })}
            </div>
          </div>
        </div>
      )}

      {/* Fixed bottom nav bar */}
      <nav
        className="sm:hidden fixed bottom-0 inset-x-0 z-30 bg-white border-t border-gray-200 flex items-stretch"
        style={{ paddingBottom: 'env(safe-area-inset-bottom)' }}
      >
        {primaryTabs.map(tab => {
          const isActive = activeTab === tab.id;
          return (
            <button
              key={tab.id}
              onClick={() => go(tab.id)}
              className={`flex-1 flex flex-col items-center justify-center gap-0.5 py-2 min-h-[3.25rem] transition-colors ${isActive ? 'text-navy-700' : 'text-gray-400'}`}
            >
              <span className="relative">
                {tab.icon}
                {progress[tab.id] === 'done' && <span className="absolute -top-0.5 -right-1 w-1.5 h-1.5 rounded-full bg-teal-500" />}
              </span>
              <span className="text-[10px] font-medium leading-none">{tab.label}</span>
            </button>
          );
        })}
        <button
          onClick={() => setMoreOpen(true)}
          className={`flex-1 flex flex-col items-center justify-center gap-0.5 py-2 min-h-[3.25rem] transition-colors ${moreOpen ? 'text-navy-700' : 'text-gray-400'}`}
        >
          <svg className="w-4 h-4" fill="none" viewBox="0 0 24 24" stroke="currentColor"><path strokeLinecap="round" strokeLinejoin="round" strokeWidth={1.5} d="M4 6h16M4 12h16M4 18h16" /></svg>
          <span className="text-[10px] font-medium leading-none">More</span>
        </button>
      </nav>
    </>
  );
};
