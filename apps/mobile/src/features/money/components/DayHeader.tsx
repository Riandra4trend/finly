import { useT } from '@finly/i18n/react';
import type { DayTotal, TransactionView } from '@finly/validation';
import { View } from 'react-native';

import { formatMoney } from '@/lib/money';
import { useAuthStore } from '@/stores/auth';
import { useUiStore } from '@/stores/ui';
import { Text, useTheme } from '@/ui';

import { formatDayHeader } from '../format';

export interface DaySection {
  day: string;
  total: DayTotal | undefined;
  data: TransactionView[];
}

/** Groups a page of transactions by local day (already ordered newest first). */
export function groupByDay(items: readonly TransactionView[], totals: readonly DayTotal[]): DaySection[] {
  const byDay = new Map(totals.map((d) => [d.day, d]));
  const sections: DaySection[] = [];
  for (const tx of items) {
    const last = sections[sections.length - 1];
    if (last && last.day === tx.day) last.data.push(tx);
    else sections.push({ day: tx.day, total: byDay.get(tx.day), data: [tx] });
  }
  return sections;
}

/** "Hari ini · Keluar Rp 125.000". */
export function DayHeader({ day, total }: { day: string; total: DayTotal | undefined }) {
  const { t, locale } = useT('money');
  const { colors, spacing } = useTheme();
  const tz = useAuthStore((s) => s.user?.timezone);
  const privacy = useUiStore((s) => s.privacyMode);
  const parts: string[] = [];
  if (total && total.spendMinor !== 0) parts.push(t('list.dayTotal', { amount: privacy ? 'Rp •••••' : formatMoney(total.spendMinor) }));
  if (total && total.incomeMinor !== 0) parts.push(t('list.dayIncome', { amount: privacy ? 'Rp •••••' : formatMoney(total.incomeMinor) }));
  return (
    <View
      style={{
        flexDirection: 'row',
        justifyContent: 'space-between',
        alignItems: 'center',
        paddingHorizontal: spacing.lg,
        paddingTop: spacing.md,
        paddingBottom: spacing.xs,
        backgroundColor: colors.background,
      }}
      accessibilityRole="header"
      testID={`day-${day}`}
    >
      <Text variant="label" color="textMuted">
        {formatDayHeader(day, tz, locale, { today: t('date.today'), yesterday: t('date.yesterday') })}
      </Text>
      <Text variant="small" color="textMuted">
        {parts.join(' · ')}
      </Text>
    </View>
  );
}
