import React, { createContext, useContext, useState, useEffect } from 'react';

export type ThemeId = 'navy-teal' | 'dark-pro' | 'light-clean' | 'forest' | 'amber-steel' | 'ocean-blue' | 'copper-rust';

export interface Theme {
  id: ThemeId;
  name: string;
  description: string;
  preview: { bg: string; accent: string; sidebar: string; text: string };
  cssVars: Record<string, string>;
}

export const THEMES: Record<ThemeId, Theme> = {
  'navy-teal': {
    id: 'navy-teal',
    name: 'Navy & Teal',
    description: 'Classic oil & gas professional',
    preview: { bg: '#f1f5f9', accent: '#00a78c', sidebar: '#071c4d', text: '#1e293b' },
    cssVars: {
      '--color-primary': '#071c4d',
      '--color-primary-mid': '#1e4280',
      '--color-primary-light': '#3a6fb3',
      '--color-accent': '#00a78c',
      '--color-accent-light': '#00d4b0',
      '--color-bg': '#f1f5f9',
      '--color-bg-card': '#ffffff',
      '--color-bg-input': '#ffffff',
      '--color-border': '#e2e8f0',
      '--color-text': '#1e293b',
      '--color-text-muted': '#64748b',
      '--color-header-bg': '#071c4d',
      '--color-header-text': '#ffffff',
      '--color-tab-active': '#1e4280',
      '--color-tab-bar': '#ffffff',
      '--color-split-right': '#f8fafc',
      '--color-card-shadow': '0 2px 10px -2px rgba(7,28,77,0.16), 0 1px 3px rgba(7,28,77,0.10)',
    },
  },
  'dark-pro': {
    id: 'dark-pro',
    name: 'Dark Pro',
    description: 'Navy & teal dark mode — matches the app\'s own brand colors',
    preview: { bg: '#071c4d', accent: '#00a78c', sidebar: '#071c4d', text: '#e8eef7' },
    cssVars: {
      '--color-primary': '#071c4d',
      '--color-primary-mid': '#122f66',
      '--color-primary-light': '#1e4280',
      '--color-accent': '#00a78c',
      '--color-accent-light': '#26b59e',
      '--color-bg': '#071c4d',
      '--color-bg-card': '#122f66',
      '--color-bg-input': '#0d2359',
      '--color-border': '#1e4280',
      '--color-text': '#e8eef7',
      '--color-text-muted': '#9fb8db',
      '--color-header-bg': '#071c4d',
      '--color-header-text': '#ffffff',
      '--color-tab-active': '#122f66',
      '--color-tab-bar': '#122f66',
      '--color-split-right': '#0a2153',
      '--color-card-shadow': '0 8px 24px -4px rgba(0,0,0,0.4), 0 0 0 1px rgba(255,255,255,0.03)',
    },
  },
  'light-clean': {
    id: 'light-clean',
    name: 'Slate Light',
    description: 'Light grey professional workspace',
    preview: { bg: '#f4f4f5', accent: '#52525b', sidebar: '#3f3f46', text: '#27272a' },
    cssVars: {
      '--color-primary': '#3f3f46',
      '--color-primary-mid': '#52525b',
      '--color-primary-light': '#71717a',
      '--color-accent': '#52525b',
      '--color-accent-light': '#a1a1aa',
      '--color-bg': '#f4f4f5',
      '--color-bg-card': '#ffffff',
      '--color-bg-input': '#ffffff',
      '--color-border': '#e4e4e7',
      '--color-text': '#27272a',
      '--color-text-muted': '#71717a',
      '--color-header-bg': '#3f3f46',
      '--color-header-text': '#ffffff',
      '--color-tab-active': '#3f3f46',
      '--color-tab-bar': '#ffffff',
      '--color-split-right': '#f4f4f5',
      '--color-card-shadow': '0 3px 14px -3px rgba(39,39,42,0.18), 0 1px 3px rgba(39,39,42,0.10)',
    },
  },
  'forest': {
    id: 'forest',
    name: 'Mid Grey',
    description: 'Balanced neutral grey workspace',
    preview: { bg: '#e4e4e7', accent: '#52525b', sidebar: '#27272a', text: '#18181b' },
    cssVars: {
      '--color-primary': '#27272a',
      '--color-primary-mid': '#3f3f46',
      '--color-primary-light': '#52525b',
      '--color-accent': '#6b7280',
      '--color-accent-light': '#9ca3af',
      '--color-bg': '#e4e4e7',
      '--color-bg-card': '#fafafa',
      '--color-bg-input': '#ffffff',
      '--color-border': '#d4d4d8',
      '--color-text': '#18181b',
      '--color-text-muted': '#52525b',
      '--color-header-bg': '#27272a',
      '--color-header-text': '#ffffff',
      '--color-tab-active': '#27272a',
      '--color-tab-bar': '#fafafa',
      '--color-split-right': '#e4e4e7',
      '--color-card-shadow': '0 3px 14px -3px rgba(24,24,27,0.20), 0 1px 3px rgba(24,24,27,0.12)',
    },
  },
  'amber-steel': {
    id: 'amber-steel',
    name: 'Dark Grey',
    description: 'Deep charcoal industrial palette',
    preview: { bg: '#18181b', accent: '#a1a1aa', sidebar: '#09090b', text: '#e4e4e7' },
    cssVars: {
      '--color-primary': '#09090b',
      '--color-primary-mid': '#18181b',
      '--color-primary-light': '#3f3f46',
      '--color-accent': '#a1a1aa',
      '--color-accent-light': '#d4d4d8',
      '--color-bg': '#18181b',
      '--color-bg-card': '#27272a',
      '--color-bg-input': '#27272a',
      '--color-border': '#3f3f46',
      '--color-text': '#e4e4e7',
      '--color-text-muted': '#a1a1aa',
      '--color-header-bg': '#09090b',
      '--color-header-text': '#ffffff',
      '--color-tab-active': '#18181b',
      '--color-tab-bar': '#27272a',
      '--color-split-right': '#18181b',
      '--color-card-shadow': '0 2px 12px -2px rgba(0,0,0,0.50), 0 0 0 1px rgba(255,255,255,0.03)',
    },
  },
  'ocean-blue': {
    id: 'ocean-blue',
    name: 'Ocean Blue',
    description: 'Bright coastal blue workspace',
    preview: { bg: '#eff6ff', accent: '#0284c7', sidebar: '#0c4a6e', text: '#0f172a' },
    cssVars: {
      '--color-primary': '#0c4a6e',
      '--color-primary-mid': '#075985',
      '--color-primary-light': '#0369a1',
      '--color-accent': '#0284c7',
      '--color-accent-light': '#38bdf8',
      '--color-bg': '#eff6ff',
      '--color-bg-card': '#ffffff',
      '--color-bg-input': '#ffffff',
      '--color-border': '#dbeafe',
      '--color-text': '#0f172a',
      '--color-text-muted': '#64748b',
      '--color-header-bg': '#0c4a6e',
      '--color-header-text': '#ffffff',
      '--color-tab-active': '#075985',
      '--color-tab-bar': '#ffffff',
      '--color-split-right': '#f0f9ff',
      '--color-card-shadow': '0 3px 14px -3px rgba(12,74,110,0.20), 0 1px 3px rgba(12,74,110,0.12)',
    },
  },
  'copper-rust': {
    id: 'copper-rust',
    name: 'Copper Rust',
    description: 'Warm industrial copper palette',
    preview: { bg: '#fafaf9', accent: '#c2410c', sidebar: '#44403c', text: '#292524' },
    cssVars: {
      '--color-primary': '#44403c',
      '--color-primary-mid': '#57534e',
      '--color-primary-light': '#78716c',
      '--color-accent': '#c2410c',
      '--color-accent-light': '#f97316',
      '--color-bg': '#fafaf9',
      '--color-bg-card': '#ffffff',
      '--color-bg-input': '#ffffff',
      '--color-border': '#e7e5e4',
      '--color-text': '#292524',
      '--color-text-muted': '#78716c',
      '--color-header-bg': '#44403c',
      '--color-header-text': '#ffffff',
      '--color-tab-active': '#57534e',
      '--color-tab-bar': '#ffffff',
      '--color-split-right': '#fafaf9',
      '--color-card-shadow': '0 3px 14px -3px rgba(68,64,60,0.18), 0 1px 3px rgba(68,64,60,0.10)',
    },
  },
};

interface ThemeContextType {
  themeId: ThemeId;
  theme: Theme;
  setTheme: (id: ThemeId) => void;
  isDark: boolean;
}

const ThemeContext = createContext<ThemeContextType | null>(null);

export const ThemeProvider: React.FC<{ children: React.ReactNode }> = ({ children }) => {
  const [themeId, setThemeId] = useState<ThemeId>(() => {
    return (localStorage.getItem('scopgard-theme') as ThemeId) ?? 'dark-pro';
  });

  const theme = THEMES[themeId];
  // Both 'dark-pro' and 'amber-steel' use a genuinely dark card background —
  // Tailwind's .dark class (and this file's .dark text-color overrides in
  // index.css) need to apply to both, or text set with plain text-gray-*
  // utilities ends up unreadable against the dark card (verified: default
  // gray-700 on amber-steel's #27272a card measures ~1.45:1 contrast, far
  // below WCAG AA's 4.5:1 minimum).
  const isDark = themeId === 'dark-pro' || themeId === 'amber-steel';

  useEffect(() => {
    // Apply CSS variables to :root
    const root = document.documentElement;
    Object.entries(theme.cssVars).forEach(([k, v]) => root.style.setProperty(k, v));
    // Toggle dark class for Tailwind
    root.classList.toggle('dark', isDark);
    localStorage.setItem('scopgard-theme', themeId);
  }, [themeId, theme, isDark]);

  const setTheme = (id: ThemeId) => setThemeId(id);

  return (
    <ThemeContext.Provider value={{ themeId, theme, setTheme, isDark }}>
      {children}
    </ThemeContext.Provider>
  );
};

export const useTheme = () => {
  const ctx = useContext(ThemeContext);
  if (!ctx) throw new Error('useTheme must be used within ThemeProvider');
  return ctx;
};
