import { useT } from '@finly/i18n/react';
import type { TransactionDetail } from '@finly/validation';
import { Image } from 'expo-image';
import { router } from 'expo-router';
import type { FC, ReactElement } from 'react';
import { StyleSheet, View } from 'react-native';

import { useAuthStore } from '@/stores/auth';
import { Amount, Badge, Button, Card, Divider, ListItem, SectionHeader, Text, useTheme } from '@/ui';

import { formatDateTime } from '../format';

type TDetailExtrasProps = { tx: TransactionDetail; onRefund: () => void };

export const DetailExtras: FC<TDetailExtrasProps> = (props): ReactElement => {
  const { t, locale } = useT('money');
  const { spacing } = useTheme();
  const tz = useAuthStore((s): string | undefined => s.user?.timezone);
  const tx = props.tx;
  const links = Boolean(tx.note || tx.tags.length || tx.links.billId || tx.links.refundOfEntryId || (tx.links.obligationId && tx.type === 'settlement'));
  return (
    <View style={{ gap: spacing.lg }}>
      {tx.status === 'void' ? (
        <Text variant="body" color="textMuted">
          {t('detail.void')}
        </Text>
      ) : null}
      {links ? (
        <Card padded={false}>
          {tx.note ? <ListItem left="document-text-outline" title={tx.note} subtitle={t('detail.note')} /> : null}
          {tx.tags.length > 0 ? (
            <View style={[styles.tags, { gap: spacing.sm, padding: spacing.lg }]}>
              {tx.tags.map(
                (tag): ReactElement => (
                  <Badge key={tag} label={`#${tag}`} tone="info" />
                ),
              )}
            </View>
          ) : null}
          {tx.links.billId ? <ListItem left="receipt-outline" title={t('detail.openBill')} href={`/bills/${tx.links.billId}`} /> : null}
          {tx.links.obligationId && tx.type === 'settlement' ? <ListItem left="checkmark-circle" title={t('detail.openSettlement')} href={`/settle/${tx.links.obligationId}`} /> : null}
          {tx.links.refundOfEntryId ? <ListItem left="arrow-undo-outline" title={t('detail.refundOf')} href={`/transactions/${tx.links.refundOfEntryId}`} /> : null}
        </Card>
      ) : null}
      {tx.attachmentUrl ? (
        <Card title={t('detail.attachment')}>
          <Image source={{ uri: tx.attachmentUrl }} style={styles.photo} contentFit="contain" accessibilityLabel={t('detail.attachment')} />
        </Card>
      ) : null}
      {!tx.editable && (tx.type === 'bill' || tx.type === 'settlement') ? (
        <Text variant="caption" color="textMuted">
          {t('detail.managed')}
        </Text>
      ) : null}
      {tx.status !== 'void' && (tx.type === 'expense' || tx.refundableMinor > 0) ? (
        <View style={[styles.actions, { gap: spacing.sm }]}>
          {tx.type === 'expense' ? (
            <Button label={t('detail.split')} icon="people-outline" variant="secondary" size="sm" onPress={(): void => router.push(`/bills/new?fromTransaction=${tx.id}`)} testID="tx-detail-split" />
          ) : null}
          {tx.refundableMinor > 0 ? <Button label={t('detail.refund')} icon="arrow-undo-outline" variant="secondary" size="sm" onPress={props.onRefund} testID="tx-detail-refund" /> : null}
        </View>
      ) : null}
      {tx.refunds.length > 0 ? (
        <View style={{ gap: spacing.sm }}>
          <SectionHeader title={t('detail.refunds')} />
          <Card padded={false}>
            {tx.refunds.map(
              (r): ReactElement => (
                <ListItem key={r.id} left="arrow-undo-outline" title={formatDateTime(r.occurredAt, tz, locale)} right={<Amount value={r.amountMinor} sign="always" tone="positive" />} href={`/transactions/${r.id}`} />
              ),
            )}
          </Card>
        </View>
      ) : null}
      <View style={{ gap: spacing.sm }}>
        <SectionHeader title={t('detail.history')} />
        <Card padded={false} testID="tx-detail-history">
          {tx.history.map(
            (h, i): ReactElement => (
              <View key={h.entryId}>
                {i > 0 ? <Divider inset={spacing.lg} /> : null}
                <ListItem title={t(`detail.historyActions.${h.action}`)} subtitle={formatDateTime(h.createdAt, tz, locale)} />
              </View>
            ),
          )}
        </Card>
      </View>
    </View>
  );
};

const styles = StyleSheet.create({
  tags: { flexDirection: 'row', flexWrap: 'wrap' },
  photo: { width: '100%', height: 240, borderRadius: 10 },
  actions: { flexDirection: 'row', flexWrap: 'wrap' },
});
