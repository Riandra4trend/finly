// My bills (Patungan tab) and a circle's bills (Tagihan tab): one row per
// bill with the viewer's role and what is still open for them.
import { useT } from '@finly/i18n/react';
import type { BillListView, BillSummary } from '@finly/validation';
import { router } from 'expo-router';
import { View } from 'react-native';

import { Amount, Badge, Button, Card, Divider, EmptyState, ErrorState, ListItem, LoadingState, Text, useTheme } from '@/ui';

import { useBillList } from '../api';
import { billStatusKey, formatDate } from '../format';

function RowRight({ bill }: { bill: BillSummary }) {
  const { t } = useT('bills');
  const { spacing } = useTheme();
  if (bill.status === 'draft') {
    return <Badge label={t(billStatusKey(bill))} tone={bill.selfClaim ? 'info' : 'neutral'} />;
  }
  if (bill.status === 'void') return <Badge label={t('status.void')} tone="neutral" />;
  let amount: number | null = null;
  let caption = '';
  let tone: 'positive' | 'negative' = 'positive';
  if (bill.owedToMeMinor > 0) {
    amount = bill.owedToMeMinor;
    caption = t('row.toCollect');
  } else if (bill.iOweMinor > 0) {
    amount = bill.iOweMinor;
    caption = t('row.toPay');
    tone = 'negative';
  }
  if (amount === null) {
    return (
      <View style={{ alignItems: 'flex-end', gap: spacing.xxs }}>
        <Amount value={bill.totalMinor} variant="label" tone="muted" />
        <Badge label={bill.status === 'settled' || bill.obligationCount === bill.settledCount ? t('row.allSettled') : t(billStatusKey(bill))} tone="positive" />
      </View>
    );
  }
  return (
    <View style={{ alignItems: 'flex-end' }}>
      <Amount value={amount} variant="bodyStrong" tone={tone} />
      <Text variant="small" color="textMuted">
        {caption}
      </Text>
    </View>
  );
}

export function BillRow({ bill, showCircle = true }: { bill: BillSummary; showCircle?: boolean }) {
  const { t, locale } = useT('bills');
  const parts = [
    showCircle && bill.circleName ? bill.circleName : null,
    formatDate(bill.occurredAt, locale),
    t(`roles.${bill.myRole}`),
  ].filter(Boolean);
  return (
    <ListItem
      title={bill.title}
      subtitle={parts.join(' · ')}
      left={bill.status === 'draft' ? 'create-outline' : bill.myRole === 'payer' ? 'wallet-outline' : 'receipt-outline'}
      right={<RowRight bill={bill} />}
      onPress={() => router.push(`/bills/${bill.id}`)}
      testID={`bill-row-${bill.id}`}
    />
  );
}

export function BillListSection({
  view,
  circleId,
  emptyText,
  onCreate,
  testID,
}: {
  view: BillListView;
  circleId?: string;
  emptyText: string;
  onCreate?: () => void;
  testID?: string;
}) {
  const { t } = useT('bills');
  const query = useBillList(view, circleId);
  if (query.isPending) return <LoadingState />;
  if (query.isError) return <ErrorState error={query.error} onRetry={() => void query.refetch()} />;
  const items = query.data.pages.flatMap((p) => p.items);
  if (items.length === 0) {
    return (
      <EmptyState
        icon="receipt-outline"
        title={t('common:states.empty')}
        body={emptyText}
        testID={testID ? `${testID}-empty` : undefined}
        {...(onCreate ? { action: { label: t('list.new'), onPress: onCreate, testID: 'bills-empty-new' } } : {})}
      />
    );
  }
  return (
    <View style={{ gap: 12 }} testID={testID}>
      <Card padded={false}>
        {items.map((bill, i) => (
          <View key={bill.id}>
            {i > 0 ? <Divider inset={64} /> : null}
            <BillRow bill={bill} showCircle={!circleId} />
          </View>
        ))}
      </Card>
      {query.hasNextPage ? (
        <Button label={t('list.loadMore')} variant="ghost" loading={query.isFetchingNextPage} onPress={() => void query.fetchNextPage()} />
      ) : null}
    </View>
  );
}
