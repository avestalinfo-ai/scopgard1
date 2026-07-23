import React, { useState, useRef, useEffect } from 'react';
import { Search, ChevronDown, Check } from 'lucide-react';
import { CURRENCIES } from '../../context/AppContext';
import type { Currency } from '../../context/AppContext';

interface Props {
  value: Currency;
  onChange: (c: Currency) => void;
  disabled?: boolean;
}

export const CurrencySelect: React.FC<Props> = ({ value, onChange, disabled }) => {
  const [open, setOpen] = useState(false);
  const [query, setQuery] = useState('');
  const rootRef = useRef<HTMLDivElement>(null);
  const searchRef = useRef<HTMLInputElement>(null);

  const selected = CURRENCIES[value];
  const all = Object.values(CURRENCIES);
  const filtered = query.trim()
    ? all.filter(c =>
        c.code.toLowerCase().includes(query.toLowerCase()) ||
        c.name.toLowerCase().includes(query.toLowerCase()))
    : all;

  useEffect(() => {
    if (!open) return;
    const onClick = (e: MouseEvent) => {
      if (rootRef.current && !rootRef.current.contains(e.target as Node)) setOpen(false);
    };
    document.addEventListener('mousedown', onClick);
    return () => document.removeEventListener('mousedown', onClick);
  }, [open]);

  useEffect(() => {
    if (open) {
      setQuery('');
      // Focus the search box right as the panel opens, so typing works immediately.
      setTimeout(() => searchRef.current?.focus(), 0);
    }
  }, [open]);

  return (
    <div ref={rootRef} className="relative">
      <button
        type="button"
        disabled={disabled}
        onClick={() => setOpen(o => !o)}
        className={`w-full flex items-center justify-between gap-2 border border-gray-200 rounded-lg text-xs px-2.5 py-1.5 bg-white
          hover:border-gray-300 transition-all focus:outline-none focus:ring-2 focus:ring-navy-500
          ${disabled ? 'opacity-60 cursor-not-allowed' : ''}`}
      >
        <span className="flex items-center gap-1.5 truncate">
          <span className="font-semibold text-gray-700">{selected.symbol}</span>
          <span className="text-gray-700">{selected.code}</span>
          <span className="text-gray-400 truncate">— {selected.name}</span>
        </span>
        <ChevronDown className={`w-3.5 h-3.5 text-gray-400 flex-shrink-0 transition-transform ${open ? 'rotate-180' : ''}`} />
      </button>

      {open && (
        <div className="absolute z-30 mt-1 w-full min-w-[220px] bg-white border border-gray-200 rounded-xl shadow-lg overflow-hidden">
          <div className="p-2 border-b border-gray-100">
            <div className="relative">
              <Search className="w-3.5 h-3.5 text-gray-300 absolute left-2 top-1/2 -translate-y-1/2" />
              <input
                ref={searchRef}
                value={query}
                onChange={e => setQuery(e.target.value)}
                placeholder="Search currency or code…"
                className="w-full pl-7 pr-2 py-1.5 text-xs border border-gray-200 rounded-lg focus:outline-none focus:ring-2 focus:ring-navy-500"
              />
            </div>
          </div>
          <div className="max-h-56 overflow-y-auto py-1">
            {filtered.length === 0 && <p className="text-xs text-gray-400 text-center py-3">No currencies match "{query}"</p>}
            {filtered.map(c => (
              <button
                key={c.code}
                type="button"
                onClick={() => { onChange(c.code as Currency); setOpen(false); }}
                className={`w-full flex items-center gap-2 px-3 py-1.5 text-left text-xs hover:bg-gray-50 transition-colors
                  ${c.code === value ? 'bg-navy-50' : ''}`}
              >
                <span className="font-semibold text-gray-700 w-8 flex-shrink-0">{c.symbol}</span>
                <span className={`font-medium flex-shrink-0 ${c.code === value ? 'text-navy-700' : 'text-gray-700'}`}>{c.code}</span>
                <span className="text-gray-400 truncate flex-1">{c.name}</span>
                {c.code === value && <Check className="w-3.5 h-3.5 text-teal-600 flex-shrink-0" />}
              </button>
            ))}
          </div>
        </div>
      )}
    </div>
  );
};
