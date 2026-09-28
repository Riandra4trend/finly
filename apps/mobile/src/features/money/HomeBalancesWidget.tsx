// Beranda: balances by account type and net worth, with quick actions.
import { useT } from '@finly/i18n/react';
import type { AccountSubtype } from '@finly/validation';
import { router } from 'expo-router';
import { View } from 'react-native';

import { Amount, Button, Card, Divider, EmptyState, ErrorState, ListItem, LoadingState, Text, useTheme } from '@/ui';

import { useAccounts, useMoneySummary } from './api';
import { ACCOUNT_ICONS } from './format';
import { useOutboxSync } from './outbox';

export default function HomeBalancesWidget() {
  const { t } = useT('money');
  const { spacing } = useTheme();
  useOutboxSync();
  const summary = useMoneySummary();
  const accounts = useAccounts();

  if (summary.isLoading || accounts.isLoading) {
    return (
      <Card title={t('home.balances')}>
        <LoadingState />
      </Card>
    );
  }
  if (summary.isError || !summary.data) {
    return (
      <Card title={t('home.balances')}>
        <ErrorState error={summary.error} onRetry={() => void summary.refetch()} />
      </Card>
    );
  }
  const s = summary.data;
  if ((accounts.data ?? []).length === 0) {
    return (
      <Card title={t('home.balances')} testID="home-balances">
        <EmptyState
          icon="wallet-outline"
          title={t('home.addAccount')}
          body={t('home.noAccounts')}
          action={{ label: t('home.addAccount'), onPress: () => router.push('/accounts/new'), testID: 'home-add-account' }}
        />
      </Card>
    );
  }

  return (
    <Card
      title={t('home.balances')}
      action={<Button label={t('home.seeAccounts')} size="sm" variant="ghost" onPress={() => router.push('/accounts')} testID="home-see-accounts" />}
      testID="home-balances"
    >
      <View style={{ gap: spacing.xxs }}>
        <Text variant="label" color="textMuted">
          {t('home.netWorth')}
        </Text>
        <Amount value={s.netWorthMinor} variant="title" testID="home-net-worth" />
        <View style={{ flexDirection: 'row', gap: spacing.xl }}>
          <View>
            <Text variant="small" color="textMuted">
              {t('home.assets')}
            </Text>
            <Amount value={s.assetsMinor} variant="label" />
          </View>
          {s.liabilitiesMinor !== 0 ? (
            <View>
              <Text variant="small" color="textMuted">
                {t('home.liabilities')}
              </Text>
              <Amount value={s.liabilitiesMinor} variant="label" tone="negative" />
            </View>
          ) : null}
        </View>
      </View>
      <View>
        {s.byType.map((row, i) => (
          <View key={row.subtype}>
            {i > 0 ? <Divider /> : null}
            <ListItem
              left={ACCOUNT_ICONS[row.subtype as AccountSubtype]}
              title={t(`subtypes.${row.subtype}`)}
              subtitle={row.type === 'liability' ? t('home.liabilities') : undefined}
              right={<Amount value={row.totalMinor} tone={row.type === 'liability' && row.totalMinor > 0 ? 'negative' : 'default'} />}
              testID={`home-balance-${row.subtype}`}
            />
          </View>
        ))}
      </View>
      <View style={{ flexDirection: 'row', gap: spacing.sm }}>
        <Button label={t('home.record')} icon="add" onPress={() => router.push('/transactions/new')} style={{ flex: 1 }} testID="home-record" />
        <Button label={t('home.transfer')} icon="swap-horizontal-outline" variant="secondary" onPress={() => router.push('/transactions/new?type=transfer')} style={{ flex: 1 }} testID="home-transfer" />
      </View>
    </Card>
  );
}
