// /bills/<id>/edit: the creator edits a published bill as a new version (F3
// step 9). Drafts are edited in /bills/<id> itself.
import { useT } from '@finly/i18n/react';
import { Redirect, router, useLocalSearchParams } from 'expo-router';

import { useBill, useBillsRealtime } from '@/features/bills/api';
import { EditBill } from '@/features/lifecycle/EditBill';
import { isApiError } from '@/lib/api';
import { EmptyState, ErrorState, LoadingState, Screen } from '@/ui';

export default function EditBillScreen() {
  const { t } = useT('lifecycle');
  const { id } = useLocalSearchParams<{ id: string }>();
  const query = useBill(id);
  useBillsRealtime(id);

  if (query.isPending) {
    return (
      <Screen back={`/bills/${id ?? ''}`} testID="lifecycle-edit-loading">
        <LoadingState />
      </Screen>
    );
  }
  if (query.isError) {
    return (
      <Screen back="/patungan" testID="lifecycle-edit-error">
        {isApiError(query.error) && query.error.status === 404 ? (
          <EmptyState icon="receipt-outline" title={t('edit.notAllowed')} />
        ) : (
          <ErrorState error={query.error} onRetry={() => void query.refetch()} />
        )}
      </Screen>
    );
  }
  const bill = query.data;
  if (bill.status === 'draft') return <Redirect href={`/bills/${bill.id}`} />;
  if (!bill.me.isCreator || bill.status === 'void') {
    return (
      <Screen back={`/bills/${bill.id}`} title={t('edit.title')} testID="lifecycle-edit-denied">
        <EmptyState
          icon="lock-closed-outline"
          title={t('edit.notAllowed')}
          body={t('edit.notAllowedBody')}
          action={{ label: bill.title, onPress: () => router.replace(`/bills/${bill.id}`) }}
        />
      </Screen>
    );
  }
  // Keyed by version so a newer published version resets the local draft.
  return <EditBill key={`${bill.id}:${bill.version}`} bill={bill} />;
}
