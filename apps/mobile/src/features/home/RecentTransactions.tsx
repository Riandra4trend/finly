import { useT } from '@finly/i18n/react';
import type { TransactionView } from '@finly/validation';
import { router } from 'expo-router';
import { useMemo, useState, type FC, type ReactElement } from 'react';
import { StyleSheet, View } from 'react-native';

import { useTransactions, type TransactionFilters } from '@/features/money/api';
import { CAPTURE_SOURCES } from '@/features/money/capture-marker';
import { DayGroups } from '@/features/money/components/DayGroups';
import { groupByDay, type DaySection } from '@/features/money/components/DayHeader';
import { usePendingDeletes } from '@/features/money/deletion';
import { monthRange } from '@/features/money/month';
import { useSelectedMonth } from '@/features/money/selectedMonth';
import { ROUTES, transactionRoute } from '@/features/shell/routes';
import { Button, EmptyState, Icon, ListItem, LoadingState, Pill, Sheet, Text, useTheme } from '@/ui';

export const HOME_FILTER = {
  ALL: 'all',
  EXPENSE: 'expense',
  INCOME: 'income',
  TRANSFER: 'transfer',
  CAPTURED: 'captured',
} as const;

type THomeFilter = (typeof HOME_FILTER)[keyof typeof HOME_FILTER];

const FILTERS: Readonly<Record<THomeFilter, TransactionFilters>> = {
  all: {},
  expense: { type: ['expense', 'bill'] },
  income: { type: ['income'] },
  transfer: { type: ['transfer'] },
  captured: { source: [...CAPTURE_SOURCES] },
};

const RECENT_LIMIT = 12;

export const RecentTransactions: FC = (): ReactElement => {
  const { t } = useT('home');
  const { spacing } = useTheme();
  const month = useSelectedMonth();
  const [filter, setFilter] = useState<THomeFilter>(HOME_FILTER.ALL);
  const [picking, setPicking] = useState(false);
  const range = monthRange(month);
  const query = useTransactions({ ...FILTERS[filter], from: range.from, to: range.to }, RECENT_LIMIT);
  const hidden = usePendingDeletes((s): string[] => s.ids);
  const sections = useMemo((): DaySection[] => {
    const page = query.data?.pages[0];
    return groupByDay((page?.items ?? []).filter((tx): boolean => !hidden.includes(tx.id)), page?.dayTotals ?? []);
  }, [query.data, hidden]);
  const open = (tx: TransactionView): void => router.push(transactionRoute(tx.id));

  let body: ReactElement;
  if (query.isLoading) body = <LoadingState />;
  else if (sections.length === 0) body = <EmptyState icon="swap-vertical-outline" title={filter === HOME_FILTER.ALL ? t('empty') : t('emptyFiltered')} testID="home-transactions-empty" />;
  else body = <DayGroups sections={sections} onOpen={open} testID="home-transactions-list" />;

  return (
    <View style={{ gap: spacing.md }} testID="home-transactions">
      <View style={styles.header}>
        <Text variant="subheading" weight="500" accessibilityRole="header">
          {t('transactions')}
        </Text>
        <Pill label={t(`filter.${filter}`)} chevron="down" accessibilityLabel={`${t('filter.title')}: ${t(`filter.${filter}`)}`} onPress={(): void => setPicking(true)} testID="beranda-filter" />
      </View>
      {body}
      <Button label={t('seeAll')} variant="ghost" icon="list-outline" onPress={(): void => router.push(ROUTES.TRANSAKSI)} testID="beranda-see-all" />
      <Sheet visible={picking} onClose={(): void => setPicking(false)} title={t('filter.title')} testID="beranda-filter-sheet">
        {Object.values(HOME_FILTER).map(
          (key): ReactElement => (
            <ListItem
              key={key}
              title={t(`filter.${key}`)}
              right={key === filter ? <Icon name="checkmark" size={20} color="primary" /> : undefined}
              onPress={(): void => {
                setFilter(key);
                setPicking(false);
              }}
              testID={`beranda-filter-${key}`}
            />
          ),
        )}
      </Sheet>
    </View>
  );
};

const styles = StyleSheet.create({
  header: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between' },
});
