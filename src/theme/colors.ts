/**
 * Central JerryTunes Design & Color Tokens
 *
 * Official JerryTunes Pink-to-Magenta Brand Identity:
 *   Start:  #EA4CC0
 *   Middle: #D948DD
 *   End:    #CC45F2
 *
 * Logo text:
 *   Jerry: #000000 (Inter ExtraBold 800)
 *   Tunes: three-stop pink/magenta gradient with Liquid Glass glossy finish
 */
export const palette = {
  // Primary JerryTunes Brand Tokens
  brandPinkStart: '#EA4CC0',
  brandPinkMiddle: '#D948DD',
  brandPinkEnd: '#CC45F2',
  brandGradient: ['#EA4CC0', '#D948DD', '#CC45F2'] as const,
  brandGradientLocations: [0, 0.5, 1] as const,
  brandSubtleGradient: [
    'rgba(234, 76, 192, 0.20)',
    'rgba(217, 72, 221, 0.14)',
    'rgba(204, 69, 242, 0.10)',
  ] as const,

  // Official Logo Text & Derived Pink/Magenta Supporting Accents
  brandLogoBlack: '#000000',
  brandRoseSoft: '#F8B4E8',
  brandMagentaDeep: '#B3249D',
  brandPinkBright: '#EA4CC0',
  brandOverlayStrong: 'rgba(217, 72, 221, 0.90)',

  // Curated palettes used by Search genre tiles and Library grouped icons
  genreTileColors: ['#D948DD', '#C22F9B', '#E0468B', '#9D227D', '#231D26', '#E853B8'] as const,
  libraryIconColors: {
    liked: '#EA4CC0',
    downloads: '#D948DD',
    downloadedAlbums: '#CC45F2',
    readyOffline: '#C2389E',
    recent: '#E255B8',
    history: '#AD2D8E',
    stats: '#8E2375',
  },

  // Supporting Neutrals
  white: '#FFFFFF',
  offWhite: '#FAF8FB',
  lightElevated: '#F2ECF5',
  lightTonal: '#F8EFFB',
  lightGray: '#E7DFEC',
  gray: '#B2A9BC',
  darkGray: '#534C59',
  nearBlack: '#0A090D',
  darkSurface: '#141219',
  darkElevated: '#1E1A25',
  darkTonal: '#1B1622',
  black: '#000000',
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
  surfaceTonal: string;
  text: string;
  textSecondary: string;
  textMuted: string;
  primary: string;
  primaryDark: string;
  primarySoft: string;
  primaryAccent: string;
  primaryEnd: string;
  primarySurface: string;
  primaryBorder: string;
  ambientGlow: string;
  onPrimary: string;
  border: string;
  pillBackground: string;
  glassHighlight: string;
  danger: string;
  warning: string;
  success: string;
}

export const colors: { light: ThemeColors; dark: ThemeColors } = {
  light: {
    background: palette.offWhite,
    surface: palette.white,
    surfaceElevated: palette.lightElevated,
    surfaceTonal: palette.lightTonal,
    text: '#0E0C12',
    textSecondary: palette.darkGray,
    textMuted: '#7D7487',
    primary: palette.brandPinkMiddle,
    primaryDark: palette.brandMagentaDeep,
    primarySoft: palette.brandRoseSoft,
    primaryAccent: palette.brandPinkStart,
    primaryEnd: palette.brandPinkEnd,
    primarySurface: 'rgba(217, 72, 221, 0.11)',
    primaryBorder: 'rgba(217, 72, 221, 0.28)',
    ambientGlow: 'rgba(234, 76, 192, 0.14)',
    onPrimary: palette.white,
    border: 'rgba(14, 12, 18, 0.08)',
    pillBackground: '#EFE8F4',
    glassHighlight: 'rgba(255, 255, 255, 0.85)',
    danger: palette.danger,
    warning: palette.amber,
    success: palette.emerald,
  },
  dark: {
    background: palette.nearBlack,
    surface: palette.darkSurface,
    surfaceElevated: palette.darkElevated,
    surfaceTonal: palette.darkTonal,
    text: palette.white,
    textSecondary: palette.gray,
    textMuted: '#7E758A',
    primary: palette.brandPinkStart,
    primaryDark: palette.brandPinkMiddle,
    primarySoft: palette.brandRoseSoft,
    primaryAccent: palette.brandPinkStart,
    primaryEnd: palette.brandPinkEnd,
    primarySurface: 'rgba(234, 76, 192, 0.17)',
    primaryBorder: 'rgba(248, 180, 232, 0.28)',
    ambientGlow: 'rgba(234, 76, 192, 0.22)',
    onPrimary: palette.white,
    border: 'rgba(255, 255, 255, 0.09)',
    pillBackground: '#1F1B26',
    glassHighlight: 'rgba(255, 255, 255, 0.14)',
    danger: palette.danger,
    warning: palette.amber,
    success: palette.emerald,
  },
};
