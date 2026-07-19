import React from 'react';
import { useBlankableNumber } from '../FormField';

// ─── BUTTON ──────────────────────────────────────────────────────────────────
interface ButtonProps extends React.ButtonHTMLAttributes<HTMLButtonElement> {
  variant?: 'primary' | 'secondary' | 'ghost' | 'danger' | 'success';
  size?: 'xs' | 'sm' | 'md' | 'lg';
  icon?: React.ReactNode;
  loading?: boolean;
}

const btnBase = 'inline-flex items-center gap-1.5 font-medium rounded-lg transition-all focus:outline-none focus:ring-2 focus:ring-offset-1 disabled:opacity-50 disabled:cursor-not-allowed';
const btnVariants = {
  primary:   'bg-navy-700 hover:bg-navy-800 text-white focus:ring-navy-500',
  secondary: 'bg-white hover:bg-gray-50 text-gray-700 border border-gray-200 focus:ring-gray-300',
  ghost:     'bg-transparent hover:bg-gray-100 text-gray-600 focus:ring-gray-300',
  danger:    'bg-red-600 hover:bg-red-700 text-white focus:ring-red-500',
  success:   'bg-teal-600 hover:bg-teal-700 text-white focus:ring-teal-500',
};
const btnSizes = {
  xs: 'px-2 py-1 text-xs',
  sm: 'px-3 py-1.5 text-sm',
  md: 'px-4 py-2 text-sm',
  lg: 'px-5 py-2.5 text-base',
};

export const Button: React.FC<ButtonProps> = ({
  variant = 'secondary', size = 'md', icon, loading, children, className = '', ...props
}) => (
  <button
    className={`${btnBase} ${btnVariants[variant]} ${btnSizes[size]} ${className}`}
    {...props}
  >
    {loading ? <span className="animate-spin w-3.5 h-3.5 border-2 border-current border-t-transparent rounded-full" /> : icon}
    {children}
  </button>
);

// ─── INPUT ───────────────────────────────────────────────────────────────────
interface InputProps extends React.InputHTMLAttributes<HTMLInputElement> {
  label?: string;
  error?: string;
  hint?: string;
  prefix?: string;
  suffix?: string;
}

export const Input: React.FC<InputProps> = ({ label, error, hint, prefix, suffix, className = '', ...props }) => (
  <div className="flex flex-col gap-1">
    {label && <label className="text-xs font-medium text-gray-600 uppercase tracking-wide">{label}</label>}
    <div className="relative flex items-center">
      {prefix && <span className="absolute left-3 text-gray-400 text-sm pointer-events-none">{prefix}</span>}
      <input
        className={`w-full border rounded-lg text-sm text-gray-800 bg-white placeholder-gray-400
          focus:outline-none focus:ring-2 focus:ring-navy-500 focus:border-navy-500
          ${prefix ? 'pl-8' : 'pl-3'} ${suffix ? 'pr-8' : 'pr-3'} py-2
          ${error ? 'border-red-400 focus:ring-red-400' : 'border-gray-200'}
          ${props.readOnly ? 'bg-gray-50 text-gray-500' : ''}
          ${className}`}
        {...props}
      />
      {suffix && <span className="absolute right-3 text-gray-400 text-sm pointer-events-none">{suffix}</span>}
    </div>
    {error && <p className="text-xs text-red-500">{error}</p>}
    {hint && !error && <p className="text-xs text-gray-400">{hint}</p>}
  </div>
);

// ─── SELECT ──────────────────────────────────────────────────────────────────
interface SelectProps extends React.SelectHTMLAttributes<HTMLSelectElement> {
  label?: string;
  options: { value: string; label: string }[];
  error?: string;
}

export const Select: React.FC<SelectProps> = ({ label, options, error, className = '', ...props }) => (
  <div className="flex flex-col gap-1">
    {label && <label className="text-xs font-medium text-gray-600 uppercase tracking-wide">{label}</label>}
    <select
      className={`w-full border rounded-lg text-sm text-gray-800 bg-white pl-3 pr-8 py-2
        focus:outline-none focus:ring-2 focus:ring-navy-500 focus:border-navy-500
        ${error ? 'border-red-400' : 'border-gray-200'} ${className}`}
      {...props}
    >
      {options.map(o => <option key={o.value} value={o.value}>{o.label}</option>)}
    </select>
    {error && <p className="text-xs text-red-500">{error}</p>}
  </div>
);

// ─── TEXTAREA ────────────────────────────────────────────────────────────────
interface TextareaProps extends React.TextareaHTMLAttributes<HTMLTextAreaElement> {
  label?: string;
}

export const Textarea: React.FC<TextareaProps> = ({ label, className = '', ...props }) => (
  <div className="flex flex-col gap-1">
    {label && <label className="text-xs font-medium text-gray-600 uppercase tracking-wide">{label}</label>}
    <textarea
      rows={3}
      className={`w-full border border-gray-200 rounded-lg text-sm text-gray-800 bg-white px-3 py-2
        focus:outline-none focus:ring-2 focus:ring-navy-500 resize-y ${className}`}
      {...props}
    />
  </div>
);

// ─── BADGE ───────────────────────────────────────────────────────────────────
const BADGE_COLORS: Record<string, string> = {
  blue:   'bg-blue-50 text-blue-700 border border-blue-200',
  teal:   'bg-teal-50 text-teal-700 border border-teal-200',
  green:  'bg-green-50 text-green-700 border border-green-200',
  purple: 'bg-purple-50 text-purple-700 border border-purple-200',
  orange: 'bg-orange-50 text-orange-700 border border-orange-200',
  amber:  'bg-amber-50 text-amber-700 border border-amber-200',
  red:    'bg-red-50 text-red-700 border border-red-200',
  gray:   'bg-gray-100 text-gray-600 border border-gray-200',
  navy:   'bg-navy-50 text-navy-700 border border-navy-200',
};

interface BadgeProps { color?: string; children: React.ReactNode; className?: string; dot?: boolean; }

export const Badge: React.FC<BadgeProps> = ({ color = 'gray', children, className = '', dot }) => (
  <span className={`inline-flex items-center gap-1 px-2 py-0.5 rounded-full text-xs font-medium ${BADGE_COLORS[color] ?? BADGE_COLORS.gray} ${className}`}>
    {dot && <span className={`w-1.5 h-1.5 rounded-full bg-current`} />}
    {children}
  </span>
);

// ─── CARD ────────────────────────────────────────────────────────────────────
interface CardProps { children: React.ReactNode; className?: string; noPad?: boolean; }

export const Card: React.FC<CardProps> = ({ children, className = '', noPad }) => (
  <div
    className={`rounded-xl ${noPad ? '' : 'p-4'} ${className}`}
    style={{
      backgroundColor: 'var(--color-bg-card, #ffffff)',
      border: '1px solid var(--color-border, #f3f4f6)',
      boxShadow: 'var(--color-card-shadow, 0 1px 2px rgba(0,0,0,0.05))',
    }}
  >
    {children}
  </div>
);

// ─── MODAL ───────────────────────────────────────────────────────────────────
interface ModalProps {
  open: boolean;
  onClose: () => void;
  title: string;
  children: React.ReactNode;
  footer?: React.ReactNode;
  size?: 'sm' | 'md' | 'lg' | 'xl';
}

const modalSizes = { sm: 'max-w-sm', md: 'max-w-md', lg: 'max-w-lg', xl: 'max-w-2xl' };

export const Modal: React.FC<ModalProps> = ({ open, onClose, title, children, footer, size = 'md' }) => {
  if (!open) return null;
  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center p-4" onClick={onClose}>
      <div className="absolute inset-0 bg-black/40 backdrop-blur-sm" />
      <div
        className={`relative bg-white rounded-2xl shadow-2xl w-full ${modalSizes[size]} max-h-[90vh] flex flex-col`}
        onClick={e => e.stopPropagation()}
      >
        <div className="flex items-center justify-between px-6 py-4 border-b border-gray-100">
          <h2 className="text-base font-semibold text-gray-800">{title}</h2>
          <button onClick={onClose} className="text-gray-400 hover:text-gray-600 p-1 rounded-lg hover:bg-gray-100">
            <svg className="w-5 h-5" fill="none" viewBox="0 0 24 24" stroke="currentColor"><path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M6 18L18 6M6 6l12 12" /></svg>
          </button>
        </div>
        <div className="flex-1 overflow-y-auto px-6 py-4">{children}</div>
        {footer && <div className="px-6 py-4 border-t border-gray-100 flex justify-end gap-3">{footer}</div>}
      </div>
    </div>
  );
};

// ─── SECTION HEADER ──────────────────────────────────────────────────────────
interface SectionHeaderProps {
  title: string;
  subtitle?: string;
  action?: React.ReactNode;
  icon?: React.ReactNode;
}

export const SectionHeader: React.FC<SectionHeaderProps> = ({ title, subtitle, action, icon }) => (
  <div className="flex items-start justify-between mb-4">
    <div className="flex items-center gap-3">
      {icon && <div className="p-2 rounded-lg bg-navy-50 text-navy-600">{icon}</div>}
      <div>
        <h3 className="text-sm font-semibold text-gray-800">{title}</h3>
        {subtitle && <p className="text-xs text-gray-500 mt-0.5">{subtitle}</p>}
      </div>
    </div>
    {action && <div>{action}</div>}
  </div>
);

// ─── TOGGLE ──────────────────────────────────────────────────────────────────
interface ToggleProps { checked: boolean; onChange: (v: boolean) => void; label?: string; disabled?: boolean; }

export const Toggle: React.FC<ToggleProps> = ({ checked, onChange, label, disabled }) => (
  <label className={`inline-flex items-center gap-2 cursor-pointer ${disabled ? 'opacity-50 cursor-not-allowed' : ''}`}>
    <button
      type="button"
      role="switch"
      aria-checked={checked}
      disabled={disabled}
      onClick={() => onChange(!checked)}
      className={`relative w-9 h-5 rounded-full transition-colors focus:outline-none focus:ring-2 focus:ring-navy-500 focus:ring-offset-1
        ${checked ? 'bg-navy-600' : 'bg-gray-200'}`}
    >
      <span className={`absolute top-0.5 left-0.5 w-4 h-4 bg-white rounded-full shadow-sm transition-transform ${checked ? 'translate-x-4' : 'translate-x-0'}`} />
    </button>
    {label && <span className="text-sm text-gray-600">{label}</span>}
  </label>
);

// ─── COST DISPLAY ────────────────────────────────────────────────────────────
interface CostDisplayProps { label: string; value: string; sub?: string; highlight?: boolean; size?: 'sm' | 'md' | 'lg'; }

export const CostDisplay: React.FC<CostDisplayProps> = ({ label, value, sub, highlight, size = 'md' }) => (
  <div className={`rounded-xl p-3 ${highlight ? 'bg-navy-700 text-white' : 'bg-gray-50'}`}>
    <p className={`text-xs font-medium uppercase tracking-wide ${highlight ? 'text-navy-200' : 'text-gray-500'}`}>{label}</p>
    <p className={`font-bold font-mono mt-0.5 ${size === 'lg' ? 'text-2xl' : size === 'sm' ? 'text-base' : 'text-lg'} ${highlight ? 'text-white' : 'text-gray-800'}`}>{value}</p>
    {sub && <p className={`text-xs mt-0.5 ${highlight ? 'text-navy-300' : 'text-gray-400'}`}>{sub}</p>}
  </div>
);

// ─── EMPTY STATE ─────────────────────────────────────────────────────────────
interface EmptyStateProps { icon?: React.ReactNode; title: string; description?: string; action?: React.ReactNode; }

export const EmptyState: React.FC<EmptyStateProps> = ({ icon, title, description, action }) => (
  <div className="flex flex-col items-center justify-center py-12 text-center">
    {icon && <div className="text-gray-300 mb-4">{icon}</div>}
    <p className="text-sm font-medium text-gray-500">{title}</p>
    {description && <p className="text-xs text-gray-400 mt-1 max-w-xs">{description}</p>}
    {action && <div className="mt-4">{action}</div>}
  </div>
);

// ─── DIVIDER ─────────────────────────────────────────────────────────────────
export const Divider: React.FC<{ label?: string }> = ({ label }) => (
  label
    ? <div className="flex items-center gap-3 my-4"><div className="flex-1 h-px bg-gray-100" /><span className="text-xs text-gray-400 uppercase tracking-wide">{label}</span><div className="flex-1 h-px bg-gray-100" /></div>
    : <div className="h-px bg-gray-100 my-4" />
);

// ─── TOOLTIP WRAPPER ─────────────────────────────────────────────────────────
export const Tooltip: React.FC<{ tip: string; children: React.ReactNode }> = ({ tip, children }) => (
  <span className="group relative inline-flex">
    {children}
    <span className="pointer-events-none absolute bottom-full left-1/2 -translate-x-1/2 mb-2 hidden group-hover:block bg-gray-800 text-white text-xs rounded px-2 py-1 whitespace-nowrap z-50 shadow-lg">
      {tip}
    </span>
  </span>
);

// ─── NUMBER INPUT ────────────────────────────────────────────────────────────
interface NumInputProps {
  label?: string; value: number; onChange: (v: number) => void;
  min?: number; max?: number; step?: number; prefix?: string; suffix?: string;
  readOnly?: boolean;
}

export const NumInput: React.FC<NumInputProps> = ({ label, value, onChange, min, max, step = 1, prefix, suffix, readOnly }) => {
  const b = useBlankableNumber(value, onChange);
  return (
    <Input
      label={label} type="number" value={b.raw} prefix={prefix} suffix={suffix}
      min={min} max={max} step={step} readOnly={readOnly} placeholder="0"
      onFocus={b.onFocus} onBlur={b.onBlur}
      onChange={b.onChange}
    />
  );
};
