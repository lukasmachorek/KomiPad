export type ThemeMode = 'dark' | 'light';

export interface ThemePalette {
  mode: ThemeMode;
  bg: string;
  surface: string;
  surfaceElevated: string;
  surfaceHighlight: string;
  border: string;
  text: string;
  textSecondary: string;
  textMuted: string;
  accent: string;
  accentSoft: string;
  accentText: string;
  success: string;
  warning: string;
  danger: string;
  overlay: string;
  hudBg: string;
}

export const DARK_THEME: ThemePalette = {
  mode: 'dark',
  bg: '#0B0C10',
  surface: '#14161D',
  surfaceElevated: '#1C1F29',
  surfaceHighlight: '#252936',
  border: '#2B3040',
  text: '#F5F6FA',
  textSecondary: '#B2B8C9',
  textMuted: '#788096',
  accent: '#E62429',
  accentSoft: 'rgba(230, 36, 41, 0.16)',
  accentText: '#FFFFFF',
  success: '#22C55E',
  warning: '#F59E0B',
  danger: '#EF4444',
  overlay: 'rgba(6, 7, 10, 0.72)',
  hudBg: 'rgba(14, 16, 22, 0.88)',
};

export const LIGHT_THEME: ThemePalette = {
  mode: 'light',
  bg: '#F4F3EF',
  surface: '#FFFFFF',
  surfaceElevated: '#FAF9F6',
  surfaceHighlight: '#ECEAE3',
  border: '#DCD8CE',
  text: '#14161D',
  textSecondary: '#4E5566',
  textMuted: '#7D8496',
  accent: '#D91E24',
  accentSoft: 'rgba(217, 30, 36, 0.12)',
  accentText: '#FFFFFF',
  success: '#16A34A',
  warning: '#D97706',
  danger: '#DC2626',
  overlay: 'rgba(15, 18, 25, 0.45)',
  hudBg: 'rgba(250, 249, 246, 0.92)',
};

export const SPACING = {
  xs: 4,
  sm: 8,
  md: 16,
  lg: 24,
  xl: 32,
  xxl: 48,
} as const;

export const RADII = {
  sm: 8,
  md: 12,
  lg: 16,
  xl: 22,
  pill: 999,
} as const;

export function getTheme(mode: ThemeMode): ThemePalette {
  return mode === 'light' ? LIGHT_THEME : DARK_THEME;
}
