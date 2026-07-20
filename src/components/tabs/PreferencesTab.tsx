import React, { useState } from 'react';
import { useTheme, THEMES } from '../../context/ThemeContext';
import { useApp } from '../../context/AppContext';
import { useStore } from '../../store';
import { SectionCard } from '../FormField';
import { Button, Toggle, Badge } from '../shared/UI';
import { LegalDocsModal } from '../legal/LegalDocsModal';
import type { ThemeId } from '../../context/ThemeContext';

type Density = 'compact' | 'comfortable' | 'spacious';

const DENSITY_OPTIONS: { id: Density; label: string; desc: string; py: string }[] = [
  { id: 'compact',     label: 'Compact',     desc: 'Maximum data density', py: 'py-1' },
  { id: 'comfortable', label: 'Comfortable', desc: 'Balanced default',      py: 'py-2' },
  { id: 'spacious',    label: 'Spacious',    desc: 'Relaxed layout',        py: 'py-3' },
];

const SHORTCUTS = [
  { key: 'Ctrl + S',   desc: 'Save snapshot' },
  { key: 'Ctrl + P',   desc: 'Go to Summary tab' },
  { key: '1 – 7',      desc: 'Switch between tabs' },
  { key: 'Esc',        desc: 'Close modal / panel' },
];

export const PreferencesTab: React.FC = () => {
  const { themeId, setTheme, theme, isDark } = useTheme();
  const { unitSystem, setUnitSystem, displayMode, setDisplayMode } = useApp();
  const { company, updateCompany, can } = useStore();
  const canEdit = can('editCompanyProfile');
  const [legalDoc, setLegalDoc] = useState<'terms' | 'privacy' | 'dpa' | null>(null);

  const [density, setDensity] = useState<Density>(() =>
    (localStorage.getItem('scopgard-density') as Density) ?? 'comfortable'
  );
  const [showAnimations, setShowAnimations] = useState(() =>
    localStorage.getItem('scopgard-animations') !== 'false'
  );
  const [autoSave, setAutoSave] = useState(() =>
    localStorage.getItem('scopgard-autosave') !== 'false'
  );
  const [savedFeedback, setSavedFeedback] = useState(false);

  const handleDensity = (d: Density) => {
    setDensity(d);
    localStorage.setItem('scopgard-density', d);
    document.documentElement.dataset.density = d;
  };

  const handleAnimations = (v: boolean) => {
    setShowAnimations(v);
    localStorage.setItem('scopgard-animations', String(v));
    document.documentElement.classList.toggle('no-animations', !v);
  };

  const handleAutoSave = (v: boolean) => {
    setAutoSave(v);
    localStorage.setItem('scopgard-autosave', String(v));
  };

  const handleSave = () => {
    setSavedFeedback(true);
    setTimeout(() => setSavedFeedback(false), 1500);
  };

  return (
    <div className="p-4 space-y-5 max-w-4xl mx-auto h-full overflow-y-auto">
      {/* Header */}
      <div className="flex items-center justify-between">
        <div>
          <h2 className="text-sm font-bold text-gray-800">User Preferences</h2>
          <p className="text-xs text-gray-400 mt-0.5">Personalise your Scopgard workspace — settings saved to your browser</p>
        </div>
        <Button variant="success" size="sm" onClick={handleSave} loading={savedFeedback}>
          {savedFeedback ? '✓ Saved' : 'Save Preferences'}
        </Button>
      </div>

      <div className="grid lg:grid-cols-2 gap-5">
        {/* ── THEME ─────────────────────────────────────────────────────────── */}
        <SectionCard title="Colour Theme" subtitle="Choose your workspace aesthetic" accent="teal"
          icon={<svg className="w-3.5 h-3.5" fill="none" viewBox="0 0 24 24" stroke="currentColor"><path strokeLinecap="round" strokeLinejoin="round" strokeWidth={1.5} d="M7 21a4 4 0 01-4-4V5a2 2 0 012-2h4a2 2 0 012 2v12a4 4 0 01-4 4zm0 0h12a2 2 0 002-2v-4a2 2 0 00-2-2h-2.343M11 7.343l1.657-1.657a2 2 0 012.828 0l2.829 2.829a2 2 0 010 2.828l-8.486 8.485M7 17h.01"/></svg>}
        >
          <div className="grid grid-cols-1 gap-2">
            {(Object.values(THEMES) as typeof THEMES[ThemeId][]).map(t => {
              const isActive = t.id === themeId;
              return (
                <button
                  key={t.id}
                  onClick={() => setTheme(t.id as ThemeId)}
                  className={`flex items-center gap-3 p-3 rounded-xl border-2 text-left transition-all hover:shadow-sm
                    ${isActive ? 'border-navy-600 shadow-sm' : 'border-gray-100 hover:border-gray-200'}`}
                  style={isActive ? { borderColor: t.preview.accent } : {}}
                >
                  {/* Colour preview swatch */}
                  <div className="flex gap-1 flex-shrink-0">
                    <div className="w-8 h-8 rounded-lg flex-shrink-0 flex overflow-hidden shadow-sm border border-black/5">
                      <div className="w-1/2 h-full" style={{ background: t.preview.sidebar }} />
                      <div className="w-1/2 h-full" style={{ background: t.preview.bg }} />
                    </div>
                    <div className="w-3 h-8 rounded-md flex-shrink-0" style={{ background: t.preview.accent }} />
                  </div>
                  <div className="flex-1 min-w-0">
                    <p className="text-xs font-semibold text-gray-800">{t.name}</p>
                    <p className="text-xs text-gray-400">{t.description}</p>
                  </div>
                  {isActive && (
                    <svg className="w-4 h-4 flex-shrink-0" fill="none" viewBox="0 0 24 24" stroke="currentColor"
                      style={{ color: t.preview.accent }}>
                      <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2.5} d="M5 13l4 4L19 7" />
                    </svg>
                  )}
                </button>
              );
            })}
          </div>
        </SectionCard>

        <div className="space-y-5">
          {/* ── UNITS ───────────────────────────────────────────────────────── */}
          <SectionCard title="Unit System" subtitle="All figures are captured and displayed in metric" accent="blue"
            icon={<svg className="w-3.5 h-3.5" fill="none" viewBox="0 0 24 24" stroke="currentColor"><path strokeLinecap="round" strokeLinejoin="round" strokeWidth={1.5} d="M3 6l3 1m0 0l-3 9a5.002 5.002 0 006.001 0M6 7l3 9M6 7l6-2m6 2l3-1m-3 1l-3 9a5.002 5.002 0 006.001 0M18 7l3 9m-3-9l-6-2m0-2v2m0 16V5m0 16H9m3 0h3"/></svg>}
          >
            <div className="grid grid-cols-1 gap-2">
              <div className="py-3 rounded-xl border-2 border-teal-500 bg-teal-50 text-teal-700 shadow-sm text-center text-xs font-medium">
                <p className="text-base mb-1">📏</p>
                <p className="font-semibold">Metric</p>
                <p className="text-xs opacity-70 mt-0.5">m · m² · kg · L</p>
              </div>
            </div>
          </SectionCard>

          {/* ── DISPLAY DENSITY ─────────────────────────────────────────────── */}
          <SectionCard title="Display Density" subtitle="Controls spacing and row height throughout the app" accent="purple">
            <div className="grid grid-cols-3 gap-2">
              {DENSITY_OPTIONS.map(d => (
                <button
                  key={d.id}
                  onClick={() => handleDensity(d.id)}
                  className={`py-3 px-2 rounded-xl border-2 text-center transition-all
                    ${density === d.id
                      ? 'border-purple-500 bg-purple-50 text-purple-700 shadow-sm'
                      : 'border-gray-100 bg-gray-50 text-gray-500 hover:border-gray-200'
                    }`}
                >
                  {/* Density preview lines */}
                  <div className="flex flex-col gap-0.5 items-center mb-2">
                    {[...Array(d.id === 'compact' ? 4 : d.id === 'comfortable' ? 3 : 2)].map((_, i) => (
                      <div key={i} className={`w-8 h-1 rounded-full ${density === d.id ? 'bg-purple-400' : 'bg-gray-300'}`} />
                    ))}
                  </div>
                  <p className="text-xs font-semibold">{d.label}</p>
                  <p className="text-xs opacity-70 mt-0.5">{d.desc}</p>
                </button>
              ))}
            </div>
          </SectionCard>

          {/* ── BEHAVIOUR ───────────────────────────────────────────────────── */}
          <SectionCard title="App Behaviour" accent="amber">
            <div className="space-y-3">
              <div className="flex items-center justify-between">
                <div>
                  <p className="text-xs font-medium text-gray-700">Smooth animations</p>
                  <p className="text-xs text-gray-400">Transitions on panels and charts</p>
                </div>
                <Toggle checked={showAnimations} onChange={handleAnimations} />
              </div>
              <div className="h-px bg-gray-100" />
              <div className="flex items-center justify-between">
                <div>
                  <p className="text-xs font-medium text-gray-700">Auto-save snapshots</p>
                  <p className="text-xs text-gray-400">Ctrl+S saves a timestamped snapshot</p>
                </div>
                <Toggle checked={autoSave} onChange={handleAutoSave} />
              </div>
            </div>
          </SectionCard>
        </div>

        {/* ── KEYBOARD SHORTCUTS ──────────────────────────────────────────────── */}
        <SectionCard title="Keyboard Shortcuts" subtitle="Quick actions across the app" accent="navy">
          <div className="space-y-2">
            {SHORTCUTS.map(s => (
              <div key={s.key} className="flex items-center justify-between py-1.5 border-b border-gray-50 last:border-0">
                <span className="text-xs text-gray-600">{s.desc}</span>
                <kbd className="text-xs bg-gray-100 border border-gray-200 rounded-lg px-2 py-1 font-mono text-gray-700 shadow-sm">{s.key}</kbd>
              </div>
            ))}
          </div>
        </SectionCard>

        {/* ── COMPANY PROFILE ─────────────────────────────────────────────────── */}
        <SectionCard title="Company Profile" subtitle="Appears on all generated invoices" accent="teal"
          icon={<svg className="w-3.5 h-3.5" fill="none" viewBox="0 0 24 24" stroke="currentColor"><path strokeLinecap="round" strokeLinejoin="round" strokeWidth={1.5} d="M19 21V5a2 2 0 00-2-2H7a2 2 0 00-2 2v16m14 0h2m-2 0h-5m-9 0H3m2 0h5M9 7h1m-1 4h1m4-4h1m-1 4h1m-2 10v-5a1 1 0 011-1h2a1 1 0 011 1v5m-4 0h4"/></svg>}
        >
          {/* Logo upload */}
          <div className="flex items-center gap-3 mb-3 p-3 bg-gray-50 rounded-xl border border-gray-100">
            <div className="w-14 h-14 rounded-xl border-2 border-dashed border-gray-200 flex items-center justify-center bg-white overflow-hidden flex-shrink-0">
              {company.logo
                ? <img src={company.logo} alt="Logo" className="w-full h-full object-contain p-1" />
                : <svg className="w-6 h-6 text-gray-300" fill="none" viewBox="0 0 24 24" stroke="currentColor"><path strokeLinecap="round" strokeLinejoin="round" strokeWidth={1} d="M4 16l4.586-4.586a2 2 0 012.828 0L16 16m-2-2l1.586-1.586a2 2 0 012.828 0L20 14m-6-6h.01M6 20h12a2 2 0 002-2V6a2 2 0 00-2-2H6a2 2 0 00-2 2v12a2 2 0 002 2z"/></svg>
              }
            </div>
            <div className="flex-1">
              <p className="text-xs font-semibold text-gray-700">{company.logo ? 'Logo uploaded' : 'No logo yet'}</p>
              <p className="text-xs text-gray-400 mb-1">PNG, JPG, SVG · max 2MB · shown in invoice headers</p>
              {canEdit && (
                <div className="flex gap-2">
                  <label className="cursor-pointer text-xs bg-white border border-gray-200 hover:border-gray-300 text-gray-600 px-2 py-1 rounded-lg transition-colors">
                    {company.logo ? 'Change Logo' : 'Upload Logo'}
                    <input type="file" accept="image/*" className="hidden" onChange={e => {
                      const file = e.target.files?.[0];
                      if (!file || !file.type.startsWith('image/') || file.size > 2097152) {
                        alert('Image must be under 2MB'); return;
                      }
                      const reader = new FileReader();
                      reader.onload = ev => updateCompany({ logo: ev.target?.result as string });
                      reader.readAsDataURL(file);
                    }} />
                  </label>
                  {company.logo && (
                    <button onClick={() => updateCompany({ logo: null })}
                      className="text-xs text-red-400 hover:text-red-600 px-2 py-1 rounded-lg hover:bg-red-50 transition-colors">
                      Remove
                    </button>
                  )}
                </div>
              )}
            </div>
          </div>

          {/* Company fields */}
          <div className="space-y-2">
            {[
              { key: 'name',        label: 'Company Name',  placeholder: 'Avescor Limited' },
              { key: 'tagline',     label: 'Tagline',       placeholder: 'Corrosion Engineering...' },
              { key: 'address',     label: 'Address',       placeholder: '14 Aba Road, Port Harcourt' },
              { key: 'phone',       label: 'Phone',         placeholder: '+234 803 000 0000' },
              { key: 'email',       label: 'Email',         placeholder: 'info@avescor.com.ng' },
              { key: 'website',     label: 'Website',       placeholder: 'www.avescor.com.ng' },
              { key: 'rcNumber',    label: 'RC Number',     placeholder: 'RC 1234567' },
              { key: 'bankName',    label: 'Bank Name',     placeholder: 'First Bank of Nigeria' },
              { key: 'accountName', label: 'Account Name',  placeholder: 'Avescor Limited' },
              { key: 'accountNumber',label:'Account No.',   placeholder: '3012345678' },
            ].map(field => (
              <div key={field.key}>
                <label className="block text-xs text-gray-500 mb-0.5">{field.label}</label>
                <input
                  value={(company as any)[field.key] ?? ''}
                  onChange={e => canEdit && updateCompany({ [field.key]: e.target.value })}
                  readOnly={!canEdit}
                  placeholder={field.placeholder}
                  className={`w-full border rounded-lg text-xs px-2.5 py-1.5 focus:outline-none focus:ring-2 focus:ring-navy-500 transition-all
                    ${canEdit ? 'border-gray-200 bg-white hover:border-gray-300' : 'border-gray-100 bg-gray-50 text-gray-500 cursor-default'}`}
                />
              </div>
            ))}
            {/* Payment terms */}
            <div>
              <label className="block text-xs text-gray-500 mb-0.5">Payment Terms</label>
              <textarea
                value={company.paymentTerms ?? ''}
                onChange={e => canEdit && updateCompany({ paymentTerms: e.target.value })}
                readOnly={!canEdit}
                rows={2}
                className={`w-full border rounded-lg text-xs px-2.5 py-1.5 focus:outline-none focus:ring-2 focus:ring-navy-500 transition-all resize-none
                  ${canEdit ? 'border-gray-200 bg-white hover:border-gray-300' : 'border-gray-100 bg-gray-50 text-gray-500 cursor-default'}`}
              />
            </div>
          </div>
          {canEdit && (
            <Button variant="success" size="sm" className="w-full justify-center mt-2" onClick={handleSave}>
              {savedFeedback ? '✓ Saved' : 'Save Company Profile'}
            </Button>
          )}
        </SectionCard>
      </div>

      {/* App info footer */}
      <div className="flex items-center justify-between p-3 bg-gray-50 rounded-xl border border-gray-100">
        <div>
          <p className="text-xs font-semibold text-gray-700">Scopgard EPC</p>
          <p className="text-xs text-gray-400">v1.0</p>
        </div>
        <div className="flex gap-2">
          <Badge color="teal">React 18</Badge>
          <Badge color="navy">TypeScript</Badge>
          <Badge color="blue">Recharts</Badge>
        </div>
      </div>

      {/* Legal footnote — the same documents shown at sign-up, kept
          discoverable afterward rather than only appearing once. */}
      <p className="text-center text-xs text-gray-400 pb-2">
        <button onClick={() => setLegalDoc('terms')} className="hover:text-navy-600 hover:underline">Terms &amp; Conditions</button>
        {' · '}
        <button onClick={() => setLegalDoc('privacy')} className="hover:text-navy-600 hover:underline">Privacy Policy</button>
        {' · '}
        <button onClick={() => setLegalDoc('dpa')} className="hover:text-navy-600 hover:underline">Data Processing Agreement</button>
      </p>
      {legalDoc && <LegalDocsModal initialDoc={legalDoc} onClose={() => setLegalDoc(null)} />}
    </div>
  );
};
