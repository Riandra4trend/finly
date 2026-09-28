// Account detail (F10): balance (or debt, limit and due day for cards),
// "Update saldo" (an adjustment, never a silent change), edit, archive, and
// the latest transactions of the account.
import { useT } from '@finly/i18n/react';
import type { AccountView } from '@finly/validation';
import { router, useLocalSearchParams } from 'expo-router';
import { useState } from 'react';
import { View } from 'react-native';

import { invalidateMoney, moneyApi, useAccount, useTransactions } from '@/features/money/api';
import { DayHeader, groupByDay } from '@/features/money/components/DayHeader';
import { TransactionRow } from '@/features/money/components/TransactionRow';
import { AccountIcon } from '@/features/money/components/Visuals';
import { moneyErrorMessage } from '@/features/money/errors';
import { formatMoney } from '@/lib/money';
import { Amount, AmountInput, Badge, Button, Card, confirm, EmptyState, QueryState, Screen, SectionHeader, Sheet, Text, toast, useTheme } from '@/ui';

export default function AccountDetailScreen() {
  const { id } = useLocalSearchParams<{ id: string }>();
  const { t } = useT('money');
  const query = useAccount(id);
  return (
    <Screen title={query.data?.name ?? t('accounts.title')} back="/accounts" testID="account-detail-screen" onRefresh={() => invalidateMoney()}>
      <QueryState query={query}>{(account) => <AccountDetail account={account} />}</QueryState>
    </Screen>
  );
}

function AccountDetail({ account }: { account: AccountView }) {
  const { t } = useT('money');
  const { spacing } = useTheme();
  const tx = useTransactions({ accountId: [account.id] }, 10);
  const [adjusting, setAdjusting] = useState(false);
  const [actual, setActual] = useState<number | null>(null);
  const [busy, setBusy] = useState(false);
  const liability = account.type === 'liability';
  const items = tx.data?.pages[0]?.items ?? [];
  const sections = groupByDay(items, tx.data?.pages[0]?.dayTotals ?? []);

  const adjust = async () => {
    if (actual === null) return;
    setBusy(true);
    try {
      const res = await moneyApi.adjustBalance(account.id, actual);
      await invalidateMoney();
      toast.success(res.entryId ? t('accounts.adjusted', { amount: formatMoney(liability ? -res.deltaMinor : res.deltaMinor, 'IDR', { sign: 'always' }) }) : t('accounts.noChange'));
      setAdjusting(false);
    } catch (error) {
      toast.error(moneyErrorMessage(error));
    } finally {
      setBusy(false);
    }
  };

  const archive = async () => {
    if (!account.isArchived) {
      const ok = await confirm({ title: t('accounts.archiveConfirmTitle'), body: t('accounts.archiveConfirmBody'), confirmLabel: t('accounts.archive'), destructive: true });
      if (!ok) return;
    }
    try {
      await moneyApi.archiveAccount(account.id, !account.isArchived);
      await invalidateMoney();
      toast.success(account.isArchived ? t('accounts.unarchived') : t('accounts.archived'));
    } catch (error) {
      toast.error(moneyErrorMessage(error));
    }
  };

  return (
    <View style={{ gap: spacing.lg }}>
      <Card>
        <View style={{ flexDirection: 'row', alignItems: 'center', gap: spacing.md }}>
          <AccountIcon subtype={account.subtype} providerName={account.registry?.shortName} size={48} />
          <View style={{ flex: 1 }}>
            <Text variant="caption" color="textMuted">
              {[t(`subtypes.${account.subtype}`), account.registry?.name, account.accountHint ? `•••• ${account.accountHint}` : null].filter(Boolean).join(' · ')}
            </Text>
            <Text variant="label" color="textMuted">
              {liability ? t('accounts.debt') : t('accounts.balance')}
            </Text>
            <Amount value={account.balanceMinor} variant="title" tone={liability && account.balanceMinor > 0 ? 'negative' : 'auto'} testID="account-balance" />
          </View>
        </View>
        {account.creditLimitMinor !== null ? (
          <Text variant="caption" color="textMuted">
            {t('accounts.limit', { amount: formatMoney(account.creditLimitMinor) })}
            {account.availableCreditMinor !== null ? ` · ${t('accounts.available', { amount: formatMoney(account.availableCreditMinor) })}` : ''}
          </Text>
        ) : null}
        {account.statementDay || account.dueDay ? (
          <Text variant="caption" color="textMuted">
            {[account.statementDay ? t('accounts.statement', { day: account.statementDay }) : null, account.dueDay ? t('accounts.due', { day: account.dueDay }) : null].filter(Boolean).join(' · ')}
          </Text>
        ) : null}
        {account.isArchived ? <Badge label={t('accounts.archivedBadge')} tone="warning" /> : null}
      </Card>

      <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: spacing.sm }}>
        {!account.isArchived ? (
          <>
            <Button label={t('accounts.record')} icon="add" onPress={() => router.push(`/transactions/new?accountId=${account.id}`)} testID="account-record" />
            <Button
              label={t('accounts.updateBalance')}
              icon="refresh-outline"
              variant="secondary"
              onPress={() => {
                setActual(account.balanceMinor);
                setAdjusting(true);
              }}
              testID="account-update-balance"
            />
          </>
        ) : null}
        <Button label={t('accounts.edit')} icon="create-outline" variant="secondary" onPress={() => router.push(`/accounts/${account.id}/edit`)} testID="account-edit" />
        <Button
          label={account.isArchived ? t('accounts.unarchive') : t('accounts.archive')}
          icon="archive-outline"
          variant="ghost"
          onPress={() => void archive()}
          testID="account-archive"
        />
      </View>

      <View style={{ gap: spacing.sm }}>
        <SectionHeader
          title={t('accounts.recent')}
          action={<Button label={t('accounts.seeAll')} size="sm" variant="ghost" onPress={() => router.push({ pathname: '/transaksi', params: { accountId: account.id } })} />}
        />
        <Card padded={false}>
          {items.length === 0 && !tx.isLoading ? <EmptyState icon="swap-vertical-outline" title={t('common:states.empty')} /> : null}
          {sections.map((s) => (
            <View key={s.day}>
              <DayHeader day={s.day} total={s.total} />
              {s.data.map((item) => (
                <TransactionRow key={item.id} tx={item} onPress={() => router.push(`/transactions/${item.id}`)} />
              ))}
            </View>
          ))}
        </Card>
      </View>

      <Sheet
        visible={adjusting}
        onClose={() => setAdjusting(false)}
        title={t('accounts.updateBalanceTitle')}
        testID="adjust-sheet"
        footer={<Button label={t('common:actions.save')} onPress={() => void adjust()} loading={busy} disabled={actual === null} fullWidth testID="adjust-save" />}
      >
        <Text variant="body" color="textMuted">
          {liability ? t('accounts.updateDebtBody') : t('accounts.updateBalanceBody')}
        </Text>
        <AmountInput value={actual} onChange={setActual} label={t('accounts.actualBalance')} keypad={false} testID="adjust-amount" />
      </Sheet>
    </View>
  );
}
