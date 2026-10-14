import { useT } from '@finly/i18n/react';
import type { AccountView } from '@finly/validation';
import { router } from 'expo-router';
import type { FC, ReactElement } from 'react';
import { Pressable, StyleSheet, View, type ViewStyle } from 'react-native';

import { AccountBadge } from '@/features/money/components/AccountBadge';
import { accountRoute, ROUTES } from '@/features/shell/routes';
import { Amount, Button, isHovered, Text, useTheme } from '@/ui';

type TAccountListProps = { accounts: readonly AccountView[] };

const AccountRow: FC<{ account: AccountView }> = (props): ReactElement => {
  const { t } = useT('wallet');
  const { t: tm } = useT('money');
  const { colors, radius, spacing } = useTheme();
  const a = props.account;
  const liability = a.type === 'liability';
  const label = liability ? t('debt') : (a.purpose ?? tm(`subtypes.${a.subtype}`));
  return (
    <Pressable
      accessibilityRole="link"
      accessibilityLabel={`${a.name}, ${label}`}
      onPress={(): void => router.push(accountRoute(a.id))}
      testID={`dompet-account-${a.name}`}
      style={(state): ViewStyle => ({
        ...styles.row,
        gap: spacing.md,
        padding: spacing.md + spacing.xxs,
        borderRadius: radius.lg + 4,
        borderColor: colors.border,
        backgroundColor: state.pressed || isHovered(state) ? colors.surfaceAlt : colors.surface,
      })}
    >
      <AccountBadge name={a.registry?.shortName ?? a.name} subtype={a.subtype} size={42} />
      <Text variant="body" weight="500" numberOfLines={1} style={styles.name}>
        {a.name}
      </Text>
      <View style={styles.end}>
        <Amount value={a.balanceMinor} variant="body" weight="500" tone={liability && a.balanceMinor > 0 ? 'negative' : 'default'} />
        <Text variant="small" color="textMuted" numberOfLines={1}>
          {label}
        </Text>
      </View>
    </Pressable>
  );
};

export const AccountList: FC<TAccountListProps> = (props): ReactElement => {
  const { t } = useT('wallet');
  const { spacing } = useTheme();
  return (
    <View style={{ gap: spacing.sm }} testID="dompet-accounts">
      <View style={styles.header}>
        <Text variant="subheading" weight="500" accessibilityRole="header">
          {t('list')}
        </Text>
        <Text variant="caption" color="textMuted">
          {t('count', { count: props.accounts.length })}
        </Text>
      </View>
      {props.accounts.map(
        (account): ReactElement => (
          <AccountRow key={account.id} account={account} />
        ),
      )}
      <Button label={t('manage')} variant="ghost" icon="settings-outline" onPress={(): void => router.push(ROUTES.ACCOUNTS)} testID="dompet-manage" />
    </View>
  );
};

const styles = StyleSheet.create({
  header: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between' },
  row: { flexDirection: 'row', alignItems: 'center', borderWidth: StyleSheet.hairlineWidth },
  name: { flex: 1, minWidth: 0 },
  end: { alignItems: 'flex-end', gap: 2 },
});
