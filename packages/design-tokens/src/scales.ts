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
  xxl: 28,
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
  /** The big balances (Total Saldo, Dompet): light, as in the reference screens. */
  hero: { fontSize: 38, fontWeight: fontWeight.regular, lineHeight: 46 },
  /** A large signed amount in a sheet or dialog (the transaction detail). */
  figure: { fontSize: 30, fontWeight: fontWeight.medium, lineHeight: 38 },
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

/**
 * Window width breakpoints: below `medium` is a phone ("compact", the
 * Material 3 compact class: bottom tabs); from `medium` a side rail (tablets
 * in portrait); from `expanded` a labelled side navigation and multi-column
 * layouts (tablets in landscape, laptops, desktops).
 */
export const breakpoints = {
  medium: 600,
  expanded: 1024,
} as const;

/** Content column widths: forms stay readable, lists and dashboards use more room. */
export const contentWidths = {
  form: maxContentWidth,
  content: 820,
  wide: 1180,
} as const;

/** Side navigation widths on medium (rail) and expanded (labelled) windows. */
export const sideNavWidths = {
  rail: 88,
  full: 248,
} as const;

export const duration = {
  fast: 120,
  normal: 200,
  slow: 320,
} as const;
