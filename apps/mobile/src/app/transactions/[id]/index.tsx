// Transaction detail (F10): amount, category (tap to change, then the rule
// offer), accounts, time, provenance ("Dari notifikasi BCA, 28 Sep 19:42"),
// note, tags, photo, links to bill or settlement, refunds, edit history, and
// actions: Ubah, Split, Refund, Hapus (5-second undo).
import { useT } from '@finly/i18n/react';
import type { CategoryView, TransactionDetail } from '@finly/validation';
import { Image } from 'expo-image';
import { router, useIsFocused, useLocalSearchParams } from 'expo-router';
import { useEffect, useState } from 'react';
import { View } from 'react-native';

import { invalidateMoney, moneyApi, useAccounts, useTransaction } from '@/features/money/api';
import { CategoryPicker } from '@/features/money/components/Pickers';
import { RuleOfferSheet, useRuleOffer } from '@/features/money/components/RuleOfferSheet';
import { AccountIcon, CategoryIcon, Chip } from '@/features/money/components/Visuals';
import { deleteWithUndo } from '@/features/money/deletion';
import { moneyErrorMessage } from '@/features/money/errors';
import { categoryName, formatDateTime } from '@/features/money/format';
import { formatMoney } from '@/lib/money';
import { newIdempotencyKey } from '@/lib/api';
import { useAuthStore } from '@/stores/auth';
import { Amount, AmountInput, Badge, Button, Card, Divider, ErrorState, ListItem, LoadingState, Screen, SectionHeader, Sheet, Text, toast, useTheme } from '@/ui';

export default function TransactionDetailScreen() {
  const { id } = useLocalSearchParams<{ id: string }>();
  const { t } = useT('money');
  const query = useTransaction(id);
  const successor = query.data?.status === 'void' ? query.data.supersededById : null;
  const focused = useIsFocused();

  // A superseded version redirects to its successor, but only while this screen
  // is focused: router.replace acts on the focused route, so redirecting from
  // underneath the edit screen would replace the edit screen instead and the
  // edit screen's back() would then pop to this stale version.
  useEffect(() => {
    if (successor && focused) router.replace(`/transactions/${successor}`);
  }, [successor, focused]);

  return (
    <Screen title={t('detail.title')} back="/transaksi" testID="tx-detail-screen" onRefresh={() => query.refetch()}>
      {query.isLoading || successor ? <LoadingState /> : query.isError || !query.data ? <ErrorState error={query.error} onRetry={() => void query.refetch()} /> : <Detail tx={query.data} />}
    </Screen>
  );
}

function Detail({ tx }: { tx: TransactionDetail }) {
  const { t, locale } = useT('money');
  const { spacing } = useTheme();
  const tz = useAuthStore((s) => s.user?.timezone);
  const accounts = useAccounts();
  const [picking, setPicking] = useState(false);
  const [refunding, setRefunding] = useState(false);
  const [refundAmount, setRefundAmount] = useState<number | null>(null);
  const [refundAccountId, setRefundAccountId] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);

  const isTransfer = tx.type === 'transfer';
  const signed = tx.direction === 'out' ? -tx.amountMinor : tx.amountMinor;
  const kind: 'expense' | 'income' | null = tx.type === 'expense' ? 'expense' : tx.type === 'income' ? 'income' : null;
  const provenanceKey = tx.provenance.channel in PROVENANCE ? tx.provenance.channel : 'other';
  const provenance = t(`detail.provenance.${provenanceKey}`, {
    source: tx.provenance.sourceName ?? '',
    at: formatDateTime(tx.provenance.at, tz, locale),
  });

  const changeCategory = async (category: CategoryView) => {
    if (category.id === tx.category?.id) return;
    setBusy(true);
    try {
      const updated = await moneyApi.editTransaction(tx.id, { categoryId: category.id });
      await invalidateMoney();
      if (tx.merchant) useRuleOffer.setState({ offer: { entryId: updated.id, merchant: tx.merchant, categoryId: category.id } });
      toast.success(t('form.updated'));
    } catch (error) {
      toast.error(moneyErrorMessage(error));
    } finally {
      setBusy(false);
    }
  };

  const saveRefund = async () => {
    if (!refundAmount) return;
    setBusy(true);
    try {
      await moneyApi.refund(tx.id, { id: newIdempotencyKey(), amountMinor: refundAmount, ...(refundAccountId ? { accountId: refundAccountId } : {}) });
      await invalidateMoney();
      toast.success(t('detail.refundSaved'));
      setRefunding(false);
      setRefundAmount(null);
    } catch (error) {
      toast.error(moneyErrorMessage(error));
    } finally {
      setBusy(false);
    }
  };

  const remove = () => {
    deleteWithUndo(tx.id);
    if (router.canGoBack()) router.back();
    else router.replace('/transaksi');
  };

  return (
    <View style={{ gap: spacing.lg }}>
      <Card>
        <View style={{ alignItems: 'center', gap: spacing.sm }}>
          {isTransfer ? null : <CategoryIcon icon={tx.category?.icon} color={tx.category?.color} size={52} />}
          <Text variant="subheading" align="center" testID="tx-detail-title">
            {tx.merchant || tx.description}
          </Text>
          <Amount value={isTransfer ? tx.amountMinor : signed} sign={isTransfer ? 'never' : 'always'} tone={isTransfer ? 'default' : 'auto'} variant="title" testID="tx-detail-amount" />
          <View style={{ flexDirection: 'row', gap: spacing.xs, flexWrap: 'wrap', justifyContent: 'center' }}>
            <Badge label={t(`types.${tx.type}`)} tone="primary" />
            {tx.badges.map((b) => (
              <Badge key={b} label={t(`badges.${b}`)} tone={b === 'refund' ? 'positive' : 'neutral'} />
            ))}
          </View>
          <Text variant="caption" color="textMuted" align="center" testID="tx-detail-provenance">
            {provenance}
          </Text>
        </View>
      </Card>

      {tx.status === 'void' ? (
        <Card>
          <Text variant="body" color="textMuted">
            {t('detail.void')}
          </Text>
        </Card>
      ) : null}

      <Card padded={false}>
        {kind ? (
          <ListItem
            left={<CategoryIcon icon={tx.category?.icon} color={tx.category?.color} size={32} />}
            title={categoryName(tx.category, locale) || t('types.other')}
            subtitle={tx.editable ? t('detail.changeCategory') : t('detail.category')}
            onPress={tx.editable ? () => setPicking(true) : undefined}
            chevron={tx.editable}
            testID="tx-detail-category"
          />
        ) : null}
        {tx.account ? (
          <ListItem
            left={<AccountIcon subtype={tx.account.subtype} providerName={accounts.data?.find((a) => a.id === tx.account?.id)?.registry?.shortName} size={32} />}
            title={isTransfer && tx.toAccount ? t('detail.fromTo', { from: tx.account.name, to: tx.toAccount.name }) : tx.account.name}
            subtitle={t('detail.account')}
            href={`/accounts/${tx.account.id}`}
          />
        ) : null}
        <ListItem left="calendar-outline" title={formatDateTime(tx.occurredAt, tz, locale)} subtitle={t('detail.date')} />
        {tx.feeMinor > 0 ? <ListItem left="cash-outline" title={formatMoney(tx.feeMinor)} subtitle={t('detail.fee')} /> : null}
        {tx.note ? <ListItem left="document-text-outline" title={tx.note} subtitle={t('detail.note')} /> : null}
        {tx.tags.length > 0 ? (
          <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: spacing.sm, padding: spacing.lg }}>
            {tx.tags.map((tag) => (
              <Badge key={tag} label={`#${tag}`} tone="info" />
            ))}
          </View>
        ) : null}
        {tx.links.billId ? <ListItem left="receipt-outline" title={t('detail.openBill')} href={`/bills/${tx.links.billId}`} /> : null}
        {tx.links.obligationId && tx.type === 'settlement' ? <ListItem left="checkmark-circle" title={t('detail.openSettlement')} href={`/settle/${tx.links.obligationId}`} /> : null}
        {tx.links.refundOfEntryId ? <ListItem left="arrow-undo-outline" title={t('detail.refundOf')} href={`/transactions/${tx.links.refundOfEntryId}`} /> : null}
      </Card>

      {tx.attachmentUrl ? (
        <Card title={t('detail.attachment')}>
          <Image source={{ uri: tx.attachmentUrl }} style={{ width: '100%', height: 240, borderRadius: 10 }} contentFit="contain" accessibilityLabel={t('detail.attachment')} />
        </Card>
      ) : null}

      {!tx.editable && (tx.type === 'bill' || tx.type === 'settlement') ? (
        <Text variant="caption" color="textMuted">
          {t('detail.managed')}
        </Text>
      ) : null}

      {tx.status !== 'void' ? (
        <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: spacing.sm }}>
          {tx.editable ? <Button label={t('detail.edit')} icon="create-outline" variant="secondary" onPress={() => router.push(`/transactions/${tx.id}/edit`)} testID="tx-detail-edit" /> : null}
          {tx.type === 'expense' ? (
            <Button label={t('detail.split')} icon="people-outline" variant="secondary" onPress={() => router.push(`/bills/new?fromTransaction=${tx.id}`)} testID="tx-detail-split" />
          ) : null}
          {tx.refundableMinor > 0 ? <Button label={t('detail.refund')} icon="arrow-undo-outline" variant="secondary" onPress={() => setRefunding(true)} testID="tx-detail-refund" /> : null}
          {tx.deletable ? <Button label={t('detail.delete')} icon="trash-outline" variant="danger" onPress={remove} testID="tx-detail-delete" /> : null}
        </View>
      ) : null}

      {tx.refunds.length > 0 ? (
        <View style={{ gap: spacing.sm }}>
          <SectionHeader title={t('detail.refunds')} />
          <Card padded={false}>
            {tx.refunds.map((r) => (
              <ListItem key={r.id} left="arrow-undo-outline" title={formatDateTime(r.occurredAt, tz, locale)} right={<Amount value={r.amountMinor} sign="always" tone="positive" />} href={`/transactions/${r.id}`} />
            ))}
          </Card>
        </View>
      ) : null}

      <View style={{ gap: spacing.sm }}>
        <SectionHeader title={t('detail.history')} />
        <Card padded={false} testID="tx-detail-history">
          {tx.history.map((h, i) => (
            <View key={h.entryId}>
              {i > 0 ? <Divider inset={spacing.lg} /> : null}
              <ListItem title={t(`detail.historyActions.${h.action}`)} subtitle={formatDateTime(h.createdAt, tz, locale)} />
            </View>
          ))}
        </Card>
      </View>

      {kind ? <CategoryPicker visible={picking} onClose={() => setPicking(false)} kind={kind} selectedId={tx.category?.id} onSelect={(c) => void changeCategory(c)} /> : null}
      <RuleOfferSheet entryId={tx.id} />
      <Sheet
        visible={refunding}
        onClose={() => setRefunding(false)}
        title={t('detail.refundTitle')}
        testID="refund-sheet"
        footer={<Button label={t('detail.refundSave')} onPress={() => void saveRefund()} loading={busy} disabled={!refundAmount || refundAmount > tx.refundableMinor} fullWidth testID="refund-save" />}
      >
        <AmountInput value={refundAmount} onChange={setRefundAmount} label={t('detail.refundAmount')} keypad={false} testID="refund-amount" />
        <Text variant="caption" color="textMuted">
          {t('detail.refundMax', { amount: formatMoney(tx.refundableMinor) })}
        </Text>
        <Text variant="label" color="textMuted">
          {t('detail.refundAccount')}
        </Text>
        <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: spacing.sm }}>
          {(accounts.data ?? []).map((a) => (
            <Chip key={a.id} label={a.name} selected={(refundAccountId ?? tx.account?.id) === a.id} onPress={() => setRefundAccountId(a.id)} />
          ))}
        </View>
      </Sheet>
    </View>
  );
}

const PROVENANCE: Record<string, true> = {
  manual: true,
  android_notification: true,
  email: true,
  ios_share: true,
  android_share: true,
  web_upload: true,
  import: true,
  receipt: true,
  split_bill: true,
  settlement: true,
  system: true,
};
