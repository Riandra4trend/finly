// Beranda: two separate cards, Piutang (owed to you) and Utang (you owe), each
// with a total and a count of open obligations (F4 "Everywhere").
import { useT } from '@finly/i18n/react';
import { router } from 'expo-router';
import { View } from 'react-native';

import { Amount, Card, Icon, Text, useTheme } from '@/ui';

import { useBillsRealtime, useDebtSummary } from './api';

function DebtCard({
  title,
  hint,
  total,
  count,
  tone,
  onPress,
  testID,
}: {
  title: string;
  hint: string;
  total: number | null;
  count: number;
  tone: 'positive' | 'negative';
  onPress: () => void;
  testID: string;
}) {
  const { t } = useT('bills');
  const { spacing } = useTheme();
  return (
    <Card onPress={onPress} accessibilityLabel={`${title}, ${hint}`} style={{ flex: 1 }} testID={testID}>
      <View style={{ flexDirection: 'row', alignItems: 'center', gap: spacing.xs }}>
        <Icon name={tone === 'positive' ? 'arrow-down-circle-outline' : 'arrow-up-circle-outline'} size={18} color={tone} />
        <Text variant="label" color="textMuted">
          {title}
        </Text>
      </View>
      {total === null ? (
        <Text variant="subheading" color="textSubtle">
          …
        </Text>
      ) : (
        <Amount value={total} variant="subheading" tone={total > 0 ? tone : 'default'} testID={`${testID}-total`} />
      )}
      <Text variant="small" color="textMuted" testID={`${testID}-count`}>
        {count > 0 ? t('widget.count', { count }) : t('widget.none')}
      </Text>
    </Card>
  );
}

export default function HomeDebtsWidget() {
  const { t } = useT('bills');
  const { spacing } = useTheme();
  const summary = useDebtSummary();
  useBillsRealtime();
  const data = summary.data;
  return (
    <View style={{ flexDirection: 'row', gap: spacing.md }} testID="bills-debts-widget">
      <DebtCard
        title={t('widget.receivable')}
        hint={t('widget.receivableHint')}
        total={data ? data.receivable.totalMinor : null}
        count={data?.receivable.count ?? 0}
        tone="positive"
        onPress={() => router.push('/patungan?view=owed_to_me')}
        testID="bills-widget-piutang"
      />
      <DebtCard
        title={t('widget.payable')}
        hint={t('widget.payableHint')}
        total={data ? data.payable.totalMinor : null}
        count={data?.payable.count ?? 0}
        tone="negative"
        onPress={() => router.push('/patungan?view=i_owe')}
        testID="bills-widget-utang"
      />
    </View>
  );
}
