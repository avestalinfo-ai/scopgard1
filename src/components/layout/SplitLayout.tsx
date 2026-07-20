import React, { useRef, useCallback } from 'react';

interface SplitLayoutProps {
  left: React.ReactNode;
  right: React.ReactNode;
  toolbar?: React.ReactNode;
}

// Scroll button — appears fixed at bottom of each panel
const PanelScrollBtn: React.FC<{ panelRef: React.RefObject<HTMLDivElement | null> }> = ({ panelRef }) => {
  const scrollTo = useCallback((dir: 'top' | 'bottom') => {
    panelRef.current?.scrollTo({ top: dir === 'top' ? 0 : 99999, behavior: 'smooth' });
  }, [panelRef]);

  return (
    <div className="absolute bottom-3 right-3 flex flex-col gap-1 z-10">
      <button onClick={() => scrollTo('top')} title="Scroll to top"
        className="w-7 h-7 flex items-center justify-center bg-white border border-gray-200 rounded-lg shadow-sm text-gray-400 hover:text-gray-700 hover:border-gray-300 transition-all hover:shadow-md">
        <svg className="w-3.5 h-3.5" fill="none" viewBox="0 0 24 24" stroke="currentColor">
          <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M5 15l7-7 7 7" />
        </svg>
      </button>
      <button onClick={() => scrollTo('bottom')} title="Scroll to bottom"
        className="w-7 h-7 flex items-center justify-center bg-white border border-gray-200 rounded-lg shadow-sm text-gray-400 hover:text-gray-700 hover:border-gray-300 transition-all hover:shadow-md">
        <svg className="w-3.5 h-3.5" fill="none" viewBox="0 0 24 24" stroke="currentColor">
          <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M19 9l-7 7-7-7" />
        </svg>
      </button>
    </div>
  );
};

export const SplitLayout: React.FC<SplitLayoutProps> = ({ left, right, toolbar }) => {
  const leftRef  = useRef<HTMLDivElement>(null);
  const rightRef = useRef<HTMLDivElement>(null);

  return (
    <div className="flex flex-col lg:flex-row h-full min-h-0">
      {/* ── LEFT — Input Panel ── */}
      <div className="w-full lg:w-[46%] flex-shrink-0 border-b lg:border-b-0 lg:border-r border-gray-100 flex flex-col min-h-0">
        <div ref={leftRef} className="flex-1 overflow-y-auto p-3 space-y-3 relative scroll-smooth">
          {left}
          <PanelScrollBtn panelRef={leftRef} />
        </div>
        {toolbar && <div className="flex-shrink-0">{toolbar}</div>}
      </div>

      {/* ── RIGHT — Display Panel ── */}
      <div className="w-full lg:flex-1 flex flex-col min-h-0" style={{ backgroundColor: 'var(--color-split-right, #f8fafc)' }}>
        <div ref={rightRef} className="flex-1 overflow-y-auto p-3 space-y-3 relative scroll-smooth">
          {right}
          <PanelScrollBtn panelRef={rightRef} />
        </div>
      </div>
    </div>
  );
};

export const PanelLabel: React.FC<{ label: string; icon?: React.ReactNode; right?: React.ReactNode }> = ({ label, icon, right }) => (
  <div className="flex items-center justify-between py-1 px-1 mb-1">
    <div className="flex items-center gap-1.5 text-xs font-semibold text-gray-400 uppercase tracking-wider">
      {icon}{label}
    </div>
    {right}
  </div>
);
