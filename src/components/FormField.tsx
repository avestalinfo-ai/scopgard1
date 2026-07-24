import React from 'react';
import { useApp } from '../context/AppContext';

// ─── FIELD WRAPPER ────────────────────────────────────────────────────────────
interface FieldProps {
  label: string;
  hint?: string;
  error?: string;
  required?: boolean;
  children: React.ReactNode;
  className?: string;
  horizontal?: boolean;
}

export const Field: React.FC<FieldProps> = ({ label, hint, error, required, children, className = '', horizontal }) => (
  <div className={`${horizontal ? 'flex items-center gap-3' : 'flex flex-col gap-1'} ${className}`}>
    <label className={`text-xs font-medium text-gray-500 dark:text-navy-300 uppercase tracking-wide whitespace-nowrap ${horizontal ? 'w-28 flex-shrink-0' : ''}`}>
      {label}{required && <span className="text-red-400 ml-0.5">*</span>}
    </label>
    <div className="flex-1">
      {children}
      {error && <p className="text-xs text-red-500 mt-0.5">{error}</p>}
      {hint && !error && <p className="text-xs text-gray-400 dark:text-navy-400 mt-0.5">{hint}</p>}
    </div>
  </div>
);

// ─── TEXT INPUT ───────────────────────────────────────────────────────────────
interface TextInputProps extends Omit<React.InputHTMLAttributes<HTMLInputElement>, 'onChange'> {
  value: string;
  onChange: (v: string) => void;
  prefix?: string;
  suffix?: string;
  error?: boolean;
}

export const TextInput: React.FC<TextInputProps> = ({ value, onChange, prefix, suffix, error, className = '', ...props }) => (
  <div className="relative flex items-center">
    {prefix && <span className="absolute left-2.5 text-gray-400 dark:text-navy-400 text-xs pointer-events-none select-none">{prefix}</span>}
    <input
      value={value}
      onChange={e => onChange(e.target.value)}
      className={`w-full border rounded-lg text-sm text-gray-800 dark:text-navy-50 bg-white dark:bg-[var(--color-bg-input,#0d2359)] placeholder-gray-300 dark:placeholder-navy-500
        focus:outline-none focus:ring-2 focus:ring-navy-500 dark:focus:ring-teal-500 focus:border-transparent transition-all
        ${prefix ? 'pl-7' : 'pl-2.5'} ${suffix ? 'pr-8' : 'pr-2.5'} py-1.5
        ${error ? 'border-red-300 bg-red-50 dark:bg-red-950' : 'border-gray-200 dark:border-navy-700 hover:border-gray-300 dark:hover:border-navy-600'}
        ${props.readOnly ? 'bg-gray-50 dark:bg-navy-900 text-gray-500 dark:text-navy-400 cursor-default' : ''}
        ${className}`}
      {...props}
    />
    {suffix && <span className="absolute right-2.5 text-gray-400 dark:text-navy-400 text-xs pointer-events-none select-none">{suffix}</span>}
  </div>
);

// ─── NUMBER INPUT ─────────────────────────────────────────────────────────────
interface NumInputProps extends Omit<React.InputHTMLAttributes<HTMLInputElement>, 'onChange' | 'value'> {
  value: number;
  onChange: (v: number) => void;
  prefix?: string;
  suffix?: string;
  decimals?: number;
  error?: boolean;
}

// Internal hook: lets a number input go fully blank while being edited/typed,
// instead of snapping back to "0" after every keystroke deletion. Calculations
// still treat a blank field as 0; the field only re-syncs to the external value
// once it loses focus or the value changes programmatically (e.g. Reset).
//
// FIX: also enforces a minimum (0 by default) on the actual value. Previously
// the HTML `min` attribute alone did nothing to stop a value like "-5" from
// being typed and committed via onChange — `min` only affects the browser's
// spinner buttons/validity state, not keyboard input — so every numeric field
// in the app (costs, areas, rates, counts, %) could silently go negative.
// Pass `min={undefined}` explicitly to allow negative values where that's
// genuinely valid (there are currently no such fields in this app).
export function useBlankableNumber(value: number, onChange: (v: number) => void, integer = false, min: number | undefined = 0) {
  const [raw, setRaw] = React.useState<string>(value ? String(value) : '');
  const [focused, setFocused] = React.useState(false);
  React.useEffect(() => { if (!focused) setRaw(value ? String(value) : ''); }, [value, focused]);
  return {
    raw,
    onFocus: () => setFocused(true),
    onBlur: () => setFocused(false),
    onChange: (e: React.ChangeEvent<HTMLInputElement>) => {
      let v = e.target.value;
      // Strip a typed leading minus sign when negatives aren't allowed —
      // blank stays blank (allowed), but "-" / "-5" can never commit a
      // negative number.
      if ((min === undefined || min >= 0) && v.startsWith('-')) v = v.slice(1);
      setRaw(v);
      if (v === '' || v === '.') { onChange(0); return; }
      const n = integer ? parseInt(v, 10) : parseFloat(v);
      if (!isNaN(n)) onChange(min !== undefined && n < min ? min : n);
    },
  };
}

export const NumInput: React.FC<NumInputProps> = ({ value, onChange, prefix, suffix, decimals = 0, error, className = '', min, ...props }) => {
  const b = useBlankableNumber(value, onChange, false, min === undefined ? 0 : Number(min));
  return (
    <div className="relative flex items-center">
      {prefix && <span className="absolute left-2.5 text-gray-400 dark:text-navy-400 text-xs pointer-events-none select-none font-mono">{prefix}</span>}
      <input
        type="number"
        value={b.raw}
        placeholder="0"
        onFocus={b.onFocus}
        onBlur={b.onBlur}
        onChange={b.onChange}
        min={min}
        className={`w-full border rounded-lg text-sm text-gray-800 dark:text-navy-50 bg-white dark:bg-[var(--color-bg-input,#0d2359)] font-mono
          focus:outline-none focus:ring-2 focus:ring-navy-500 dark:focus:ring-teal-500 focus:border-transparent transition-all
          ${prefix ? 'pl-7' : 'pl-2.5'} ${suffix ? 'pr-8' : 'pr-2.5'} py-1.5
          ${error ? 'border-red-300 bg-red-50 dark:bg-red-950' : 'border-gray-200 dark:border-navy-700 hover:border-gray-300 dark:hover:border-navy-600'}
          ${className}`}
        {...props}
      />
      {suffix && <span className="absolute right-2.5 text-gray-400 dark:text-navy-400 text-xs pointer-events-none select-none">{suffix}</span>}
    </div>
  );
};

// ─── DROP-IN BLANKABLE NUMBER INPUT (bare <input>, for use inside existing
// custom-styled wrapper divs without changing surrounding markup) ────────────
interface NumRawProps extends Omit<React.InputHTMLAttributes<HTMLInputElement>, 'value' | 'onChange' | 'type'> {
  value: number;
  onChange: (v: number) => void;
  integer?: boolean;
}
export const NumRaw: React.FC<NumRawProps> = ({ value, onChange, integer, placeholder = '0', min, ...props }) => {
  const b = useBlankableNumber(value, onChange, integer, min === undefined ? 0 : Number(min));
  return (
    <input
      type="number"
      value={b.raw}
      placeholder={placeholder}
      onFocus={b.onFocus}
      onBlur={b.onBlur}
      onChange={b.onChange}
      min={min}
      {...props}
    />
  );
};

// ─── SELECT ──────────────────────────────────────────────────────────────────
interface SelectInputProps extends Omit<React.SelectHTMLAttributes<HTMLSelectElement>, 'onChange'> {
  value: string;
  onChange: (v: string) => void;
  options: { value: string; label: string }[];
  error?: boolean;
}

export const SelectInput: React.FC<SelectInputProps> = ({ value, onChange, options, error, className = '', ...props }) => (
  <select
    value={value}
    onChange={e => onChange(e.target.value)}
    className={`w-full border rounded-lg text-sm text-gray-800 dark:text-navy-50 bg-white dark:bg-[var(--color-bg-input,#0d2359)] pl-2.5 pr-7 py-1.5
      focus:outline-none focus:ring-2 focus:ring-navy-500 dark:focus:ring-teal-500 focus:border-transparent transition-all appearance-none
      ${error ? 'border-red-300 bg-red-50 dark:bg-red-950' : 'border-gray-200 dark:border-navy-700 hover:border-gray-300 dark:hover:border-navy-600'}
      ${className}`}
    {...props}
  >
    {options.map(o => <option key={o.value} value={o.value}>{o.label}</option>)}
  </select>
);

// ─── CURRENCY NUMBER INPUT ────────────────────────────────────────────────────
export const CurrencyInput: React.FC<Omit<NumInputProps, 'prefix'>> = (props) => {
  const { currencyConfig } = useApp();
  return <NumInput {...props} prefix={currencyConfig.symbol} />;
};

// ─── AREA INPUT ───────────────────────────────────────────────────────────────
export const AreaInput: React.FC<Omit<NumInputProps, 'suffix'>> = (props) => {
  const { units } = useApp();
  return <NumInput {...props} suffix={units.area} />;
};

// ─── COMPACT ROW — puts 2-4 fields side by side ───────────────────────────────
export const FieldRow: React.FC<{ children: React.ReactNode; cols?: 2 | 3 | 4 }> = ({ children, cols = 2 }) => {
  const grid = { 2: 'grid-cols-2', 3: 'grid-cols-3', 4: 'grid-cols-4' }[cols];
  return <div className={`grid ${grid} gap-2`}>{children}</div>;
};

// ─── SECTION CARD ─────────────────────────────────────────────────────────────
interface SectionCardProps {
  title: string;
  subtitle?: string;
  icon?: React.ReactNode;
  action?: React.ReactNode;
  children: React.ReactNode;
  accent?: string;
  collapsible?: boolean;
  defaultOpen?: boolean;
}

export const SectionCard: React.FC<SectionCardProps> = ({
  title, subtitle, icon, action, children, accent = 'teal', collapsible, defaultOpen = true
}) => {
  const [open, setOpen] = React.useState(defaultOpen);
  // Accent stripe colors, tuned to stay visible against the header's dark
  // navy background (the plain 'navy' option would nearly vanish there, so
  // it's brightened relative to the other accents).
  const accentBar = { teal: 'bg-teal-400', navy: 'bg-navy-300', blue: 'bg-blue-400', amber: 'bg-amber-400', green: 'bg-green-400', purple: 'bg-purple-400' }[accent] ?? 'bg-teal-400';

  return (
    <div
      className="rounded-xl overflow-hidden"
      style={{
        backgroundColor: 'var(--color-bg-card, #ffffff)',
        border: '1px solid var(--color-border, #f3f4f6)',
        boxShadow: 'var(--color-card-shadow, 0 1px 2px rgba(0,0,0,0.05))',
      }}
    >
      <div
        className={`flex items-center justify-between px-3.5 py-2.5 bg-navy-900 ${collapsible ? 'cursor-pointer select-none' : ''}`}
        onClick={collapsible ? () => setOpen(o => !o) : undefined}
      >
        <div className="flex items-center gap-2">
          <div className={`w-1 h-5 rounded-full ${accentBar} flex-shrink-0`} />
          {icon && <span className="text-navy-300">{icon}</span>}
          <div>
            <p className="text-xs font-semibold text-white leading-none">{title}</p>
            {subtitle && <p className="text-xs text-navy-300 leading-none mt-0.5">{subtitle}</p>}
          </div>
        </div>
        <div className="flex items-center gap-2">
          {action}
          {collapsible && (
            <svg className={`w-3.5 h-3.5 text-navy-300 transition-transform ${open ? '' : '-rotate-90'}`} fill="none" viewBox="0 0 24 24" stroke="currentColor">
              <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M19 9l-7 7-7-7" />
            </svg>
          )}
        </div>
      </div>
      {open && <div className="p-3.5 space-y-2.5">{children}</div>}
    </div>
  );
};

// ─── KPI MINI CARD ────────────────────────────────────────────────────────────
interface KpiProps { label: string; value: string; sub?: string; trend?: 'up' | 'down' | 'neutral'; color?: string; }

export const KpiCard: React.FC<KpiProps> = ({ label, value, sub, trend, color = 'teal' }) => {
  const bg = { teal: 'from-teal-500 to-teal-600', navy: 'from-navy-600 to-navy-700', blue: 'from-blue-500 to-blue-600', amber: 'from-amber-500 to-amber-600', green: 'from-green-500 to-green-600', purple: 'from-purple-500 to-purple-600' }[color] ?? 'from-teal-500 to-teal-600';
  return (
    <div className={`bg-gradient-to-br ${bg} rounded-xl p-3 text-white shadow-sm`}>
      <p className="text-xs font-medium opacity-80 uppercase tracking-wide leading-none">{label}</p>
      <p className="text-lg font-bold font-mono mt-1 leading-none">{value}</p>
      {sub && <p className="text-xs opacity-70 mt-1 leading-none">{sub}</p>}
    </div>
  );
};
