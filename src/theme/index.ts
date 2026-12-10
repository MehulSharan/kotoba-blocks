// src/theme/index.ts — Kotoba Blocks design tokens.
// One source of truth for the "clean, welcoming, cutesy" look.

export const colors = {
  bg: '#FFF9F2', // warm cream — the app's canvas
  bgAlt: '#FFF1E0',
  ink: '#3B3A44',
  inkSoft: '#8A8896',
  card: '#FFFFFF',

  primary: '#FF6B6B', // coral — main CTAs
  primaryDeep: '#E0524F',
  secondary: '#4ECDC4', // teal — JP word blocks, secondary actions
  secondaryDeep: '#3AAFA7',
  sun: '#FFD166', // score highlights
  sunDeep: '#E7B348',
  success: '#6BCB77',
  successDeep: '#53A75E',
  danger: '#EF476F', // wrong answers, hearts
  dangerDeep: '#CB3257',

  enBlockBg: '#FFFFFF',
  jpBlockBg: '#B8F0EA',
  punctBlockBg: '#EAE4D8',

  disabled: '#D9D4CC',
  disabledText: '#9B96A0',
} as const;

export const spacing = {
  xs: 4,
  sm: 8,
  md: 12,
  lg: 16,
  xl: 24,
  xxl: 32,
  xxxl: 48,
} as const;

export const radius = {
  sm: 8,
  md: 12,
  lg: 16,
  xl: 24,
  pill: 999,
} as const;

export const fontSizes = {
  tiny: 11,
  small: 14,
  body: 17,
  h2: 24,
  h1: 32,
  display: 44,
} as const;

// Family names — must match the keys passed to useFonts() in src/app/_layout.tsx
export const fonts = {
  display: 'Baloo2_800ExtraBold',
  heading: 'Baloo2_700Bold',
  body: 'Nunito_600SemiBold',
  bodyReg: 'Nunito_400Regular',
  bold: 'Nunito_800ExtraBold',
} as const;
