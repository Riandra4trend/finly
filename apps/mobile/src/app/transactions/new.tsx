// Manual entry (F10). Params: ?type=expense|income|transfer&accountId=<id>.
// Saves online with an Idempotency-Key and a client id; when offline the
// transaction goes to the outbox and is sent later without duplicates.
import { useT } from '@finly/i18n/react';
import type { ManualTransactionType, TransactionCreateInput, TransactionDetail } from '@finly/validation';
import { router, useLocalSearchParams } from 'expo-router';
import { useState } from 'react';

import { invalidateMoney, useAccounts, useTransactionMeta } from '@/features/money/api';
import { emptyFormValues, TransactionForm, type TransactionFormValues } from '@/features/money/components/TransactionForm';
import { moneyErrorMessage } from '@/features/money/errors';
import { locationInputOf } from '@/features/money/location/formLocation';
import { enqueueTransaction } from '@/features/money/outbox';
import { api, NetworkError, newIdempotencyKey } from '@/lib/api';
import { EmptyState, LoadingState, Screen, toast } from '@/ui';

function isManualType(v: unknown): v is ManualTransactionType {
  return v === 'expense' || v === 'income' || v === 'transfer';
}

export default function NewTransactionScreen() {
  const { t } = useT('money');
  const params = useLocalSearchParams<{ type?: string; accountId?: string }>();
  const type = isManualType(params.type) ? params.type : 'expense';
  const accounts = useAccounts();
  const meta = useTransactionMeta();
  const [submitting, setSubmitting] = useState(false);
  const [initial] = useState<TransactionFormValues>(() => ({ ...emptyFormValues(type), accountId: params.accountId ?? null }));

  const defaultAccountId = params.accountId ?? meta.data?.lastAccountByType[type] ?? meta.data?.lastAccountId ?? null;

  const submit = async (values: TransactionFormValues, { split }: { split: boolean }) => {
    if (!values.amountMinor || !values.accountId) return;
    const body: TransactionCreateInput = {
      id: newIdempotencyKey(),
      type: values.type,
      amountMinor: values.amountMinor,
      currency: 'IDR',
      accountId: values.accountId,
      toAccountId: values.type === 'transfer' ? values.toAccountId : null,
      feeMinor: values.type === 'transfer' ? (values.feeMinor ?? 0) : null,
      categoryId: values.type === 'transfer' ? null : values.categoryId,
      occurredAt: values.occurredAt,
      merchant: values.merchant.trim() || null,
      note: values.note.trim() || null,
      tags: values.tags,
      attachmentFileId: values.attachment?.id ?? null,
      location: locationInputOf(values.location),
    };
    const key = newIdempotencyKey();
    setSubmitting(true);
    try {
      const created = await api.post<TransactionDetail>('/v1/transactions', body, { idempotencyKey: key });
      toast.success(t('form.saved'));
      void invalidateMoney();
      if (split) router.replace(`/bills/new?fromTransaction=${created.id}`);
      else if (router.canGoBack()) router.back();
      else router.replace('/transaksi');
    } catch (error) {
      if (error instanceof NetworkError) {
        await enqueueTransaction(body, key);
        toast.show(t('form.savedOffline'));
        if (router.canGoBack()) router.back();
        else router.replace('/transaksi');
      } else {
        toast.error(moneyErrorMessage(error));
      }
    } finally {
      setSubmitting(false);
    }
  };

  let content;
  if (accounts.isLoading || meta.isLoading) content = <LoadingState />;
  else if (accounts.data && accounts.data.length === 0)
    content = (
      <EmptyState
        icon="wallet-outline"
        title={t('form.noAccounts')}
        action={{ label: t('form.addAccount'), onPress: () => router.replace('/accounts/new'), testID: 'tx-no-accounts-add' }}
      />
    );
  else content = <TransactionForm mode="create" initial={initial} defaultAccountId={defaultAccountId} submitting={submitting} onSubmit={(v, o) => void submit(v, o)} />;

  return (
    <Screen title={t('form.newTitle')} back="/transaksi" testID="tx-new-screen">
      {content}
    </Screen>
  );
}
