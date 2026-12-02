export const Colors = {
  background: '#0A0A0C',
  surface: '#141418',
  surfaceElevated: '#1C1C22',
  surfaceHighlight: '#24242C',
  border: '#27272F',
  borderSubtle: '#1E1E24',

  textPrimary: '#F5F5F7',
  textSecondary: '#A1A1AA',
  textMuted: '#6E6E77',

  accent: '#6366F1',
  accentSoft: 'rgba(99, 102, 241, 0.16)',

  keep: '#22C55E',
  keepSoft: 'rgba(34, 197, 94, 0.16)',

  delete: '#EF4444',
  deleteSoft: 'rgba(239, 68, 68, 0.16)',

  favorite: '#F59E0B',
  favoriteSoft: 'rgba(245, 158, 11, 0.16)',

  info: '#38BDF8',
  infoSoft: 'rgba(56, 189, 248, 0.16)',
} as const;

export const Spacing = {
  xs: 4,
  sm: 8,
  md: 12,
  lg: 16,
  xl: 24,
  xxl: 32,
} as const;

export const Radii = {
  sm: 8,
  md: 12,
  lg: 16,
  xl: 22,
  full: 9999,
} as const;
