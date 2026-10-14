import { useT } from '@finly/i18n/react';
import type { TransactionDetail } from '@finly/validation';
import { router } from 'expo-router';
import type { FC, ReactElement, ReactNode } from 'react';
import { Pressable, StyleSheet, View, type ViewStyle } from 'react-native';

import { accountRoute } from '@/features/shell/routes';
import { formatMoney } from '@/lib/money';
import { useAuthStore } from '@/stores/auth';
import { Icon, Text, useTheme, type IconName } from '@/ui';

import { useAccounts } from '../api';
import { captureMarkerOf } from '../capture-marker';
import { AccountBadge } from '../components/AccountBadge';
import { CategoryTile } from '../components/CategoryTile';
import { categoryName, formatDateTime, formatTime, localDayKey } from '../format';
import { LocationBlock } from '../location/LocationBlock';
import { useDateLabels } from '../useDateLabels';

type TRowProps = { icon: IconName; label: string; value: string; children: ReactNode; onPress?: () => void; testID?: string };

const Row: FC<TRowProps> = (props): ReactElement => {
  const { t } = useT('money');
  const { colors, spacing } = useTheme();
  const content = (
    <>
      <View style={[styles.icon, { backgroundColor: colors.surfaceAlt }]}>
        <Icon name={props.icon} size={18} color="textMuted" />
      </View>
      <Text variant="body" style={styles.grow}>
        {props.label}
      </Text>
      <View style={styles.value}>{props.children}</View>
    </>
  );
  const base: ViewStyle = { ...styles.row, gap: spacing.md, paddingVertical: spacing.md };
  if (!props.onPress) return <View style={base} testID={props.testID}>{content}</View>;
  return (
    <Pressable accessibilityRole="button" accessibilityLabel={t('sheet.rowLabel', { label: props.label, value: props.value })} onPress={props.onPress} testID={props.testID} style={(state): ViewStyle => ({ ...base, opacity: state.pressed ? 0.7 : 1 })}>
      {content}
    </Pressable>
  );
};

type TDetailInfoProps = { tx: TransactionDetail; onPickCategory: () => void };

export const DetailInfo: FC<TDetailInfoProps> = (props): ReactElement => {
  const { t, locale } = useT('money');
  const { colors, radius, spacing } = useTheme();
  const tz = useAuthStore((s): string | undefined => s.user?.timezone);
  const accounts = useAccounts();
  const labels = useDateLabels();
  const tx = props.tx;
  const kind = tx.type === 'expense' || tx.type === 'income';
  const transfer = tx.type === 'transfer';
  const account = tx.account;
  const purpose = account ? accounts.data?.find((a): boolean => a.id === account.id)?.purpose : null;
  const marker = captureMarkerOf(tx);
  const category = categoryName(tx.category, locale) || t('types.other');
  const accountText = account && transfer && tx.toAccount ? t('detail.fromTo', { from: account.name, to: tx.toAccount.name }) : (account?.name ?? '');
  const provenanceKey = Object.prototype.hasOwnProperty.call(PROVENANCE, tx.provenance.channel) ? tx.provenance.channel : 'other';
  const provenance = t(`detail.provenance.${provenanceKey}`, { source: tx.provenance.sourceName ?? '', at: formatDateTime(tx.provenance.at, tz, locale) });
  return (
    <View style={[styles.card, { backgroundColor: colors.surface, borderColor: colors.border, borderRadius: radius.lg + 4, paddingHorizontal: spacing.lg, paddingBottom: spacing.md }]}>
      {kind ? (
        <Row icon="shapes-outline" label={t('sheet.category')} value={category} onPress={tx.editable ? props.onPickCategory : undefined} testID="tx-detail-category">
          <CategoryTile icon={tx.category?.icon} color={tx.category?.color} size={28} />
          <Text variant="body" weight="500" numberOfLines={1} style={styles.shrink}>
            {category}
          </Text>
          {tx.editable ? <Icon name="chevron-forward" size={14} color="textSubtle" /> : null}
        </Row>
      ) : null}
      {account ? (
        <Row
          icon="wallet-outline"
          label={transfer ? t('sheet.accounts') : tx.direction === 'in' ? t('sheet.accountIn') : t('sheet.accountOut')}
          value={accountText}
          onPress={(): void => router.push(accountRoute(account.id))}
        >
          <View style={styles.stack}>
            {purpose && !transfer ? (
              <Text variant="body" weight="500">
                {purpose}
              </Text>
            ) : null}
            <View style={[styles.inline, { gap: spacing.xs }]}>
              <AccountBadge name={account.name} subtype={account.subtype} size={16} />
              <Text
                variant={purpose && !transfer ? 'caption' : 'body'}
                weight={purpose && !transfer ? undefined : '500'}
                color={purpose && !transfer ? 'textMuted' : 'text'}
                numberOfLines={1}
                style={styles.shrink}
              >
                {accountText}
              </Text>
            </View>
          </View>
        </Row>
      ) : null}
      <Row icon="calendar-outline" label={t('sheet.time')} value={formatTime(tx.occurredAt, tz)}>
        <View style={styles.stack}>
          <Text variant="body" weight="500">
            {formatTime(tx.occurredAt, tz)}
          </Text>
          <Text variant="caption" color="textMuted" testID="tx-detail-date">
            {labels.full(localDayKey(tx.occurredAt, tz))}
          </Text>
        </View>
      </Row>
      {tx.feeMinor > 0 ? (
        <Row icon="cash-outline" label={t('detail.fee')} value={formatMoney(tx.feeMinor)}>
          <Text variant="body" weight="500">
            {formatMoney(tx.feeMinor)}
          </Text>
        </Row>
      ) : null}
      {tx.location ? <LocationBlock location={tx.location} /> : null}
      <View style={[styles.provenance, { borderTopColor: colors.border, paddingTop: spacing.md, gap: spacing.xs }]}>
        {marker?.automatic ? (
          <Text variant="small" weight="600" color="primary" testID="tx-detail-auto">
            {t(`auto.rule.${marker.channel}`)}
          </Text>
        ) : null}
        {marker && !marker.automatic ? (
          <Text variant="small" weight="600" color="textMuted" testID="tx-detail-reviewed">
            {t('auto.reviewed')}
          </Text>
        ) : null}
        <Text variant="caption" color="textMuted" testID="tx-detail-provenance">
          {provenance}
        </Text>
      </View>
    </View>
  );
};

const PROVENANCE: Readonly<Record<string, true>> = {
  manual: true,
  android_notification: true,
  email: true,
  ios_share: true,
  android_share: true,
  web_upload: true,
  import: true,
  receipt: true,
  split_bill: true,
  settlement: true,
  system: true,
};

const styles = StyleSheet.create({
  card: { borderWidth: StyleSheet.hairlineWidth },
  row: { flexDirection: 'row', alignItems: 'center' },
  icon: { width: 36, height: 36, borderRadius: 18, alignItems: 'center', justifyContent: 'center' },
  grow: { flex: 1, minWidth: 0 },
  value: { flexDirection: 'row', alignItems: 'center', gap: 8, flexShrink: 1, maxWidth: '60%', justifyContent: 'flex-end' },
  stack: { alignItems: 'flex-end', gap: 2, flexShrink: 1 },
  inline: { flexDirection: 'row', alignItems: 'center' },
  shrink: { flexShrink: 1 },
  provenance: { borderTopWidth: StyleSheet.hairlineWidth },
});
