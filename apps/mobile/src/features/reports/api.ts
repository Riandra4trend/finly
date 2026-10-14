import type { TMonthReport } from '@finly/validation';
import { keepPreviousData, useQuery, type UseQueryResult } from '@tanstack/react-query';

import { api } from '@/lib/api';

export const reportKeys = {
  month: (month: string): readonly ['money', 'report', string] => ['money', 'report', month],
};

export const useMonthReport = (month: string): UseQueryResult<TMonthReport> =>
  useQuery({
    queryKey: reportKeys.month(month),
    queryFn: (): Promise<TMonthReport> => api.get<TMonthReport>('/v1/reports/month', { query: { month } }),
    placeholderData: keepPreviousData,
  });
