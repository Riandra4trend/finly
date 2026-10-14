import { useT } from '@finly/i18n/react';
import { REPORT_KIND, type TMonthReportCategory, type TReportKind } from '@finly/validation';
import { useQueryClient } from '@tanstack/react-query';
import { useState, type FC, type ReactElement } from 'react';
import { StyleSheet, View } from 'react-native';

import { MonthSelect } from '@/features/money/components/MonthSelect';
import { useSelectedMonth } from '@/features/money/selectedMonth';
import { useMonthReport } from '@/features/reports/api';
import { BarChart } from '@/features/reports/BarChart';
import { CategoryShareList } from '@/features/reports/CategoryShareList';
import { DonutChart, type TDonutSegment } from '@/features/reports/DonutChart';
import { CHART, ReportControls, type TChart } from '@/features/reports/ReportControls';
import { TabScreen } from '@/features/shell/TabScreen';
import { Amount, Card, EmptyState, ErrorState, LoadingState, Text, useLayout, useTheme } from '@/ui';

const TOP = 5;

const othersSegment = (rows: readonly TMonthReportCategory[], color: string): TDonutSegment[] => {
  const rest = rows.slice(TOP).reduce((sum, r): number => sum + r.shareBp, 0);
  return rest > 0 ? [{ key: 'others', shareBp: rest, color }] : [];
};

const LaporanScreen: FC = (): ReactElement => {
  const { t } = useT('reports');
  const { data, spacing } = useTheme();
  const { twoColumns: wide } = useLayout();
  const queryClient = useQueryClient();
  const month = useSelectedMonth();
  const report = useMonthReport(month);
  const [kind, setKind] = useState<TReportKind>(REPORT_KIND.EXPENSE);
  const [chart, setChart] = useState<TChart>(CHART.BAR);
  const colorOf = (index: number): string => data.chart[index % data.chart.length] ?? data.on.glass;
  const othersColor = data.chart[TOP] ?? data.on.glass;

  const header = (
    <View style={styles.header}>
      <Text variant="heading" weight="500" accessibilityRole="header" style={styles.title}>
        {t('title')}
      </Text>
      <MonthSelect testID="laporan-month" />
    </View>
  );

  let content: ReactElement;
  if (report.isLoading) content = <LoadingState />;
  else if (report.isError || !report.data) content = <ErrorState error={report.error} onRetry={(): void => void report.refetch()} />;
  else {
    const rows = kind === REPORT_KIND.EXPENSE ? report.data.expense : report.data.income;
    const total = kind === REPORT_KIND.EXPENSE ? report.data.expenseMinor : report.data.incomeMinor;
    const top = rows.slice(0, TOP);
    const segments = [...top.map((r, i): TDonutSegment => ({ key: r.category.id, shareBp: r.shareBp, color: colorOf(i) })), ...othersSegment(rows, othersColor)];
    const chartBody =
      chart === CHART.BAR ? <BarChart rows={top} colorOf={colorOf} /> : <DonutChart segments={segments} totalMinor={total} label={t(`totalOf.${kind}`)} icon="receipt-outline" />;
    const chartCard =
      chart === CHART.BAR || wide ? (
        <Card testID="laporan-chart">
          <View style={styles.cardHeader}>
            <Text variant="label" weight="500" style={styles.title}>
              {t(`distribution.${kind}`)}
            </Text>
            <Text variant="small" color="textMuted">
              {t('categories', { count: rows.length })}
            </Text>
          </View>
          {chartBody}
        </Card>
      ) : (
        <View testID="laporan-chart" style={{ paddingVertical: spacing.md }}>
          {chartBody}
        </View>
      );
    const list = (
      <View style={{ gap: spacing.md }}>
        <View style={styles.cardHeader}>
          <Text variant="subheading" weight="500" accessibilityRole="header" style={styles.title}>
            {t(`all.${kind}`)}
          </Text>
          <Text variant="caption" color="textMuted">
            {t('total')}
          </Text>
          <Amount value={total} variant="subheading" weight="500" testID="laporan-total" />
        </View>
        <CategoryShareList kind={kind} rows={rows} colorOf={colorOf} />
        <Text variant="small" color="textSubtle">
          {t(`comparison.${report.data.comparison}`)}
        </Text>
      </View>
    );
    content =
      rows.length === 0 ? (
        <EmptyState icon="stats-chart-outline" title={t(`empty.${kind}`)} testID="laporan-empty" />
      ) : wide ? (
        <View style={[styles.columns, { gap: spacing.xl }]}>
          <View style={styles.column}>{chartCard}</View>
          <View style={styles.column}>{list}</View>
        </View>
      ) : (
        <>
          {chartCard}
          {list}
        </>
      );
  }

  return (
    <TabScreen title={t('title')} testID="laporan-screen" width={wide ? 'wide' : 'form'} glow={200} header={header} onRefresh={(): Promise<void> => queryClient.invalidateQueries()}>
      <ReportControls kind={kind} chart={chart} onKind={setKind} onChart={setChart} />
      {content}
    </TabScreen>
  );
};

export default LaporanScreen;

const styles = StyleSheet.create({
  header: { flexDirection: 'row', alignItems: 'center', gap: 8 },
  title: { flex: 1, minWidth: 0 },
  cardHeader: { flexDirection: 'row', alignItems: 'center', gap: 8 },
  columns: { flexDirection: 'row', alignItems: 'flex-start' },
  column: { flex: 1, minWidth: 0 },
});
