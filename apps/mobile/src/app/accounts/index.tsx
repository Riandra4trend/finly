// Accounts list (F10): assets and debts with balances (sums of posted lines).
import { useT } from '@finly/i18n/react';
import type { AccountView } from '@finly/validation';
import { router } from 'expo-router';
import { useState } from 'react';
import { View } from 'react-native';

import { useAccounts } from '@/features/money/api';
import { AccountIcon } from '@/features/money/components/Visuals';
import { Amount, Badge, Button, Card, Divider, EmptyState, ListItem, QueryState, Screen, SectionHeader, SwitchRow, Text, useTheme } from '@/ui';

function Group({ title, accounts, total, testID }: { title: string; accounts: AccountView[]; total: number; testID: string }) {
  const { t } = useT('money');
  const { spacing } = useTheme();
  if (accounts.length === 0) return null;
  return (
    <View style={{ gap: spacing.sm }} testID={testID}>
      <SectionHeader title={title} action={<Amount value={total} variant="label" />} />
      <Card padded={false}>
        {accounts.map((a, i) => (
          <View key={a.id}>
            {i > 0 ? <Divider inset={spacing.lg} /> : null}
            <ListItem
              left={<AccountIcon subtype={a.subtype} providerName={a.registry?.shortName} />}
              title={a.name}
              subtitle={[t(`subtypes.${a.subtype}`), a.accountHint ? `•••• ${a.accountHint}` : null].filter(Boolean).join(' · ')}
              right={
                <View style={{ alignItems: 'flex-end', gap: 2 }}>
                  <Amount value={a.balanceMinor} tone={a.type === 'liability' && a.balanceMinor > 0 ? 'negative' : 'auto'} />
                  {a.isArchived ? <Badge label={t('accounts.archivedBadge')} /> : null}
                </View>
              }
              href={`/accounts/${a.id}`}
              testID={`account-row-${a.name}`}
            />
          </View>
        ))}
      </Card>
    </View>
  );
}

export default function AccountsScreen() {
  const { t } = useT('money');
  const { spacing } = useTheme();
  const [showArchived, setShowArchived] = useState(false);
  const query = useAccounts(showArchived);
  return (
    <Screen
      title={t('accounts.title')}
      back="/akun"
      testID="accounts-screen"
      onRefresh={() => query.refetch()}
      footer={<Button label={t('accounts.add')} icon="add" onPress={() => router.push('/accounts/new')} fullWidth testID="accounts-add" />}
    >
      <QueryState query={query}>
        {(accounts) => {
          if (accounts.length === 0) return <EmptyState icon="wallet-outline" title={t('common:states.empty')} body={t('accounts.empty')} />;
          const assets = accounts.filter((a) => a.type === 'asset');
          const debts = accounts.filter((a) => a.type === 'liability');
          const assetTotal = assets.filter((a) => !a.isArchived).reduce((s, a) => s + a.balanceMinor, 0);
          const debtTotal = debts.filter((a) => !a.isArchived).reduce((s, a) => s + a.balanceMinor, 0);
          return (
            <View style={{ gap: spacing.lg }}>
              <Card>
                <Text variant="label" color="textMuted">
                  {t('accounts.netWorth')}
                </Text>
                <Amount value={assetTotal - debtTotal} variant="title" testID="accounts-net-worth" />
              </Card>
              <Group title={t('accounts.assets')} accounts={assets} total={assetTotal} testID="accounts-assets" />
              <Group title={t('accounts.liabilities')} accounts={debts} total={debtTotal} testID="accounts-liabilities" />
            </View>
          );
        }}
      </QueryState>
      <Card padded={false}>
        <SwitchRow label={t('accounts.showArchived')} value={showArchived} onValueChange={setShowArchived} icon="archive-outline" />
      </Card>
    </Screen>
  );
}
