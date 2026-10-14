import { BASIS_POINTS, REPORT_KIND, type TReportKind } from '@finly/validation';

export const CHANGE_TONE = {
  GOOD: 'good',
  BAD: 'bad',
  NEUTRAL: 'neutral',
} as const;

export type TChangeTone = (typeof CHANGE_TONE)[keyof typeof CHANGE_TONE];

const PERCENT = 100;
const ONE_DECIMAL_BELOW = 10;

export const shareText = (shareBp: number, locale: string): string => {
  const pct = (shareBp / BASIS_POINTS) * PERCENT;
  if (pct >= ONE_DECIMAL_BELOW || pct === 0) return `${Math.round(pct)}%`;
  const text = pct.toFixed(1).replace(/\.0$/, '');
  return `${locale === 'en' ? text : text.replace('.', ',')}%`;
};

export const changeText = (pct: number): string => `${pct > 0 ? '+' : ''}${pct}%`;

export const changeTone = (kind: TReportKind, pct: number | null): TChangeTone => {
  if (pct === null || pct === 0) return CHANGE_TONE.NEUTRAL;
  const rising = pct > 0;
  return (kind === REPORT_KIND.INCOME) === rising ? CHANGE_TONE.GOOD : CHANGE_TONE.BAD;
};

/** Bar heights relative to the largest share (at least a sliver for any share above zero). */
export const barRatios = (shares: readonly number[]): number[] => {
  const max = Math.max(0, ...shares);
  return shares.map((s): number => (max > 0 && s > 0 ? Math.max(0.04, s / max) : 0));
};
