import { useT } from '@finly/i18n/react';

import { dayNumber, monthOf, monthParts, previousDay } from './month';
import { useToday } from './selectedMonth';

export type TDateLabels = {
  month: (key: string) => string;
  /** "Hari ini", "Kemarin" or "07 Oktober 2026". */
  day: (day: string) => string;
  /** Always the date: "14 Oktober 2026". */
  full: (day: string) => string;
};

export const useDateLabels = (): TDateLabels => {
  const { t } = useT('money');
  const today = useToday();
  const month = (key: string): string => {
    const parts = monthParts(key);
    return `${t(`months.${parts.month}`)} ${parts.year}`;
  };
  const full = (value: string): string => `${String(dayNumber(value)).padStart(2, '0')} ${month(monthOf(value))}`;
  const day = (value: string): string => {
    if (value === today) return t('date.today');
    if (value === previousDay(today)) return t('date.yesterday');
    return full(value);
  };
  return { month, day, full };
};
