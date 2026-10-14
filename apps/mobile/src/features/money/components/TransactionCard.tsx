import { useT } from '@finly/i18n/react';
import type { TransactionView } from '@finly/validation';
import type { FC, ReactElement } from 'react';
import { Pressable, StyleSheet, View, type ViewStyle } from 'react-native';

import { formatMoney } from '@/lib/money';
import { useAuthStore } from '@/stores/auth';
import { useUiStore } from '@/stores/ui';
import { Amount, Icon, isHovered, Text, useLayout, useTheme } from '@/ui';

import { CAPTURE_CHANNEL, captureMarkerOf, type TCaptureMarker } from '../capture-marker';
import { formatTime } from '../format';
import { AccountBadge } from './AccountBadge';
import { CategoryTile } from './CategoryTile';

type TTransactionCardProps = {
  tx: TransactionView;
  onPress: () => void;
};

type TMarkerChipProps = { marker: TCaptureMarker; label: string; testID: string };

const MarkerChip: FC<TMarkerChipProps> = (props): ReactElement => {
  const { colors, radius } = useTheme();
  const tone = props.marker.automatic ? 'primary' : 'textMuted';
  return (
    <View style={[styles.row, styles.marker, { backgroundColor: props.marker.automatic ? colors.primarySoft : colors.surfaceAlt, borderRadius: radius.pill }]} testID={props.testID}>
      <Icon name={props.marker.channel === CAPTURE_CHANNEL.EMAIL ? 'mail' : 'notifications'} size={10} color={tone} />
      <Text variant="small" weight="600" color={tone} numberOfLines={1} style={styles.markerText}>
        {props.label}
      </Text>
    </View>
  );
};

export const TransactionCard: FC<TTransactionCardProps> = (props): ReactElement => {
  const { t } = useT('money');
  const { colors, radius, spacing } = useTheme();
  const { compact } = useLayout();
  const tz = useAuthStore((s): string | undefined => s.user?.timezone);
  const privacyMode = useUiStore((s): boolean => s.privacyMode);
  const tx = props.tx;
  const transfer = tx.type === 'transfer';
  const title = tx.merchant || tx.description;
  const fallback = tx.type === 'bill' ? t('types.bill') : '';
  const account = transfer && tx.toAccount ? `${tx.account?.name ?? ''} → ${tx.toAccount.name}` : (tx.account?.name ?? fallback);
  const marker = captureMarkerOf(tx);
  const markerLabel = marker ? t(marker.automatic ? `auto.${marker.channel}` : `auto.from.${marker.channel}`) : null;
  const markerShort = marker ? t(marker.automatic ? 'auto.marker' : `auto.fromShort.${marker.channel}`) : null;
  const shown = transfer || tx.direction !== 'out' ? tx.amountMinor : -tx.amountMinor;
  const sign = transfer ? 'never' : 'always';
  const spokenAmount = privacyMode ? t('common:privacy.hidden') : formatMoney(shown, tx.currency, { sign });
  const time = formatTime(tx.occurredAt, tz);
  return (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel={[title, spokenAmount, account, markerLabel, time].filter(Boolean).join(', ')}
      onPress={props.onPress}
      testID={`tx-card-${tx.id}`}
      style={(state): ViewStyle => ({
        ...styles.card,
        gap: spacing.md,
        padding: spacing.md + spacing.xxs,
        borderRadius: radius.lg + 4,
        borderColor: colors.border,
        backgroundColor: state.pressed || isHovered(state) ? colors.surfaceAlt : colors.surface,
      })}
    >
      <CategoryTile icon={tx.category?.icon} color={tx.category?.color} transfer={transfer} size={46} />
      <View style={styles.body}>
        <Text variant="body" weight="500" numberOfLines={1}>
          {title}
        </Text>
        <View style={[styles.row, { gap: spacing.xs }]}>
          {tx.account ? <AccountBadge name={tx.account.name} subtype={tx.account.subtype} size={16} /> : null}
          <Text variant="caption" color="textMuted" numberOfLines={1} style={styles.shrink}>
            {account}
          </Text>
          {marker ? (
            <MarkerChip marker={marker} label={(compact ? markerShort : markerLabel) ?? ''} testID={`tx-card-${marker.automatic ? 'auto' : 'from'}-${tx.id}`} />
          ) : null}
        </View>
      </View>
      <View style={styles.end}>
        <Amount value={shown} sign={sign} tone={transfer ? 'default' : 'auto'} variant="body" weight="500" />
        <Text variant="small" color="textSubtle">
          {time}
        </Text>
      </View>
    </Pressable>
  );
};

const styles = StyleSheet.create({
  card: { flexDirection: 'row', alignItems: 'center', borderWidth: StyleSheet.hairlineWidth },
  body: { flex: 1, minWidth: 0, gap: 4 },
  row: { flexDirection: 'row', alignItems: 'center' },
  shrink: { flexShrink: 1, minWidth: 0 },
  marker: { gap: 3, paddingHorizontal: 6, paddingVertical: 1, flexShrink: 0 },
  markerText: { fontSize: 10, lineHeight: 14 },
  end: { alignItems: 'flex-end', gap: 4 },
});
