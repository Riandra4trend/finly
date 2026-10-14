// Edit an account (F10): name, provider, last-4 hint, credit limit, statement and due days.
import { useT } from '@finly/i18n/react';
import type { AccountView } from '@finly/validation';
import { router, useLocalSearchParams } from 'expo-router';
import { useState } from 'react';

import { invalidateMoney, moneyApi, useAccount } from '@/features/money/api';
import { AccountForm, type AccountFormValues } from '@/features/money/components/AccountForm';
import { moneyErrorMessage } from '@/features/money/errors';
import { QueryState, Screen, toast } from '@/ui';

function toValues(a: AccountView): AccountFormValues {
  return {
    subtype: a.subtype,
    registryEntryId: a.registry?.id ?? null,
    name: a.name,
    accountHint: a.accountHint ?? '',
    openingBalanceMinor: null,
    creditLimitMinor: a.creditLimitMinor,
    statementDay: a.statementDay ? String(a.statementDay) : '',
    dueDay: a.dueDay ? String(a.dueDay) : '',
    purpose: a.purpose ?? '',
  };
}

export default function EditAccountScreen() {
  const { id } = useLocalSearchParams<{ id: string }>();
  const { t } = useT('money');
  const query = useAccount(id);
  const [submitting, setSubmitting] = useState(false);

  const submit = async (account: AccountView, values: AccountFormValues) => {
    setSubmitting(true);
    try {
      await moneyApi.updateAccount(account.id, {
        name: values.name,
        registryEntryId: values.registryEntryId,
        accountHint: values.accountHint || null,
        creditLimitMinor: values.creditLimitMinor,
        statementDay: values.statementDay ? Number(values.statementDay) : null,
        dueDay: values.dueDay ? Number(values.dueDay) : null,
        purpose: values.purpose || null,
        expectedVersion: account.version,
      });
      await invalidateMoney();
      toast.success(t('accounts.updated'));
      if (router.canGoBack()) router.back();
      else router.replace(`/accounts/${account.id}`);
    } catch (error) {
      toast.error(moneyErrorMessage(error));
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <Screen title={t('accounts.edit')} back={id ? `/accounts/${id}` : '/accounts'} testID="account-edit-screen">
      <QueryState query={query}>{(account) => <AccountForm mode="edit" initial={toValues(account)} submitting={submitting} onSubmit={(v) => void submit(account, v)} />}</QueryState>
    </Screen>
  );
}
