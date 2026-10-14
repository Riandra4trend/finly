import { useT } from '@finly/i18n/react';
import type { AccountView } from '@finly/validation';
import { router } from 'expo-router';
import type { FC, ReactElement } from 'react';
import { Pressable, ScrollView, StyleSheet, View } from 'react-native';

import { AccountBadge } from '@/features/money/components/AccountBadge';
import { accountRoute } from '@/features/shell/routes';
import { useUiStore } from '@/stores/ui';
import { Amount, GradientFill, IconButton, Text, useTheme } from '@/ui';

type TAccountCardsProps = { accounts: readonly AccountView[]; cardWidth: number; carousel: boolean; bleed: number };

const CARD_HEIGHT = 156;

const AccountCard: FC<{ account: AccountView; index: number; width: number }> = (props): ReactElement => {
  const { t } = useT('wallet');
  const { data, radius, spacing } = useTheme();
  const privacy = useUiStore((s): boolean => s.privacyMode);
  const toggle = useUiStore((s): (() => void) => s.togglePrivacyMode);
  const [from, to] = data.cards[props.index % data.cards.length] ?? [data.on.glass, data.on.glass];
  const a = props.account;
  const liability = a.type === 'liability';
  return (
    <View style={[styles.card, { width: props.width, borderRadius: radius.xl, borderColor: data.on.glass }]} testID={`dompet-card-${a.name}`}>
      <GradientFill id={`card-${a.id}`} from={from} to={to} direction="diagonal" />
      <Pressable accessibilityRole="link" accessibilityLabel={a.name} onPress={(): void => router.push(accountRoute(a.id))} style={[styles.fill, { padding: spacing.lg }]}>
        <View style={styles.top}>
          <Text variant="subheading" weight="500" numberOfLines={1} style={[styles.shrink, { color: data.on.strong }]}>
            {a.name}
          </Text>
          <AccountBadge name={a.registry?.shortName ?? a.name} subtype={a.subtype} size={36} />
        </View>
        <View style={{ gap: spacing.xxs }}>
          <Text variant="caption" numberOfLines={1} style={{ color: data.on.muted }}>
            {liability ? t('debt') : (a.purpose ?? '')}
          </Text>
          <Amount value={a.balanceMinor} variant="heading" weight="500" style={{ color: data.on.strong }} />
        </View>
      </Pressable>
      <View style={[styles.eye, { backgroundColor: data.on.glass, borderRadius: radius.pill }]}>
        <IconButton icon={privacy ? 'eye-off-outline' : 'eye-outline'} size={18} color="onTabActive" accessibilityLabel={privacy ? t('show') : t('hide')} onPress={toggle} testID={`dompet-card-eye-${a.name}`} />
      </View>
    </View>
  );
};

export const AccountCards: FC<TAccountCardsProps> = (props): ReactElement => {
  const { t } = useT('wallet');
  const { spacing } = useTheme();
  const cards = props.accounts.map((account, index): ReactElement => <AccountCard key={account.id} account={account} index={index} width={props.cardWidth} />);
  if (!props.carousel) {
    return (
      <View style={[styles.grid, { gap: spacing.md }]} accessibilityLabel={t('cards')}>
        {cards}
      </View>
    );
  }
  return (
    <ScrollView
      horizontal
      accessibilityLabel={t('cards')}
      showsHorizontalScrollIndicator={false}
      snapToInterval={props.cardWidth + spacing.md}
      decelerationRate="fast"
      style={{ marginHorizontal: -props.bleed }}
      contentContainerStyle={{ paddingHorizontal: props.bleed, gap: spacing.md }}
      testID="dompet-cards"
    >
      {cards}
    </ScrollView>
  );
};

const styles = StyleSheet.create({
  card: { height: CARD_HEIGHT, overflow: 'hidden', borderWidth: 1 },
  fill: { flex: 1, justifyContent: 'space-between' },
  top: { flexDirection: 'row', alignItems: 'flex-start', justifyContent: 'space-between', gap: 8 },
  shrink: { flexShrink: 1 },
  eye: { position: 'absolute', right: 14, bottom: 14 },
  grid: { flexDirection: 'row', flexWrap: 'wrap' },
});
