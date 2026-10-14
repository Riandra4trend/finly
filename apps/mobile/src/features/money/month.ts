export const MONTHS_IN_YEAR = 12;
export const DAYS_IN_WEEK = 7;
export const RECENT_MONTHS = 12;

export type TMonthRange = { from: string; to: string };

const pad = (n: number): string => String(n).padStart(2, '0');

export const monthParts = (key: string): { year: number; month: number } => {
  const [year, month] = key.split('-').map(Number);
  return { year: year ?? 1970, month: month ?? 1 };
};

export const monthOf = (day: string): string => day.slice(0, 7);

export const shiftMonth = (key: string, delta: number): string => {
  const { year, month } = monthParts(key);
  const first = new Date(Date.UTC(year, month - 1 + delta, 1));
  return `${first.getUTCFullYear()}-${pad(first.getUTCMonth() + 1)}`;
};

export const daysInMonth = (key: string): number => {
  const { year, month } = monthParts(key);
  return new Date(Date.UTC(year, month, 0)).getUTCDate();
};

export const monthDays = (key: string): string[] => Array.from({ length: daysInMonth(key) }, (_, i): string => `${key}-${pad(i + 1)}`);

export const monthRange = (key: string): TMonthRange => ({ from: `${key}-01`, to: `${key}-${pad(daysInMonth(key))}` });

/** The current month and the ones before it, newest first. */
export const recentMonths = (current: string, count: number = RECENT_MONTHS): string[] =>
  Array.from({ length: count }, (_, i): string => shiftMonth(current, -i));

/** 0 for Monday to 6 for Sunday (Indonesian calendars start on Monday). */
export const weekdayMondayFirst = (day: string): number => {
  const [year, month, date] = day.split('-').map(Number);
  const sundayFirst = new Date(Date.UTC(year ?? 1970, (month ?? 1) - 1, date ?? 1)).getUTCDay();
  return (sundayFirst + DAYS_IN_WEEK - 1) % DAYS_IN_WEEK;
};

/** The month as weeks of 7 cells, Monday first; cells outside the month are null. */
export const calendarWeeks = (key: string): (string | null)[][] => {
  const days = monthDays(key);
  const cells: (string | null)[] = [...Array.from({ length: weekdayMondayFirst(days[0] ?? `${key}-01`) }, (): null => null), ...days];
  while (cells.length % DAYS_IN_WEEK !== 0) cells.push(null);
  return Array.from({ length: cells.length / DAYS_IN_WEEK }, (_, w): (string | null)[] => cells.slice(w * DAYS_IN_WEEK, (w + 1) * DAYS_IN_WEEK));
};

export const dayNumber = (day: string): number => Number(day.slice(8, 10));

export const previousDay = (day: string): string => {
  const [year, month, date] = day.split('-').map(Number);
  return new Date(Date.UTC(year ?? 1970, (month ?? 1) - 1, (date ?? 1) - 1)).toISOString().slice(0, 10);
};
