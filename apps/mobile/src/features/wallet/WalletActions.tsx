import { useT } from '@finly/i18n/react';
import { router, type Href } from 'expo-router';
import type { FC, ReactElement } from 'react';
import { Pressable, StyleSheet, View, type ViewStyle } from 'react-native';

import { newTransactionRoute, ROUTES, TRANSACTION_TYPE } from '@/features/shell/routes';
import { Icon, IconTile, isHovered, Text, useTheme, type ColorName, type IconName } from '@/ui';

type TAction = { key: string; title: string; hint: string; icon: IconName; tone: ColorName; soft: ColorName; href: Href };

export const WalletActions: FC = (): ReactElement => {
  const { t } = useT('wallet');
  const { colors, radius, spacing } = useTheme();
  const actions: readonly TAction[] = [
    { key: 'transfer', title: t('transfer'), hint: t('transferHint'), icon: 'swap-horizontal', tone: 'primary', soft: 'surfaceAlt', href: newTransactionRoute(TRANSACTION_TYPE.TRANSFER) },
    { key: 'add-account', title: t('addAccount'), hint: t('addAccountHint'), icon: 'add', tone: 'positive', soft: 'positiveSoft', href: ROUTES.NEW_ACCOUNT },
  ];
  return (
    <View style={[styles.row, { gap: spacing.md }]}>
      {actions.map(
        (a): ReactElement => (
          <Pressable
            key={a.key}
            accessibilityRole="button"
            accessibilityLabel={`${a.title}, ${a.hint}`}
            onPress={(): void => router.push(a.href)}
            testID={`dompet-${a.key}`}
            style={(state): ViewStyle => ({
              ...styles.action,
              gap: spacing.sm,
              paddingVertical: spacing.md,
              paddingHorizontal: spacing.sm + spacing.xxs,
              borderRadius: radius.lg + 4,
              borderColor: colors.border,
              backgroundColor: state.pressed || isHovered(state) ? colors.surfaceAlt : colors.surface,
            })}
          >
            <IconTile icon={a.icon} background={colors[a.soft]} color={colors[a.tone]} size={34} />
            <View style={styles.text}>
              <Text variant="label" weight="500" numberOfLines={1}>
                {a.title}
              </Text>
              <Text variant="small" color="textMuted" numberOfLines={1}>
                {a.hint}
              </Text>
            </View>
            <Icon name="chevron-forward" size={14} color="textSubtle" />
          </Pressable>
        ),
      )}
    </View>
  );
};

const styles = StyleSheet.create({
  row: { flexDirection: 'row' },
  action: { flex: 1, minWidth: 0, flexDirection: 'row', alignItems: 'center', borderWidth: StyleSheet.hairlineWidth },
  text: { flex: 1, minWidth: 0 },
});
