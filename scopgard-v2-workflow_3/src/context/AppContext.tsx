import React, { createContext, useContext, useState, useEffect, useCallback } from 'react';

// ─── TYPES ────────────────────────────────────────────────────────────────────
export type Currency =
  | 'USD' | 'NGN' | 'GBP' | 'EUR' | 'JPY' | 'CAD' | 'AUD' | 'CHF' | 'CNY'
  | 'INR' | 'ZAR' | 'AED' | 'SAR' | 'GHS' | 'KES' | 'EGP' | 'BRL' | 'MXN' | 'SGD';
export type UnitSystem = 'metric' | 'imperial';
export type DisplayMode = 'summary' | 'detailed' | 'quotation' | 'invoice';

export interface CurrencyConfig {
  code: Currency;
  symbol: string;
  name: string;
}

export interface UnitConfig {
  area: string;
  length: string;
  mass: string;
  volume: string;
  areaFactor: number;   // multiply m² to get display unit
  lengthFactor: number; // multiply m to get display unit
}

interface AppContextType {
  currency: Currency;
  currencyConfig: CurrencyConfig;
  setCurrency: (c: Currency) => void;
  unitSystem: UnitSystem;
  units: UnitConfig;
  setUnitSystem: (u: UnitSystem) => void;
  displayMode: DisplayMode;
  setDisplayMode: (m: DisplayMode) => void;
  fmt: (amount: number) => string;
  fmtArea: (m2: number) => string;
  fmtLength: (m: number) => string;
  settingsOpen: boolean;
  setSettingsOpen: (v: boolean) => void;
}

// ─── CONSTANTS ────────────────────────────────────────────────────────────────
// NOTE: currency conversion between these is intentionally NOT performed.
// Every figure in a project is entered directly in whichever currency is
// chosen on the Setup screen — switching the selector here only changes the
// symbol/label used for display everywhere in the app (per spec: "All
// entries should be calculated in the chosen currency at Setup — do not
// convert currency"). Real-time FX conversion is disabled for a later build.
export const CURRENCIES: Record<Currency, CurrencyConfig> = {
  USD: { code: 'USD', symbol: '$',   name: 'US Dollar' },
  NGN: { code: 'NGN', symbol: '₦',   name: 'Nigerian Naira' },
  GBP: { code: 'GBP', symbol: '£',   name: 'British Pound' },
  EUR: { code: 'EUR', symbol: '€',   name: 'Euro' },
  JPY: { code: 'JPY', symbol: '¥',   name: 'Japanese Yen' },
  CAD: { code: 'CAD', symbol: 'C$',  name: 'Canadian Dollar' },
  AUD: { code: 'AUD', symbol: 'A$',  name: 'Australian Dollar' },
  CHF: { code: 'CHF', symbol: 'CHF', name: 'Swiss Franc' },
  CNY: { code: 'CNY', symbol: '¥',   name: 'Chinese Yuan' },
  INR: { code: 'INR', symbol: '₹',   name: 'Indian Rupee' },
  ZAR: { code: 'ZAR', symbol: 'R',   name: 'South African Rand' },
  AED: { code: 'AED', symbol: 'د.إ', name: 'UAE Dirham' },
  SAR: { code: 'SAR', symbol: '﷼',  name: 'Saudi Riyal' },
  GHS: { code: 'GHS', symbol: 'GH₵', name: 'Ghanaian Cedi' },
  KES: { code: 'KES', symbol: 'KSh', name: 'Kenyan Shilling' },
  EGP: { code: 'EGP', symbol: 'E£',  name: 'Egyptian Pound' },
  BRL: { code: 'BRL', symbol: 'R$',  name: 'Brazilian Real' },
  MXN: { code: 'MXN', symbol: 'Mex$',name: 'Mexican Peso' },
  SGD: { code: 'SGD', symbol: 'S$',  name: 'Singapore Dollar' },
};

const METRIC_UNITS: UnitConfig = {
  area: 'm²', length: 'm', mass: 'kg', volume: 'L',
  areaFactor: 1, lengthFactor: 1,
};
const IMPERIAL_UNITS: UnitConfig = {
  area: 'ft²', length: 'ft', mass: 'lbs', volume: 'gal',
  areaFactor: 10.7639, lengthFactor: 3.28084,
};

// ─── CONTEXT ──────────────────────────────────────────────────────────────────
const AppContext = createContext<AppContextType | null>(null);

const STORAGE_KEY = 'avescor-app-settings';

function loadSettings() {
  try {
    const raw = localStorage.getItem(STORAGE_KEY);
    return raw ? JSON.parse(raw) : {};
  } catch { return {}; }
}

export const AppProvider: React.FC<{ children: React.ReactNode }> = ({ children }) => {
  const saved = loadSettings();
  const [currency, setCurrencyState] = useState<Currency>(saved.currency ?? 'USD');
  const [unitSystem, setUnitSystemState] = useState<UnitSystem>(saved.unitSystem ?? 'metric');
  const [displayMode, setDisplayModeState] = useState<DisplayMode>(saved.displayMode ?? 'detailed');
  const [settingsOpen, setSettingsOpen] = useState(false);

  // Persist on change
  useEffect(() => {
    localStorage.setItem(STORAGE_KEY, JSON.stringify({ currency, unitSystem, displayMode }));
  }, [currency, unitSystem, displayMode]);

  const setCurrency = useCallback((c: Currency) => setCurrencyState(c), []);
  const setUnitSystem = useCallback((u: UnitSystem) => setUnitSystemState(u), []);
  const setDisplayMode = useCallback((m: DisplayMode) => setDisplayModeState(m), []);

  const currencyConfig = CURRENCIES[currency];
  const units = unitSystem === 'metric' ? METRIC_UNITS : IMPERIAL_UNITS;

  // Format an amount for display — NO currency conversion is applied.
  // Every figure is entered directly in whichever currency was chosen at
  // Setup; switching the currency selector only changes the symbol shown.
  // Always shows the FULL number (no K/M/B abbreviations) with exactly 2
  // decimal places, per spec.
  const fmt = useCallback((amount: number): string => {
    const formatted = amount.toLocaleString('en-US', { minimumFractionDigits: 2, maximumFractionDigits: 2 });
    return `${currencyConfig.symbol}${formatted}`;
  }, [currencyConfig]);

  const fmtArea = useCallback((m2: number): string => {
    const val = m2 * units.areaFactor;
    return `${val.toLocaleString('en-US', { minimumFractionDigits: 2, maximumFractionDigits: 2 })} ${units.area}`;
  }, [units]);

  const fmtLength = useCallback((m: number): string => {
    const val = m * units.lengthFactor;
    return `${val.toLocaleString('en-US', { minimumFractionDigits: 2, maximumFractionDigits: 2 })} ${units.length}`;
  }, [units]);

  return (
    <AppContext.Provider value={{
      currency, currencyConfig, setCurrency,
      unitSystem, units, setUnitSystem,
      displayMode, setDisplayMode,
      fmt, fmtArea, fmtLength,
      settingsOpen, setSettingsOpen,
    }}>
      {children}
    </AppContext.Provider>
  );
};

export const useApp = () => {
  const ctx = useContext(AppContext);
  if (!ctx) throw new Error('useApp must be used within AppProvider');
  return ctx;
};
