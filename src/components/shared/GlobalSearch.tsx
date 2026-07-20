import React, { useEffect, useMemo, useRef, useState } from 'react';
import { useStore } from '../../store';
import type { TabId } from '../../types';

interface SearchResult {
  id: string;
  title: string;
  subtitle: string;
  category: string;
  tab: TabId;
}

const CATEGORY_ORDER = ['Scopes', 'Painting', 'Insulation', 'Additional Scopes', 'Scaffolding', 'Resources', 'Team', 'Library'];
const TAB_ICON: Record<string, string> = {
  Scopes: 'M9 5H7a2 2 0 00-2 2v12a2 2 0 002 2h10a2 2 0 002-2V7a2 2 0 00-2-2h-2M9 5a2 2 0 002 2h2a2 2 0 002-2M9 5a2 2 0 012-2h2a2 2 0 012 2',
  Painting: 'M7 21h10a2 2 0 002-2V9.414a1 1 0 00-.293-.707l-5.414-5.414A1 1 0 0012.586 3H7a2 2 0 00-2 2v14a2 2 0 002 2z',
  Insulation: 'M4 6h16M4 12h16M4 18h16',
  'Additional Scopes': 'M12 9v3m0 0v3m0-3h3m-3 0H9m12 0a9 9 0 11-18 0 9 9 0 0118 0z',
  Scaffolding: 'M4 21V3m0 6h16M4 15h16M20 21V3M8 3v4m8-4v4M8 15v6m8-6v6',
  Resources: 'M17 20h5v-2a4 4 0 00-3-3.87M9 20H4v-2a4 4 0 013-3.87m6-4a4 4 0 11-8 0 4 4 0 018 0zm6 4a4 4 0 10-8 0',
  Team: 'M16 7a4 4 0 11-8 0 4 4 0 018 0zM12 14a7 7 0 00-7 7h14a7 7 0 00-7-7z',
  Library: 'M12 6.253v13m0-13C10.832 5.477 9.246 5 7.5 5S4.168 5.477 3 6.253v13C4.168 18.477 5.754 18 7.5 18s4.332.477 5.5 1.253m0-13C13.168 5.477 14.754 5 16.5 5c1.746 0 3.332.477 4.5 1.253v13C19.832 18.477 18.246 18 16.5 18c-1.746 0-3.332.477-4.5 1.253',
};

export const GlobalSearch: React.FC<{ open: boolean; onClose: () => void }> = ({ open, onClose }) => {
  const { project, employees, projectLibrary, setTab } = useStore();
  const [query, setQuery] = useState('');
  const [activeIdx, setActiveIdx] = useState(0);
  const inputRef = useRef<HTMLInputElement>(null);

  useEffect(() => { if (open) { setQuery(''); setActiveIdx(0); setTimeout(() => inputRef.current?.focus(), 30); } }, [open]);

  const index: SearchResult[] = useMemo(() => {
    const rows: SearchResult[] = [];
    project.scopes.forEach(s => rows.push({ id: `scope-${s.id}`, title: s.name, subtitle: s.description || s.areaQtyRef || 'Scope', category: 'Scopes', tab: s.tab }));
    project.paintingItems.forEach(p => rows.push({ id: `pi-${p.id}`, title: p.description || 'Untitled item', subtitle: `${p.surfaceArea} m² · ${p.blastStandard}`, category: 'Painting', tab: 'painting' }));
    project.insulationItems.forEach(i => rows.push({ id: `in-${i.id}`, title: i.description || 'Untitled item', subtitle: `${i.itemType} · ${i.surfaceArea} m²`, category: 'Insulation', tab: 'insulation' }));
    project.additionalScopes.forEach(sc => {
      rows.push({ id: `as-${sc.id}`, title: sc.name, subtitle: sc.description || `${sc.items.length} item(s)`, category: 'Additional Scopes', tab: 'additional' });
      sc.items.forEach(it => rows.push({ id: `asi-${it.id}`, title: it.description || 'Untitled item', subtitle: `${sc.name} · ${it.quantity} ${it.unit}`, category: 'Additional Scopes', tab: 'additional' }));
    });
    (project.scaffoldScenarios ?? []).forEach(sc => rows.push({ id: `sf-${sc.id}`, title: sc.name, subtitle: sc.description || `${sc.systemType} · ${sc.dimensions.length}m × ${sc.dimensions.height}m`, category: 'Scaffolding', tab: 'scaffolding' }));
    project.resourceTeams.forEach(t => rows.push({ id: `rt-${t.id}`, title: t.name, subtitle: `${t.discipline} team`, category: 'Resources', tab: 'resources' }));
    employees.forEach(e => rows.push({ id: `emp-${e.id}`, title: e.name, subtitle: `${e.jobTitle} · ${e.department}`, category: 'Team', tab: 'hr' }));
    projectLibrary.forEach(p => rows.push({ id: `lib-${p.id}`, title: p.name, subtitle: `${p.clientName || 'Saved project'} · ${p.projectNumber || ''}`, category: 'Library', tab: 'library' }));
    return rows;
  }, [project, employees, projectLibrary]);

  const results = useMemo(() => {
    const q = query.trim().toLowerCase();
    if (!q) return index.slice(0, 40);
    return index.filter(r => r.title.toLowerCase().includes(q) || r.subtitle.toLowerCase().includes(q) || r.category.toLowerCase().includes(q)).slice(0, 60);
  }, [index, query]);

  const grouped = useMemo(() => {
    const g: Record<string, SearchResult[]> = {};
    results.forEach(r => { (g[r.category] ??= []).push(r); });
    return CATEGORY_ORDER.filter(c => g[c]?.length).map(c => ({ category: c, rows: g[c] }));
  }, [results]);

  const flat = useMemo(() => grouped.flatMap(g => g.rows), [grouped]);

  const go = (r: SearchResult) => { setTab(r.tab); onClose(); };

  const handleKeyDown = (e: React.KeyboardEvent) => {
    if (e.key === 'ArrowDown') { e.preventDefault(); setActiveIdx(i => Math.min(i + 1, flat.length - 1)); }
    else if (e.key === 'ArrowUp') { e.preventDefault(); setActiveIdx(i => Math.max(i - 1, 0)); }
    else if (e.key === 'Enter') { e.preventDefault(); if (flat[activeIdx]) go(flat[activeIdx]); }
    else if (e.key === 'Escape') { onClose(); }
  };

  if (!open) return null;

  return (
    <div className="fixed inset-0 z-[100] flex items-start justify-center pt-[12vh] px-4" onMouseDown={onClose}>
      <div className="absolute inset-0 bg-black/40 backdrop-blur-[1px]" />
      <div
        className="relative w-full max-w-xl bg-white rounded-2xl shadow-2xl border border-gray-200 overflow-hidden"
        onMouseDown={e => e.stopPropagation()}
      >
        <div className="flex items-center gap-2.5 px-4 py-3 border-b border-gray-100">
          <svg className="w-4 h-4 text-gray-400 flex-shrink-0" fill="none" viewBox="0 0 24 24" stroke="currentColor"><path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M21 21l-4.35-4.35M17 10a7 7 0 11-14 0 7 7 0 0114 0z" /></svg>
          <input
            ref={inputRef}
            value={query}
            onChange={e => { setQuery(e.target.value); setActiveIdx(0); }}
            onKeyDown={handleKeyDown}
            placeholder="Search painting items, scopes, scaffolding, team, library…"
            className="flex-1 text-sm outline-none placeholder-gray-300"
          />
          <kbd className="hidden sm:inline text-[10px] text-gray-400 bg-gray-100 px-1.5 py-0.5 rounded">Esc</kbd>
        </div>

        <div className="max-h-[60vh] overflow-y-auto py-1.5">
          {flat.length === 0 && (
            <div className="px-4 py-10 text-center text-xs text-gray-400">No matches for “{query}”.</div>
          )}
          {grouped.map(g => (
            <div key={g.category} className="mb-1">
              <p className="px-4 pt-2 pb-1 text-[10px] font-semibold text-gray-400 uppercase tracking-wider">{g.category}</p>
              {g.rows.map(r => {
                const idx = flat.indexOf(r);
                const isActive = idx === activeIdx;
                return (
                  <button
                    key={r.id}
                    onMouseEnter={() => setActiveIdx(idx)}
                    onClick={() => go(r)}
                    className={`w-full flex items-center gap-2.5 px-4 py-2 text-left transition-colors ${isActive ? 'bg-navy-50' : 'hover:bg-gray-50'}`}
                  >
                    <svg className={`w-3.5 h-3.5 flex-shrink-0 ${isActive ? 'text-navy-600' : 'text-gray-300'}`} fill="none" viewBox="0 0 24 24" stroke="currentColor">
                      <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={1.5} d={TAB_ICON[g.category] ?? TAB_ICON.Scopes} />
                    </svg>
                    <div className="min-w-0 flex-1">
                      <p className={`text-xs truncate ${isActive ? 'font-semibold text-navy-800' : 'font-medium text-gray-700'}`}>{r.title}</p>
                      <p className="text-[11px] text-gray-400 truncate">{r.subtitle}</p>
                    </div>
                  </button>
                );
              })}
            </div>
          ))}
        </div>

        <div className="flex items-center gap-3 px-4 py-2 border-t border-gray-100 text-[10px] text-gray-400">
          <span><kbd className="bg-gray-100 px-1 rounded">↑↓</kbd> navigate</span>
          <span><kbd className="bg-gray-100 px-1 rounded">↵</kbd> jump to tab</span>
          <span className="ml-auto">{flat.length} result{flat.length === 1 ? '' : 's'}</span>
        </div>
      </div>
    </div>
  );
};
