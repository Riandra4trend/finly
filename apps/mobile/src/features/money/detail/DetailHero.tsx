import { useT } from '@finly/i18n/react';
import type { TransactionDetail } from '@finly/validation';
import type { FC, ReactElement } from 'react';
import { StyleSheet, View } from 'react-native';

import { Amount, Badge, Icon, Text, useTheme, type ColorName, type IconName } from '@/ui';

type TDetailHeroProps = { tx: TransactionDetail };

type TLook = { icon: IconName; fg: ColorName; bg: ColorName };

const LOOK: Readonly<Record<'in' | 'out' | 'neutral', TLook>> = {
  in: { icon: 'trending-up', fg: 'positive', bg: 'positiveSoft' },
  out: { icon: 'trending-down', fg: 'negative', bg: 'negativeSoft' },
  neutral: { icon: 'swap-horizontal', fg: 'info', bg: 'infoSoft' },
};

export const DetailHero: FC<TDetailHeroProps> = (props): ReactElement => {
  const { t } = useT('money');
  const { colors, radius, spacing } = useTheme();
  const tx = props.tx;
  const transfer = tx.type === 'transfer';
  const look = LOOK[transfer ? 'neutral' : tx.direction];
  const signed = tx.direction === 'out' ? -tx.amountMinor : tx.amountMinor;
  const badges = tx.badges.filter((b): boolean => b !== 'edited');
  return (
    <View style={[styles.hero, { gap: spacing.sm }]}>
      <View style={[styles.pill, { borderColor: colors[look.fg], backgroundColor: colors[look.bg], borderRadius: radius.pill, gap: spacing.xs }]} testID="tx-detail-type">
        <Icon name={look.icon} size={14} color={look.fg} />
        <Text variant="small" weight="600" color={look.fg}>
          {t(`types.${tx.type}`)}
        </Text>
      </View>
      <Amount value={transfer ? tx.amountMinor : signed} sign={transfer ? 'never' : 'always'} tone={transfer ? 'default' : 'auto'} variant="figure" testID="tx-detail-amount" />
      <Text variant="subheading" weight="400" align="center" testID="tx-detail-title">
        {tx.merchant || tx.description}
      </Text>
      {badges.length > 0 ? (
        <View style={[styles.badges, { gap: spacing.xs }]}>
          {badges.map(
            (b): ReactElement => (
              <Badge key={b} label={t(`badges.${b}`)} tone={b === 'refund' ? 'positive' : b === 'pending_review' ? 'warning' : 'neutral'} />
            ),
          )}
        </View>
      ) : null}
    </View>
  );
};

const styles = StyleSheet.create({
  hero: { alignItems: 'center' },
  pill: { flexDirection: 'row', alignItems: 'center', paddingHorizontal: 12, paddingVertical: 4, borderWidth: 1 },
  badges: { flexDirection: 'row', flexWrap: 'wrap', justifyContent: 'center' },
});
