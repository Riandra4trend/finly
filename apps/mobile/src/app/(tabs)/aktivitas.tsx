import { useT } from '@finly/i18n/react';
import type { TReportKind } from '@finly/validation';
import { useQueryClient } from '@tanstack/react-query';
import { router } from 'expo-router';
import { useState, type FC, type ReactElement } from 'react';
import { StyleSheet, View } from 'react-native';

import { ActivityList } from '@/features/activity/ActivityList';
import { FlowTiles } from '@/features/activity/FlowTiles';
import { MonthCalendar } from '@/features/activity/MonthCalendar';
import { MonthSelect } from '@/features/money/components/MonthSelect';
import { useSelectedMonth, useToday } from '@/features/money/selectedMonth';
import { useDateLabels } from '@/features/money/useDateLabels';
import { useMonthReport } from '@/features/reports/api';
import { ROUTES } from '@/features/shell/routes';
import { TabScreen } from '@/features/shell/TabScreen';
import { Button, IconButton, Text, useLayout, useTheme } from '@/ui';

const AktivitasScreen: FC = (): ReactElement => {
  const { t } = useT('activity');
  const { spacing } = useTheme();
  const { twoColumns: wide } = useLayout();
  const queryClient = useQueryClient();
  const month = useSelectedMonth();
  const today = useToday();
  const labels = useDateLabels();
  const report = useMonthReport(month);
  const [day, setDay] = useState<string | null>(null);
  const [kind, setKind] = useState<TReportKind | null>(null);
  const [seenMonth, setSeenMonth] = useState(month);
  if (seenMonth !== month) {
    setSeenMonth(month);
    setDay(null);
  }

  const header = (
    <View style={styles.header}>
      <Text variant="heading" weight="500" accessibilityRole="header" style={styles.title}>
        {t('title')}
      </Text>
      <IconButton icon="search" accessibilityLabel={t('search')} onPress={(): void => router.push(ROUTES.TRANSAKSI)} testID="aktivitas-search" />
      <MonthSelect testID="aktivitas-month" />
    </View>
  );
  const overview = (
    <View style={{ gap: spacing.lg }}>
      <MonthCalendar month={month} days={report.data?.days ?? []} today={today} selected={day} onSelect={setDay} />
      <FlowTiles incomeMinor={report.data?.incomeMinor} expenseMinor={report.data?.expenseMinor} selected={kind} onSelect={setKind} />
    </View>
  );
  const list = (
    <View style={{ gap: spacing.md }}>
      {day ? <Button label={t('dayFilterClear', { day: labels.day(day) })} variant="ghost" icon="close-circle-outline" onPress={(): void => setDay(null)} testID="aktivitas-clear-day" /> : null}
      <ActivityList month={month} day={day} kind={kind} />
    </View>
  );
  return (
    <TabScreen title={t('title')} testID="aktivitas-screen" width={wide ? 'wide' : 'form'} glow={200} header={header} onRefresh={(): Promise<void> => queryClient.invalidateQueries()}>
      {wide ? (
        <View style={[styles.columns, { gap: spacing.xl }]}>
          <View style={styles.column}>{overview}</View>
          <View style={styles.column}>{list}</View>
        </View>
      ) : (
        <>
          {overview}
          {list}
        </>
      )}
    </TabScreen>
  );
};

export default AktivitasScreen;

const styles = StyleSheet.create({
  header: { flexDirection: 'row', alignItems: 'center', gap: 8 },
  title: { flex: 1, minWidth: 0 },
  columns: { flexDirection: 'row', alignItems: 'flex-start' },
  column: { flex: 1, minWidth: 0 },
});
