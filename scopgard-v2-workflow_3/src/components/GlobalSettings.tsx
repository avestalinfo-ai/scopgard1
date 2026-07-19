import React, { useState } from 'react';
import { useApp, CURRENCIES } from '../context/AppContext';
import { CompanyProfilePanel } from './CompanyProfile';
import type { Currency, DisplayMode } from '../context/AppContext';

const DISPLAY_MODES: { id: DisplayMode; label: string; icon: string; desc: string }[] = [
  { id: 'summary',   label: 'Summary',   icon: '📋', desc: 'Key totals only' },
  { id: 'detailed',  label: 'Detailed',  icon: '📊', desc: 'Full breakdown' },
  { id: 'quotation', label: 'Quotation', icon: '📝', desc: 'Client-ready quote' },
  { id: 'invoice',   label: 'Invoice',   icon: '🧾', desc: 'Invoice format' },
];

type SettingsTab = 'display' | 'company';

export const GlobalSettings: React.FC = () => {
  const { settingsOpen, setSettingsOpen, currency, setCurrency, unitSystem, setUnitSystem, displayMode, setDisplayMode } = useApp();
  const [activeTab, setActiveTab] = useState<SettingsTab>('display');

  if (!settingsOpen) return null;

  return (
    <div className="fixed inset-0 z-50 flex items-start justify-end pt-12 pr-4" onClick={() => setSettingsOpen(false)}>
      <div
        className="bg-white rounded-2xl shadow-2xl border border-gray-100 w-84 max-h-[88vh] flex flex-col overflow-hidden"
        style={{ width: 340 }}
        onClick={e => e.stopPropagation()}
      >
        {/* Header */}
        <div className="px-5 py-3.5 bg-gradient-to-r from-navy-800 to-navy-700 flex items-center justify-between flex-shrink-0">
          <div className="flex items-center gap-2">
            <svg className="w-4 h-4 text-teal-400" fill="none" viewBox="0 0 24 24" stroke="currentColor">
              <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={1.5} d="M10.325 4.317c.426-1.756 2.924-1.756 3.35 0a1.724 1.724 0 002.573 1.066c1.543-.94 3.31.826 2.37 2.37a1.724 1.724 0 001.065 2.572c1.756.426 1.756 2.924 0 3.35a1.724 1.724 0 00-1.066 2.573c.94 1.543-.826 3.31-2.37 2.37a1.724 1.724 0 00-2.572 1.065c-.426 1.756-2.924 1.756-3.35 0a1.724 1.724 0 00-2.573-1.066c-1.543.94-3.31-.826-2.37-2.37a1.724 1.724 0 00-1.065-2.572c-1.756-.426-1.756-2.924 0-3.35a1.724 1.724 0 001.066-2.573c-.94-1.543.826-3.31 2.37-2.37.996.608 2.296.07 2.572-1.065z" />
              <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={1.5} d="M15 12a3 3 0 11-6 0 3 3 0 016 0z" />
            </svg>
            <span className="text-white text-sm font-semibold">Setup</span>
          </div>
          <button onClick={() => setSettingsOpen(false)} className="text-navy-300 hover:text-white p-1 rounded-lg hover:bg-navy-700 transition-colors">
            <svg className="w-4 h-4" fill="none" viewBox="0 0 24 24" stroke="currentColor"><path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M6 18L18 6M6 6l12 12" /></svg>
          </button>
        </div>

        {/* Tab switcher */}
        <div className="flex border-b border-gray-100 flex-shrink-0 bg-gray-50">
          {([['display', '⚙️ Display & Units'], ['company', '🏢 Company Profile']] as [SettingsTab, string][]).map(([id, label]) => (
            <button
              key={id}
              onClick={() => setActiveTab(id)}
              className={`flex-1 py-2.5 text-xs font-medium transition-all border-b-2 ${
                activeTab === id
                  ? 'border-navy-600 text-navy-700 bg-white'
                  : 'border-transparent text-gray-500 hover:text-gray-700'
              }`}
            >
              {label}
            </button>
          ))}
        </div>

        {/* Scrollable content */}
        <div className="flex-1 overflow-y-auto p-4 space-y-5">

          {activeTab === 'display' && (
            <>
              {/* Currency */}
              <div>
                <p className="text-xs font-semibold text-gray-400 uppercase tracking-wider mb-2">Currency</p>
                <div className="grid grid-cols-2 gap-1.5">
                  {Object.values(CURRENCIES).map(c => (
                    <button
                      key={c.code}
                      onClick={() => setCurrency(c.code as Currency)}
                      className={`flex items-center gap-2 px-3 py-2.5 rounded-xl border-2 text-left transition-all
                        ${currency === c.code ? 'border-navy-600 bg-navy-50' : 'border-gray-100 hover:border-gray-200 bg-gray-50'}`}
                    >
                      <span className={`text-lg font-bold ${currency === c.code ? 'text-navy-700' : 'text-gray-400'}`}>{c.symbol}</span>
                      <div>
                        <p className={`text-xs font-semibold leading-none ${currency === c.code ? 'text-navy-700' : 'text-gray-600'}`}>{c.code}</p>
                        <p className="text-xs text-gray-400 leading-none mt-0.5">{c.name.split(' ')[0]}</p>
                      </div>
                    </button>
                  ))}
                </div>
              </div>

              {/* Unit System */}
              <div>
                <p className="text-xs font-semibold text-gray-400 uppercase tracking-wider mb-2">Unit System</p>
                <div className="grid grid-cols-2 gap-1.5">
                  {([
                    { id: 'metric' as const, label: 'Metric' },
                    { id: 'imperial' as const, label: 'Imperial' },
                  ]).map(u => (
                    <button
                      key={u.id}
                      onClick={() => setUnitSystem(u.id)}
                      className={`flex flex-col items-start px-3 py-2.5 rounded-xl border-2 text-left transition-all
                        ${unitSystem === u.id ? 'border-navy-600 bg-navy-50' : 'border-gray-100 hover:border-gray-200 bg-gray-50'}`}
                    >
                      <p className={`text-xs font-semibold leading-none ${unitSystem === u.id ? 'text-navy-700' : 'text-gray-600'}`}>{u.label}</p>
                      <p className="text-xs text-gray-400 leading-none mt-1">{u.id === 'metric' ? 'm² · m' : 'ft² · ft'}</p>
                    </button>
                  ))}
                </div>
              </div>

              {/* Display Mode */}
              <div>
                <p className="text-xs font-semibold text-gray-400 uppercase tracking-wider mb-2">Display Mode</p>
                <div className="space-y-1.5">
                  {DISPLAY_MODES.map(m => (
                    <button
                      key={m.id}
                      onClick={() => setDisplayMode(m.id)}
                      className={`w-full flex items-center gap-3 px-3 py-2.5 rounded-xl border-2 text-left transition-all
                        ${displayMode === m.id ? 'border-navy-600 bg-navy-50' : 'border-gray-100 bg-gray-50 hover:border-gray-200'}`}
                    >
                      <span className="text-base">{m.icon}</span>
                      <div className="flex-1">
                        <p className={`text-xs font-semibold ${displayMode === m.id ? 'text-navy-700' : 'text-gray-600'}`}>{m.label}</p>
                        <p className="text-xs text-gray-400">{m.desc}</p>
                      </div>
                      {displayMode === m.id && (
                        <svg className="w-4 h-4 text-navy-600" fill="none" viewBox="0 0 24 24" stroke="currentColor"><path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2.5} d="M5 13l4 4L19 7" /></svg>
                      )}
                    </button>
                  ))}
                </div>
              </div>

              {/* Keyboard shortcuts */}
              <div>
                <p className="text-xs font-semibold text-gray-400 uppercase tracking-wider mb-2">Keyboard Shortcuts</p>
                <div className="space-y-1.5 bg-gray-50 rounded-xl p-3">
                  {[
                    ['Ctrl+S', 'Save snapshot'],
                    ['Ctrl+P', 'Go to Summary'],
                    ['1–7',    'Switch tabs'],
                  ].map(([key, desc]) => (
                    <div key={key} className="flex items-center justify-between">
                      <span className="text-xs text-gray-600">{desc}</span>
                      <kbd className="text-xs bg-white border border-gray-200 rounded px-1.5 py-0.5 font-mono text-gray-700 shadow-sm">{key}</kbd>
                    </div>
                  ))}
                </div>
              </div>
            </>
          )}

          {activeTab === 'company' && <CompanyProfilePanel />}
        </div>
      </div>
    </div>
  );
};
