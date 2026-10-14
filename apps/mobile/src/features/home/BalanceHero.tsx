import { minTouchTarget } from '@finly/design-tokens';
import { useT } from '@finly/i18n/react';
import type { FC, ReactElement } from 'react';
import { ActivityIndicator, StyleSheet, View } from 'react-native';

import { useMoneySummary } from '@/features/money/api';
import { useOutboxSync } from '@/features/money/outbox';
import { useUiStore } from '@/stores/ui';
import { Amount, Icon, IconButton, Text, useTheme } from '@/ui';

const WeekChange: FC<{ change: number }> = (props): ReactElement => {
  const { t } = useT('home');
  const { colors, radius, spacing } = useTheme();
  const up = props.change >= 0;
  return (
    <View style={[styles.pill, { backgroundColor: colors.surfaceAlt, borderRadius: radius.pill, gap: spacing.xs, paddingHorizontal: spacing.md }]} testID="home-week-change">
      <Icon name={up ? 'trending-up' : 'trending-down'} size={16} color="textMuted" />
      {props.change === 0 ? (
        <Text variant="small" color="textMuted">
          {t('weekSame')}
        </Text>
      ) : (
        <>
          <Amount value={props.change} sign="always" variant="small" tone="muted" />
          <Text variant="small" color="textMuted">
            {t('weekSince')}
          </Text>
        </>
      )}
    </View>
  );
};

export const BalanceHero: FC = (): ReactElement => {
  const { t } = useT('home');
  const { spacing } = useTheme();
  useOutboxSync();
  const summary = useMoneySummary();
  const privacy = useUiStore((s): boolean => s.privacyMode);
  const togglePrivacy = useUiStore((s): (() => void) => s.togglePrivacyMode);
  return (
    <View style={[styles.hero, { gap: spacing.sm }]} testID="home-balances">
      <View style={styles.labelRow}>
        <View style={styles.balance} />
        <Text variant="body" color="textMuted">
          {t('totalBalance')}
        </Text>
        <IconButton icon={privacy ? 'eye-off-outline' : 'eye-outline'} size={18} color="textSubtle" accessibilityLabel={privacy ? t('showBalance') : t('hideBalance')} onPress={togglePrivacy} testID="beranda-privacy-toggle" />
      </View>
      {summary.data ? <Amount value={summary.data.netWorthMinor} variant="hero" testID="home-net-worth" /> : <ActivityIndicator />}
      {summary.data ? <WeekChange change={summary.data.weekChangeMinor} /> : null}
    </View>
  );
};

const styles = StyleSheet.create({
  hero: { alignItems: 'center', paddingVertical: 8 },
  labelRow: { flexDirection: 'row', alignItems: 'center', marginBottom: -8 },
  balance: { width: minTouchTarget },
  pill: { flexDirection: 'row', alignItems: 'center', minHeight: 30 },
});
