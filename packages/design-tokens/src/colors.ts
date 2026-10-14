import { palette } from './palette.ts';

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
  /** Top of the soft gradient behind a tab screen's header (fades into `background`). */
  backgroundTop: string;
  /** Bottom sheets and dialogs. */
  surfaceRaised: string;
  /** The floating bottom tab bar. */
  tabBar: string;
  /** The active tab's pill. */
  tabActive: string;
  onTabActive: string;
  /** The floating "+" (Catat) button in the middle of the tab bar. */
  fab: string;
  onFab: string;
  /** Filled destructive buttons such as "Hapus". */
  danger: string;
  onDanger: string;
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
    primary: palette.blue600,
    primaryPressed: palette.blue700,
    onPrimary: palette.gray0,
    primarySoft: palette.blue50,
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
    backgroundTop: palette.gray100,
    surfaceRaised: palette.gray0,
    tabBar: palette.gray0,
    tabActive: palette.blue600,
    onTabActive: palette.gray0,
    fab: palette.blue600,
    onFab: palette.gray0,
    danger: palette.red600,
    onDanger: palette.gray0,
  },
  dark: {
    background: palette.ink900,
    surface: palette.ink800,
    surfaceAlt: palette.ink700,
    border: palette.ink650,
    text: palette.ink100,
    textMuted: palette.ink300,
    textSubtle: palette.ink400,
    primary: palette.sky200,
    primaryPressed: palette.sky300,
    onPrimary: palette.navy800,
    primarySoft: palette.sky900,
    positive: palette.mint400,
    positiveSoft: palette.mint900,
    negative: palette.rose300,
    negativeSoft: palette.rose900,
    warning: palette.amber400,
    warningSoft: palette.amber900,
    info: palette.blue400,
    infoSoft: palette.cobalt900,
    overlay: 'rgba(0, 0, 0, 0.6)',
    focus: palette.blue400,
    backgroundTop: palette.inkHero,
    surfaceRaised: palette.ink850,
    tabBar: palette.ink750,
    tabActive: palette.navy700,
    onTabActive: palette.gray0,
    fab: palette.sky200,
    onFab: palette.navy800,
    danger: palette.crimson800,
    onDanger: palette.gray0,
  },
};

export type ColorName = keyof ColorScheme;
