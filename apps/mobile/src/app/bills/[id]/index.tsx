// /bills/<id>: the creator's draft editor, the self-claim picker for members
// of an open draft, or the published bill in the viewer's role (F3, F4).
// Joins room bill:<id> so claims and settlement changes show live.
import { useT } from '@finly/i18n/react';
import { useLocalSearchParams } from 'expo-router';

import { useBill, useBillsRealtime } from '@/features/bills/api';
import { BillEditor } from '@/features/bills/BillEditor';
import { ClaimView } from '@/features/bills/ClaimView';
import { PublishedBill } from '@/features/bills/PublishedBill';
import { isApiError } from '@/lib/api';
import { EmptyState, ErrorState, LoadingState, Screen } from '@/ui';

export default function BillScreen() {
  const { t } = useT('bills');
  const { id } = useLocalSearchParams<{ id: string }>();
  const query = useBill(id);
  useBillsRealtime(id);

  if (query.isPending) {
    return (
      <Screen back="/patungan" testID="bill-loading">
        <LoadingState />
      </Screen>
    );
  }
  if (query.isError) {
    return (
      <Screen back="/patungan" testID="bill-error">
        {isApiError(query.error) && query.error.status === 404 ? (
          <EmptyState icon="receipt-outline" title={t('detail.notFound')} />
        ) : (
          <ErrorState error={query.error} onRetry={() => void query.refetch()} />
        )}
      </Screen>
    );
  }
  const bill = query.data;
  if (bill.status === 'draft') {
    // Keyed by id so a different draft never reuses another's local state.
    return bill.me.isCreator ? <BillEditor key={bill.id} bill={bill} /> : <ClaimView bill={bill} />;
  }
  return <PublishedBill bill={bill} />;
}
