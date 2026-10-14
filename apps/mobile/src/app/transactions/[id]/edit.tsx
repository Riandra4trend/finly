// Edit a transaction (F10). Only changed fields are sent; the server reverses
// and re-posts for money changes, reclassifies for a category change and
// edits notes and tags in place.
import { useT } from '@finly/i18n/react';
import type { ManualTransactionType, TransactionDetail, TransactionEditInput } from '@finly/validation';
import { router, useLocalSearchParams } from 'expo-router';
import { useState } from 'react';

import { invalidateMoney, moneyApi, moneyKeys, useTransaction } from '@/features/money/api';
import { useRuleOffer } from '@/features/money/components/RuleOfferSheet';
import { TransactionForm, type TransactionFormValues } from '@/features/money/components/TransactionForm';
import { moneyErrorMessage } from '@/features/money/errors';
import { formLocationOf, locationInputOf, sameLocation } from '@/features/money/location/formLocation';
import { queryClient } from '@/lib/queryClient';
import { ErrorState, LoadingState, Screen, toast } from '@/ui';

function toValues(tx: TransactionDetail): TransactionFormValues {
  return {
    type: tx.type as ManualTransactionType,
    amountMinor: tx.amountMinor,
    accountId: tx.account?.id ?? null,
    toAccountId: tx.toAccount?.id ?? null,
    feeMinor: tx.feeMinor || null,
    categoryId: tx.category?.id ?? null,
    occurredAt: tx.occurredAt,
    merchant: tx.merchant ?? '',
    note: tx.note ?? '',
    tags: tx.tags,
    attachment: tx.attachmentFileId && tx.attachmentUrl ? { id: tx.attachmentFileId, uri: tx.attachmentUrl } : null,
    location: formLocationOf(tx.location),
  };
}

function diff(before: TransactionFormValues, after: TransactionFormValues): TransactionEditInput {
  const out: TransactionEditInput = {};
  if (after.type !== before.type) out.type = after.type;
  if (after.amountMinor !== before.amountMinor && after.amountMinor) out.amountMinor = after.amountMinor;
  if (after.accountId !== before.accountId && after.accountId) out.accountId = after.accountId;
  if (after.type === 'transfer' && after.toAccountId !== before.toAccountId) out.toAccountId = after.toAccountId;
  if (after.type === 'transfer' && (after.feeMinor ?? 0) !== (before.feeMinor ?? 0)) out.feeMinor = after.feeMinor ?? 0;
  if (after.type !== 'transfer' && after.categoryId && after.categoryId !== before.categoryId) out.categoryId = after.categoryId;
  if (new Date(after.occurredAt).getTime() !== new Date(before.occurredAt).getTime()) out.occurredAt = after.occurredAt;
  if (after.merchant.trim() !== before.merchant) out.merchant = after.merchant.trim() || null;
  if (after.note.trim() !== before.note) out.note = after.note.trim() || null;
  if (after.tags.join(',') !== before.tags.join(',')) out.tags = after.tags;
  if ((after.attachment?.id ?? null) !== (before.attachment?.id ?? null)) out.attachmentFileId = after.attachment?.id ?? null;
  if (!sameLocation(before.location, after.location)) out.location = locationInputOf(after.location);
  return out;
}

export default function EditTransactionScreen() {
  const { id } = useLocalSearchParams<{ id: string }>();
  const { t } = useT('money');
  const query = useTransaction(id);
  const [submitting, setSubmitting] = useState(false);

  const submit = async (tx: TransactionDetail, values: TransactionFormValues) => {
    const before = toValues(tx);
    const changes = diff(before, values);
    if (Object.keys(changes).length === 0) {
      router.back();
      return;
    }
    setSubmitting(true);
    try {
      const updated = await moneyApi.editTransaction(tx.id, changes);
      // Seed the new version so the detail it redirects to renders at once.
      queryClient.setQueryData(moneyKeys.transaction(updated.id), updated);
      await invalidateMoney();
      const merchant = values.merchant.trim();
      if (changes.categoryId && merchant) useRuleOffer.setState({ offer: { entryId: updated.id, merchant, categoryId: changes.categoryId } });
      toast.success(t('form.updated'));
      // The detail underneath refetches; once focused again, a superseded version redirects to the new id.
      if (router.canGoBack()) router.back();
      else router.replace(`/transactions/${updated.id}`);
    } catch (error) {
      toast.error(moneyErrorMessage(error));
    } finally {
      setSubmitting(false);
    }
  };

  const tx = query.data;
  return (
    <Screen title={t('form.editTitle')} back={id ? `/transactions/${id}` : true} testID="tx-edit-screen">
      {query.isLoading ? (
        <LoadingState />
      ) : !tx ? (
        <ErrorState error={query.error} onRetry={() => void query.refetch()} />
      ) : (
        <TransactionForm mode="edit" initial={toValues(tx)} submitting={submitting} allowTypeChange={tx.editable} onSubmit={(values) => void submit(tx, values)} />
      )}
    </Screen>
  );
}
