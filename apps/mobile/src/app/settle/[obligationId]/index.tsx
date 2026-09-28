// /settle/<obligationId> (F4, F5 other methods): the pay sheet for the
// participant ("Kamu perlu bayar") or the payer's actions for one person
// ("Kamu yang bayar"). Header, primary action and role label differ by role.
import { useT } from '@finly/i18n/react';
import { useLocalSearchParams } from 'expo-router';

import { useSettlementRealtime } from '@/features/payment-methods/api';
import { useObligation } from '@/features/settlement/api';
import { CreditorView } from '@/features/settlement/CreditorView';
import { DebtorView } from '@/features/settlement/DebtorView';
import { SettleHeader } from '@/features/settlement/parts';
import { isApiError } from '@/lib/api';
import { useRoom } from '@/lib/socket';
import { EmptyState, ErrorState, LoadingState, Screen } from '@/ui';
import { errorMessage } from '@/lib/errors';

export default function SettleScreen() {
  const { t } = useT('settlement');
  const { obligationId } = useLocalSearchParams<{ obligationId: string }>();
  const ob = useObligation(obligationId);
  useSettlementRealtime();
  useRoom('bill', ob.data?.bill?.id ?? null);

  const title = ob.data ? (ob.data.role === 'debtor' ? t('settle.payTitle') : t('settle.collectTitle')) : t('settle.title');
  return (
    <Screen back={ob.data?.bill ? `/bills/${ob.data.bill.id}` : '/patungan'} title={title} testID="settle-screen" onRefresh={() => ob.refetch()}>
      {ob.isPending ? <LoadingState /> : null}
      {ob.isError ? (
        isApiError(ob.error) && ob.error.status === 404 ? (
          <EmptyState icon="receipt-outline" title={errorMessage(ob.error, t)} testID="settle-not-found" />
        ) : (
          <ErrorState error={ob.error} onRetry={() => void ob.refetch()} />
        )
      ) : null}
      {ob.data ? (
        <>
          <SettleHeader ob={ob.data} />
          {ob.data.role === 'debtor' ? <DebtorView ob={ob.data} /> : <CreditorView ob={ob.data} />}
        </>
      ) : null}
    </Screen>
  );
}
