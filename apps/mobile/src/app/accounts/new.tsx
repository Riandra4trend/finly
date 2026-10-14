// Add an account (F10): choose the type, then the form. The opening balance
// posts against the opening-balance account (never income).
import { useT } from '@finly/i18n/react';
import type { AccountSubtype } from '@finly/validation';
import { router } from 'expo-router';
import { useState } from 'react';

import { invalidateMoney, moneyApi } from '@/features/money/api';
import { AccountForm, AccountTypeGrid, emptyAccountValues, type AccountFormValues } from '@/features/money/components/AccountForm';
import { moneyErrorMessage } from '@/features/money/errors';
import { newIdempotencyKey } from '@/lib/api';
import { Screen, Text, toast } from '@/ui';

export default function NewAccountScreen() {
  const { t } = useT('money');
  const [subtype, setSubtype] = useState<AccountSubtype | null>(null);
  const [submitting, setSubmitting] = useState(false);
  const [ids] = useState(() => ({ id: newIdempotencyKey(), key: newIdempotencyKey() }));

  const submit = async (values: AccountFormValues) => {
    setSubmitting(true);
    try {
      const account = await moneyApi.createAccount(
        {
          id: ids.id,
          subtype: values.subtype,
          name: values.name,
          registryEntryId: values.registryEntryId,
          accountHint: values.accountHint || null,
          openingBalanceMinor: values.openingBalanceMinor ?? 0,
          creditLimitMinor: values.creditLimitMinor,
          statementDay: values.statementDay ? Number(values.statementDay) : null,
          dueDay: values.dueDay ? Number(values.dueDay) : null,
          purpose: values.purpose || null,
        },
        ids.key,
      );
      await invalidateMoney();
      toast.success(t('accounts.created'));
      router.replace(`/accounts/${account.id}`);
    } catch (error) {
      toast.error(moneyErrorMessage(error));
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <Screen title={subtype ? t(`subtypes.${subtype}`) : t('accounts.add')} back="/accounts" testID="account-new-screen">
      {subtype ? (
        <AccountForm key={subtype} mode="create" initial={emptyAccountValues(subtype)} submitting={submitting} onSubmit={(v) => void submit(v)} />
      ) : (
        <>
          <Text variant="label" color="textMuted">
            {t('accounts.chooseType')}
          </Text>
          <AccountTypeGrid onPick={setSubtype} />
        </>
      )}
    </Screen>
  );
}
