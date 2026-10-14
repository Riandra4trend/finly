import { REPORT_COMPARISON, type TReportComparison } from '@finly/validation';

import { dayStart, localDay } from '../transactions/time.ts';

export type TPeriod = { start: Date; end: Date };

export type TReportPeriods = {
  key: string;
  current: TPeriod;
  previous: TPeriod;
  comparison: TReportComparison;
  /** Every local day of the month, "YYYY-MM-DD". */
  days: string[];
};

const pad = (n: number): string => String(n).padStart(2, '0');

const shiftMonth = (key: string, delta: number): string => {
  const [year, month] = key.split('-').map(Number);
  const first = new Date(Date.UTC(year ?? 1970, (month ?? 1) - 1 + delta, 1));
  return `${first.getUTCFullYear()}-${pad(first.getUTCMonth() + 1)}`;
};

const daysIn = (key: string): number => {
  const [year, month] = key.split('-').map(Number);
  return new Date(Date.UTC(year ?? 1970, month ?? 1, 0)).getUTCDate();
};

export const monthPeriod = (key: string, tz: string): TPeriod => ({
  start: dayStart(`${key}-01`, tz),
  end: dayStart(`${shiftMonth(key, 1)}-01`, tz),
});

export const currentMonthKey = (now: Date, tz: string): string => localDay(now, tz).slice(0, 7);

export const reportPeriods = (key: string, tz: string, now: Date): TReportPeriods => {
  const current = monthPeriod(key, tz);
  const last = monthPeriod(shiftMonth(key, -1), tz);
  const running = now >= current.start && now < current.end;
  const elapsed = now.getTime() - current.start.getTime();
  const previous = running ? { start: last.start, end: new Date(Math.min(last.start.getTime() + elapsed, last.end.getTime())) } : last;
  const days = Array.from({ length: daysIn(key) }, (_, i): string => `${key}-${pad(i + 1)}`);
  return { key, current, previous, comparison: running ? REPORT_COMPARISON.TO_DATE : REPORT_COMPARISON.FULL_MONTH, days };
};
