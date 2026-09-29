// Beranda: this month's spending versus last month (same period and total),
// income, and the top spending categories. Transfers and refunds are handled
// by the ledger: transfers are never spending, refunds reduce it.
import { useT } from '@finly/i18n/react';
import { router } from 'expo-router';
import { View } from 'react-native';

import { formatMoney } from '@/lib/money';
import { useUiStore } from '@/stores/ui';
import { Amount, Button, Card, ErrorState, LoadingState, Text, useTheme } from '@/ui';

import { useMoneySummary } from './api';
import { CategoryIcon } from './components/Visuals';
import { categoryName } from './format';

function Bar({ label, value, max, tone }: { label: string; value: number; max: number; tone: 'primary' | 'muted' }) {
  const { colors, spacing, radius } = useTheme();
  const width = max > 0 ? Math.max(2, Math.round((Math.max(0, value) / max) * 100)) : 0;
  return (
    <View style={{ gap: spacing.xxs }}>
      <View style={{ flexDirection: 'row', justifyContent: 'space-between' }}>
        <Text variant="small" color="textMuted">
          {label}
        </Text>
        <Amount value={value} variant="small" />
      </View>
      <View style={{ height: 8, borderRadius: radius.pill, backgroundColor: colors.surfaceAlt, overflow: 'hidden' }}>
        <View style={{ width: `${width}%`, height: 8, borderRadius: radius.pill, backgroundColor: tone === 'primary' ? colors.primary : colors.textSubtle }} />
      </View>
    </View>
  );
}

export default function HomeMonthWidget() {
  const { t, locale } = useT('money');
  const { spacing } = useTheme();
  const privacy = useUiStore((s) => s.privacyMode);
  const summary = useMoneySummary();

  if (summary.isLoading) {
    return (
      <Card title={t('home.month')}>
        <LoadingState />
      </Card>
    );
  }
  if (summary.isError || !summary.data) {
    return (
      <Card title={t('home.month')}>
        <ErrorState error={summary.error} onRetry={() => void summary.refetch()} />
      </Card>
    );
  }
  const m = summary.data.month;
  const pct = m.changePct;
  const comparison =
    pct === null ? t('home.noLastMonth') : pct < 0 ? t('home.lessThanLast', { pct: Math.abs(pct) }) : pct > 0 ? t('home.moreThanLast', { pct }) : t('home.sameAsLast');
  const max = Math.max(m.spendMinor, m.lastMonthToDateSpendMinor);

  return (
    <Card
      title={t('home.month')}
      action={<Button label={t('common:actions.seeAll')} size="sm" variant="ghost" onPress={() => router.push('/transaksi')} />}
      testID="home-month"
    >
      <View style={{ gap: spacing.xxs }}>
        <Text variant="label" color="textMuted">
          {t('home.spent')}
        </Text>
        <Amount value={m.spendMinor} variant="title" testID="home-month-spend" />
        <Text variant="caption" color={pct === null ? 'textMuted' : pct <= 0 ? 'positive' : 'negative'} testID="home-month-comparison">
          {comparison}
        </Text>
      </View>
      <View style={{ gap: spacing.sm }}>
        <Bar label={t('home.thisMonthBar')} value={m.spendMinor} max={max} tone="primary" />
        <Bar label={t('home.lastMonthBar')} value={m.lastMonthToDateSpendMinor} max={max} tone="muted" />
        <Text variant="small" color="textSubtle">
          {t('home.lastMonthTotal', { amount: privacy ? 'Rp •••••' : formatMoney(m.lastMonthSpendMinor) })}
        </Text>
      </View>
      {m.incomeMinor !== 0 ? (
        <View style={{ flexDirection: 'row', justifyContent: 'space-between' }}>
          <Text variant="body">{t('home.income')}</Text>
          <Amount value={m.incomeMinor} tone="positive" />
        </View>
      ) : null}
      <View style={{ gap: spacing.sm }}>
        <Text variant="label" color="textMuted">
          {t('home.topCategories')}
        </Text>
        {summary.data.topCategories.length === 0 ? (
          <Text variant="caption" color="textMuted">
            {t('home.noSpending')}
          </Text>
        ) : (
          summary.data.topCategories.map((c) => (
            <View key={c.category.id} style={{ flexDirection: 'row', alignItems: 'center', gap: spacing.md }}>
              <CategoryIcon icon={c.category.icon} color={c.category.color} size={30} />
              <Text variant="body" style={{ flex: 1 }} numberOfLines={1}>
                {categoryName(c.category, locale)}
              </Text>
              <Amount value={c.spendMinor} variant="label" />
            </View>
          ))
        )}
      </View>
    </Card>
  );
}
