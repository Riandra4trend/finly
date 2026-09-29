// Finly design tokens: one source for the Expo app (native and web) and any
// future web surface. Pure data, no platform imports.

export const palette = {
  teal50: '#ECFDF8',
  teal100: '#CFF7EA',
  teal200: '#9FECD6',
  teal400: '#2FC7A1',
  teal500: '#11A984',
  teal600: '#0A8A6C',
  teal700: '#0B6E58',
  teal800: '#0D5848',
  teal900: '#0B3F35',
  gray0: '#FFFFFF',
  gray50: '#F6F7F9',
  gray100: '#EEF0F3',
  gray200: '#DFE3E8',
  gray300: '#C4CAD3',
  gray400: '#98A1AE',
  gray500: '#6B7482',
  gray600: '#4D5562',
  gray700: '#353B45',
  gray800: '#22272F',
  gray850: '#1A1E24',
  gray900: '#121519',
  gray950: '#0B0D10',
  red50: '#FEF1F1',
  red400: '#F26B6B',
  red500: '#E04343',
  red600: '#C22F2F',
  amber50: '#FFF8E6',
  amber400: '#F5B83D',
  amber600: '#B7791F',
  blue50: '#EEF5FF',
  blue400: '#5B9BFF',
  blue600: '#2566D6',
  green50: '#EDFBF1',
  green400: '#45C774',
  green600: '#1E8E4A',
} as const;

export interface ColorScheme {
  /** Screen background. */
  background: string;
  /** Cards, sheets, list rows. */
  surface: string;
  /** Inputs, subtle fills, pressed rows. */
  surfaceAlt: string;
  border: string;
  text: string;
  textMuted: string;
  textSubtle: string;
  primary: string;
  primaryPressed: string;
  /** Text and icons on a primary fill. */
  onPrimary: string;
  primarySoft: string;
  /** Money coming in, piutang, success states. */
  positive: string;
  positiveSoft: string;
  /** Money going out, utang, destructive actions, errors. */
  negative: string;
  negativeSoft: string;
  warning: string;
  warningSoft: string;
  info: string;
  infoSoft: string;
  overlay: string;
  focus: string;
}

export const colors: { light: ColorScheme; dark: ColorScheme } = {
  light: {
    background: palette.gray50,
    surface: palette.gray0,
    surfaceAlt: palette.gray100,
    border: palette.gray200,
    text: palette.gray900,
    textMuted: palette.gray600,
    textSubtle: palette.gray500,
    primary: palette.teal600,
    primaryPressed: palette.teal700,
    onPrimary: palette.gray0,
    primarySoft: palette.teal50,
    positive: palette.green600,
    positiveSoft: palette.green50,
    negative: palette.red600,
    negativeSoft: palette.red50,
    warning: palette.amber600,
    warningSoft: palette.amber50,
    info: palette.blue600,
    infoSoft: palette.blue50,
    overlay: 'rgba(11, 13, 16, 0.45)',
    focus: palette.blue400,
  },
  dark: {
    background: palette.gray950,
    surface: palette.gray900,
    surfaceAlt: palette.gray850,
    border: palette.gray800,
    text: palette.gray50,
    textMuted: palette.gray300,
    textSubtle: palette.gray400,
    primary: palette.teal400,
    primaryPressed: palette.teal500,
    onPrimary: palette.gray950,
    primarySoft: palette.teal900,
    positive: palette.green400,
    positiveSoft: '#123222',
    negative: palette.red400,
    negativeSoft: '#3A1717',
    warning: palette.amber400,
    warningSoft: '#3A2C0E',
    info: palette.blue400,
    infoSoft: '#132743',
    overlay: 'rgba(0, 0, 0, 0.6)',
    focus: palette.blue400,
  },
};

export type ColorName = keyof ColorScheme;

/** 4-point spacing scale. */
export const spacing = {
  none: 0,
  xxs: 2,
  xs: 4,
  sm: 8,
  md: 12,
  lg: 16,
  xl: 24,
  xxl: 32,
  xxxl: 48,
} as const;

export const radius = {
  sm: 6,
  md: 10,
  lg: 14,
  xl: 20,
  pill: 999,
} as const;

export const fontSize = {
  xs: 12,
  sm: 14,
  md: 16,
  lg: 18,
  xl: 22,
  xxl: 28,
  display: 34,
} as const;

export const fontWeight = {
  regular: '400',
  medium: '500',
  semibold: '600',
  bold: '700',
} as const;

export const lineHeight = {
  tight: 1.2,
  normal: 1.4,
  relaxed: 1.6,
} as const;

/** Text styles, sized in points (React Native) or px (web). */
export const typography = {
  display: { fontSize: fontSize.display, fontWeight: fontWeight.bold, lineHeight: 40 },
  title: { fontSize: fontSize.xxl, fontWeight: fontWeight.bold, lineHeight: 34 },
  heading: { fontSize: fontSize.xl, fontWeight: fontWeight.semibold, lineHeight: 28 },
  subheading: { fontSize: fontSize.lg, fontWeight: fontWeight.semibold, lineHeight: 24 },
  body: { fontSize: fontSize.md, fontWeight: fontWeight.regular, lineHeight: 22 },
  bodyStrong: { fontSize: fontSize.md, fontWeight: fontWeight.semibold, lineHeight: 22 },
  caption: { fontSize: fontSize.sm, fontWeight: fontWeight.regular, lineHeight: 20 },
  small: { fontSize: fontSize.xs, fontWeight: fontWeight.regular, lineHeight: 16 },
  label: { fontSize: fontSize.sm, fontWeight: fontWeight.medium, lineHeight: 20 },
} as const;

export type TextVariant = keyof typeof typography;

/** Minimum touch target (WCAG 2.5.8 and platform guidance). */
export const minTouchTarget = 44;

/** Widest content column on tablets and desktop web. */
export const maxContentWidth = 640;

export const duration = {
  fast: 120,
  normal: 200,
  slow: 320,
} as const;
