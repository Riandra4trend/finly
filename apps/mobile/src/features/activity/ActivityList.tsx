import { useT } from '@finly/i18n/react';
import { REPORT_KIND, type DayTotal, type TReportKind, type TransactionView } from '@finly/validation';
import { router } from 'expo-router';
import { useMemo, type FC, type ReactElement } from 'react';
import { View } from 'react-native';

import { useTransactions, type TransactionFilters } from '@/features/money/api';
import { DayGroups } from '@/features/money/components/DayGroups';
import { groupByDay, type DaySection } from '@/features/money/components/DayHeader';
import { usePendingDeletes } from '@/features/money/deletion';
import { monthRange } from '@/features/money/month';
import { transactionRoute } from '@/features/shell/routes';
import { Button, EmptyState, ErrorState, LoadingState, useTheme } from '@/ui';

type TActivityListProps = {
  month: string;
  day: string | null;
  kind: TReportKind | null;
};

const PAGE = 30;

const KIND_FILTER: Readonly<Record<TReportKind, TransactionFilters>> = {
  [REPORT_KIND.EXPENSE]: { type: ['expense', 'bill'] },
  [REPORT_KIND.INCOME]: { type: ['income'] },
};

export const ActivityList: FC<TActivityListProps> = (props): ReactElement => {
  const { t } = useT('activity');
  const { spacing } = useTheme();
  const range = props.day ? { from: props.day, to: props.day } : monthRange(props.month);
  const query = useTransactions({ ...(props.kind ? KIND_FILTER[props.kind] : {}), ...range }, PAGE);
  const hidden = usePendingDeletes((s): string[] => s.ids);
  const sections = useMemo((): DaySection[] => {
    const pages = query.data?.pages ?? [];
    const items = pages.flatMap((p): TransactionView[] => p.items).filter((tx): boolean => !hidden.includes(tx.id));
    return groupByDay(items, pages.flatMap((p): DayTotal[] => p.dayTotals));
  }, [query.data, hidden]);

  if (query.isLoading) return <LoadingState />;
  if (query.isError && !query.data) return <ErrorState error={query.error} onRetry={(): void => void query.refetch()} />;
  if (sections.length === 0) return <EmptyState icon="calendar-outline" title={t('empty')} testID="aktivitas-empty" />;
  return (
    <View style={{ gap: spacing.md }}>
      <DayGroups sections={sections} onOpen={(tx): void => router.push(transactionRoute(tx.id))} testID="aktivitas-list" />
      {query.hasNextPage ? (
        <Button label={t('loadMore')} variant="ghost" loading={query.isFetchingNextPage} onPress={(): void => void query.fetchNextPage()} testID="aktivitas-load-more" />
      ) : null}
    </View>
  );
};
