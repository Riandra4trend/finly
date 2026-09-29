// A live bill card for the circle activity feed (feed item type
// "bill.published", data { billId, title, totalMinor }). The circles stream's
// feed can render it: <BillActivityCard billId={item.data.billId} />. The
// status follows bill:updated and obligation:updated through useBillsRealtime.
import { useT } from '@finly/i18n/react';
import { router } from 'expo-router';
import { View } from 'react-native';

import { Amount, Badge, Card, Text, useTheme } from '@/ui';

import { useBill, useBillsRealtime } from './api';
import { ProgressBar } from './components/Chip';

export default function BillActivityCard({ billId, title }: { billId: string; title?: string }) {
  const { t } = useT('bills');
  const { spacing } = useTheme();
  const query = useBill(billId);
  useBillsRealtime(billId);
  const bill = query.data;
  const obligations = (bill?.obligations ?? []).filter((o) => o.status !== 'cancelled');
  const settled = obligations.filter((o) => o.status === 'confirmed' || o.status === 'forgiven').length;
  const status = !bill ? null : bill.status === 'void' ? 'void' : obligations.length > 0 && settled === obligations.length ? 'settled' : bill.status;
  return (
    <Card onPress={() => router.push(`/bills/${billId}`)} accessibilityLabel={bill?.title ?? title ?? ''} testID={`bill-activity-${billId}`}>
      <View style={{ flexDirection: 'row', alignItems: 'center', gap: spacing.sm }}>
        <Text variant="bodyStrong" style={{ flex: 1 }} numberOfLines={1}>
          {bill?.title ?? title ?? '…'}
        </Text>
        {status ? <Badge label={t(`status.${status}`)} tone={status === 'settled' ? 'positive' : status === 'void' ? 'neutral' : 'info'} /> : null}
      </View>
      {bill ? (
        <>
          <Amount value={bill.totalMinor} variant="subheading" />
          {obligations.length > 0 ? (
            <>
              <ProgressBar value={settled / obligations.length} accessibilityLabel={t('payer.progress', { settled, total: obligations.length })} />
              <Text variant="small" color="textMuted">
                {t('payer.progress', { settled, total: obligations.length })}
              </Text>
            </>
          ) : null}
        </>
      ) : null}
    </Card>
  );
}
