import { create } from 'zustand';

import { useAuthStore } from '@/stores/auth';

import { localDayKey } from './format';
import { monthOf } from './month';

type TSelectedMonthState = { month: string | null };

export const useSelectedMonthStore = create<TSelectedMonthState>()((): TSelectedMonthState => ({ month: null }));

export const setSelectedMonth = (month: string | null): void => useSelectedMonthStore.setState({ month });

/** "YYYY-MM" of today in the user's timezone. */
export const useCurrentMonth = (): string => {
  const tz = useAuthStore((s): string | undefined => s.user?.timezone);
  return monthOf(localDayKey(new Date(), tz));
};

export const useSelectedMonth = (): string => {
  const current = useCurrentMonth();
  const chosen = useSelectedMonthStore((s): string | null => s.month);
  return chosen ?? current;
};

/** Today's local day "YYYY-MM-DD". */
export const useToday = (): string => {
  const tz = useAuthStore((s): string | undefined => s.user?.timezone);
  return localDayKey(new Date(), tz);
};
