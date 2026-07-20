import React, { useState } from 'react';
import { useStore } from '../../store';
import { useTheme, THEMES } from '../../context/ThemeContext';
import { Button } from '../shared/UI';

const FEATURES = [
  { icon: '🎨', title: 'Painting & Coating', desc: 'Full coating system library, pipe SA calculator, NB→OD lookup, per-item cost breakdown' },
  { icon: '🌡',  title: 'Insulation',         desc: 'Spec library with presets, hot/cold service, material & jacketing selectors' },
  { icon: '👥', title: 'Resources',           desc: 'Personnel, Equipment & Resources with Daily / Per m² / Lump Sum cost views' },
  { icon: '📐', title: 'Unit Converter',      desc: 'Metric ↔ Imperial converters plus a 12-shape surface area calculator' },
  { icon: '📊', title: 'Live Charts',         desc: 'Split-screen — inputs left, live charts right — waterfall, donut, bar, area' },
  { icon: '🧾', title: 'Per-Section Invoices', desc: 'Generate PDF invoices for each discipline or full project with company logo' },
  { icon: '⚙️', title: 'VAT + Markup',        desc: 'Overhead, profit, contingency and optional VAT — all configurable per project' },
  { icon: '🎨', title: '5 Themes',            desc: 'Navy & Teal, Dark Pro, Slate Light, Mid Grey, Dark Grey' },
];

const TIPS = [
  { key: 'Ctrl+S', desc: 'Save a snapshot' },
  { key: 'Ctrl+P', desc: 'Jump to Summary' },
  { key: '1 – 9',  desc: 'Switch tabs' },
];

export const WelcomeModal: React.FC = () => {
  const { showWelcome, dismissWelcome, currentUser, openGettingStarted } = useStore();
  const { theme, themeId, setTheme } = useTheme();
  const [step, setStep] = useState<'welcome' | 'theme'>('welcome');
  const [dontShow, setDontShow] = useState(false);

  if (!showWelcome || !currentUser) return null;

  const handleGetStarted = () => {
    dismissWelcome();
    openGettingStarted(0);
  };

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center p-4">
      <div className="absolute inset-0 bg-black/50 backdrop-blur-sm" />
      <div className="relative bg-white rounded-2xl shadow-2xl w-full max-w-2xl overflow-hidden flex flex-col max-h-[90vh]">

        {/* ── Header ── */}
        <div className="bg-gradient-to-r from-navy-900 to-navy-700 px-6 py-5 flex-shrink-0">
          <div className="flex items-center gap-3">
            <div className="w-10 h-10 rounded-xl flex items-center justify-center flex-shrink-0 overflow-hidden bg-white">
              <img src="/logo-icon.png" alt="Scopgard" className="w-full h-full object-contain p-1"/>
            </div>
            <div>
              <h2 className="text-lg font-bold text-white">
                Welcome{currentUser.name ? `, ${currentUser.name.split(' ')[0]}` : ''}! 👋
              </h2>
              <p className="text-navy-300 text-xs">Scopgard EPC v1.0 — Estimation & Costing Platform</p>
            </div>
          </div>

          {/* Step pills */}
          <div className="flex gap-2 mt-4">
            {(['welcome','theme'] as const).map((s, i) => (
              <button key={s} onClick={() => setStep(s)}
                className={`flex items-center gap-1.5 px-3 py-1 rounded-full text-xs font-medium transition-all
                  ${step === s ? 'bg-teal-500 text-white' : 'bg-navy-800 text-navy-300 hover:bg-navy-700'}`}>
                <span className={`w-4 h-4 rounded-full flex items-center justify-center text-xs font-bold
                  ${step === s ? 'bg-white text-teal-600' : 'bg-navy-600 text-navy-300'}`}>{i+1}</span>
                {s === 'welcome' ? 'Overview' : 'Choose Theme'}
              </button>
            ))}
          </div>
        </div>

        {/* ── Scrollable body ── */}
        <div className="flex-1 overflow-y-auto">
          {step === 'welcome' && (
            <div className="p-5 space-y-4">
              {/* Feature grid */}
              <div className="grid grid-cols-2 gap-2.5">
                {FEATURES.map(f => (
                  <div key={f.title} className="flex items-start gap-2.5 p-3 bg-gray-50 rounded-xl border border-gray-100 hover:border-gray-200 transition-colors">
                    <span className="text-xl flex-shrink-0">{f.icon}</span>
                    <div>
                      <p className="text-xs font-semibold text-gray-800">{f.title}</p>
                      <p className="text-xs text-gray-500 mt-0.5 leading-relaxed">{f.desc}</p>
                    </div>
                  </div>
                ))}
              </div>

              {/* Keyboard shortcuts tip */}
              <div className="flex items-start gap-3 p-3 bg-teal-50 rounded-xl border border-teal-100">
                <span className="text-teal-500 mt-0.5">⌨️</span>
                <div>
                  <p className="text-xs font-semibold text-teal-800 mb-1.5">Keyboard shortcuts</p>
                  <div className="flex flex-wrap gap-3">
                    {TIPS.map(t => (
                      <div key={t.key} className="flex items-center gap-1.5">
                        <kbd className="text-xs bg-white border border-teal-200 rounded px-1.5 py-0.5 font-mono text-teal-700 shadow-sm">{t.key}</kbd>
                        <span className="text-xs text-teal-600">{t.desc}</span>
                      </div>
                    ))}
                  </div>
                </div>
              </div>

              {/* Role info */}
              <div className="p-3 bg-navy-50 rounded-xl border border-navy-100">
                <p className="text-xs text-navy-700">
                  You're signed in as <strong>{currentUser.name}</strong> with role <strong>{useStore.getState().roles[currentUser.roleId]?.label}</strong>.
                  Use the user switcher in the header to demo different roles.
                </p>
              </div>
            </div>
          )}

          {step === 'theme' && (
            <div className="p-5">
              <p className="text-xs text-gray-500 mb-3">Pick a colour theme — you can change this anytime in the Preferences tab.</p>
              <div className="space-y-2">
                {(Object.values(THEMES) as any[]).map((t: any) => {
                  const isActive = t.id === themeId;
                  return (
                    <button key={t.id} onClick={() => setTheme(t.id)}
                      className={`w-full flex items-center gap-3 p-3 rounded-xl border-2 text-left transition-all
                        ${isActive ? 'shadow-sm' : 'border-gray-100 hover:border-gray-200'}`}
                      style={isActive ? { borderColor: t.preview.accent, background: t.preview.bg + '22' } : {}}
                    >
                      <div className="flex gap-1 flex-shrink-0">
                        <div className="w-10 h-10 rounded-xl overflow-hidden shadow-sm border border-black/5 flex">
                          <div className="w-1/2 h-full" style={{ background: t.preview.sidebar }} />
                          <div className="w-1/2 h-full" style={{ background: t.preview.bg }} />
                        </div>
                        <div className="w-3 h-10 rounded-md" style={{ background: t.preview.accent }} />
                      </div>
                      <div className="flex-1">
                        <p className="text-sm font-semibold text-gray-800">{t.name}</p>
                        <p className="text-xs text-gray-400">{t.description}</p>
                      </div>
                      {isActive && (
                        <svg className="w-5 h-5 flex-shrink-0" fill="none" viewBox="0 0 24 24" stroke="currentColor"
                          style={{ color: t.preview.accent }}>
                          <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2.5} d="M5 13l4 4L19 7" />
                        </svg>
                      )}
                    </button>
                  );
                })}
              </div>
            </div>
          )}
        </div>

        {/* ── Footer ── */}
        <div className="px-5 py-4 border-t border-gray-100 flex items-center justify-between flex-shrink-0 bg-gray-50">
          <label className="flex items-center gap-2 cursor-pointer">
            <input type="checkbox" checked={dontShow} onChange={e => setDontShow(e.target.checked)}
              className="w-3.5 h-3.5 rounded border-gray-300 text-navy-600 focus:ring-navy-500" />
            <span className="text-xs text-gray-500">Don't show this again</span>
          </label>
          <div className="flex gap-2">
            {step === 'welcome' && (
              <Button variant="secondary" size="sm" onClick={() => setStep('theme')}>
                Choose Theme →
              </Button>
            )}
            {step === 'theme' && (
              <Button variant="ghost" size="sm" onClick={() => setStep('welcome')}>← Back</Button>
            )}
            <Button variant="primary" size="sm" onClick={handleGetStarted}>
              {step === 'theme' ? 'Start Estimating →' : 'Get Started →'}
            </Button>
          </div>
        </div>
      </div>
    </div>
  );
};
