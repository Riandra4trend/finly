import { useT } from '@finly/i18n/react';
import type { TransactionView } from '@finly/validation';
import { Pressable, View } from 'react-native';

import { useAuthStore } from '@/stores/auth';
import { Amount, Badge, Icon, Text, useTheme } from '@/ui';

import { categoryName, formatTime } from '../format';
import { CategoryIcon } from './Visuals';

export interface TransactionRowProps {
  tx: TransactionView;
  onPress?: () => void;
  onLongPress?: () => void;
  selected?: boolean;
  selecting?: boolean;
}

/** One transaction in a list: icon, description, category · account · time, signed amount, badges. */
export function TransactionRow({ tx, onPress, onLongPress, selected, selecting }: TransactionRowProps) {
  const { t, locale } = useT('money');
  const { colors, spacing } = useTheme();
  const tz = useAuthStore((s) => s.user?.timezone);
  const isTransfer = tx.type === 'transfer';
  const title = tx.merchant || tx.description;
  const accountText = isTransfer && tx.toAccount ? `${tx.account?.name ?? ''} → ${tx.toAccount.name}` : (tx.account?.name ?? '');
  const categoryText = isTransfer ? t('types.transfer') : tx.category ? categoryName(tx.category, locale) : t(`types.${tx.type}`);
  const subtitle = [categoryText, accountText, formatTime(tx.occurredAt, tz)].filter(Boolean).join(' · ');
  const signed = tx.direction === 'out' ? -tx.amountMinor : tx.amountMinor;
  const badges = tx.badges.filter((b) => b !== 'edited');

  return (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel={`${title}, ${subtitle}`}
      accessibilityState={selecting ? { selected: Boolean(selected) } : undefined}
      onPress={onPress}
      onLongPress={onLongPress}
      testID={`tx-row-${tx.id}`}
      style={({ pressed }) => ({
        flexDirection: 'row',
        alignItems: 'center',
        gap: spacing.md,
        paddingHorizontal: spacing.lg,
        paddingVertical: spacing.md,
        minHeight: 60,
        backgroundColor: selected ? colors.primarySoft : pressed ? colors.surfaceAlt : 'transparent',
      })}
    >
      {selecting ? <Icon name={selected ? 'checkbox-outline' : 'square-outline'} size={22} color={selected ? 'primary' : 'textSubtle'} /> : null}
      {isTransfer ? (
        <View style={{ width: 36, height: 36, borderRadius: 18, backgroundColor: colors.infoSoft, alignItems: 'center', justifyContent: 'center' }}>
          <Icon name="swap-horizontal-outline" size={20} color="info" />
        </View>
      ) : (
        <CategoryIcon icon={tx.category?.icon} color={tx.category?.color} />
      )}
      <View style={{ flex: 1, gap: 2 }}>
        <Text variant="body" numberOfLines={1}>
          {title}
        </Text>
        <Text variant="caption" color="textMuted" numberOfLines={1}>
          {subtitle}
        </Text>
        {badges.length > 0 ? (
          <View style={{ flexDirection: 'row', gap: spacing.xs, flexWrap: 'wrap' }}>
            {badges.map((b) => (
              <Badge key={b} label={t(`badges.${b}`)} tone={b === 'refund' ? 'positive' : b === 'pending_review' ? 'warning' : 'neutral'} />
            ))}
          </View>
        ) : null}
      </View>
      <Amount value={isTransfer ? tx.amountMinor : signed} sign={isTransfer ? 'never' : 'always'} tone={isTransfer ? 'default' : 'auto'} variant="bodyStrong" />
    </Pressable>
  );
}
