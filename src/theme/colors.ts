/**
 * Central JerryTunes Design & Color Tokens
 *
 * Update the brand tokens below (or swap light/dark theme palettes) to
 * re-theme gradients, active controls, tabs, progress bars, glows, and
 * category tiles consistently across the entire application.
 */
export const palette = {
  // Primary JerryTunes Brand Tokens (configurable in one place)
  brandRoyalPurple: '#5415C7',
  brandElectricViolet: '#913DFA',
  brandSoftLavender: '#D8B4FE',
  brandGradient: ['#5415C7', '#913DFA', '#D8B4FE'] as const,
  brandSubtleGradient: [
    'rgba(84, 21, 199, 0.22)',
    'rgba(145, 61, 250, 0.16)',
    'rgba(216, 180, 254, 0.12)',
  ] as const,

  // Derived Accent / Decorative Tones (swappable alongside primary brand colors)
  brandAccentDeep: '#4C1D95',
  brandAccentMid: '#6D28D9',
  brandAccentBright: '#7C3AED',
  brandAccentMuted: '#5B21B6',
  brandAccentInk: '#312E81',
  brandAccentShadow: '#3B0764',
  brandOverlayStrong: 'rgba(84, 21, 199, 0.88)',

  // Curated palettes used by Search genre tiles and Library grouped icons
  genreTileColors: ['#5415C7', '#6D28D9', '#4C1D95', '#312E81', '#5B21B6', '#7C3AED'] as const,
  libraryIconColors: {
    liked: '#5415C7',
    downloads: '#913DFA',
    downloadedAlbums: '#6D28D9',
    readyOffline: '#4C1D95',
    recent: '#7C3AED',
    history: '#5B21B6',
    stats: '#3B0764',
  },

  // Supporting Neutrals
  white: '#FFFFFF',
  offWhite: '#F7F7FA',
  lightElevated: '#ECECF4',
  lightGray: '#E4E4EE',
  gray: '#A1A1AA',
  darkGray: '#52525B',
  nearBlack: '#0A0A0E',
  darkSurface: '#14141B',
  darkElevated: '#1D1D27',
  black: '#050508',
  transparent: 'transparent',

  // Semantic Status Tokens
  emerald: '#10B981',
  amber: '#F59E0B',
  danger: '#EF4444',
};

export interface ThemeColors {
  background: string;
  surface: string;
  surfaceElevated: string;
  text: string;
  textSecondary: string;
  textMuted: string;
  primary: string;
  primaryDark: string;
  primarySoft: string;
  primarySurface: string;
  primaryBorder: string;
  ambientGlow: string;
  onPrimary: string;
  border: string;
  pillBackground: string;
  danger: string;
  warning: string;
  success: string;
}

export const colors: { light: ThemeColors; dark: ThemeColors } = {
  light: {
    background: palette.offWhite,
    surface: palette.white,
    surfaceElevated: palette.lightElevated,
    text: '#111116',
    textSecondary: palette.darkGray,
    textMuted: '#71717A',
    primary: palette.brandElectricViolet,
    primaryDark: palette.brandRoyalPurple,
    primarySoft: palette.brandSoftLavender,
    primarySurface: 'rgba(84, 21, 199, 0.10)',
    primaryBorder: 'rgba(84, 21, 199, 0.24)',
    ambientGlow: 'rgba(84, 21, 199, 0.12)',
    onPrimary: palette.white,
    border: 'rgba(17, 17, 22, 0.09)',
    pillBackground: '#EAEAF3',
    danger: palette.danger,
    warning: palette.amber,
    success: palette.emerald,
  },
  dark: {
    background: palette.nearBlack,
    surface: palette.darkSurface,
    surfaceElevated: palette.darkElevated,
    text: palette.white,
    textSecondary: palette.gray,
    textMuted: '#71717A',
    primary: palette.brandElectricViolet,
    primaryDark: palette.brandRoyalPurple,
    primarySoft: palette.brandSoftLavender,
    primarySurface: 'rgba(145, 61, 250, 0.16)',
    primaryBorder: 'rgba(216, 180, 254, 0.28)',
    ambientGlow: 'rgba(145, 61, 250, 0.20)',
    onPrimary: palette.white,
    border: 'rgba(255, 255, 255, 0.09)',
    pillBackground: '#1C1C26',
    danger: palette.danger,
    warning: palette.amber,
    success: palette.emerald,
  },
};
