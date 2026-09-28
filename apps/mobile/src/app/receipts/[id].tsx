// /receipts/<scanId>: review a scanned receipt (F3 step 3), or follow it while
// it is still processing (linked from the "Struk siap ditinjau" notification
// and the Beranda widget).
import { useT } from '@finly/i18n/react';
import type { ReceiptScan } from '@finly/validation';
import { useQueryClient } from '@tanstack/react-query';
import { router, useLocalSearchParams } from 'expo-router';
import { useState } from 'react';

import { receiptKeys, receiptsApi, useReceiptsRealtime, useScan } from '@/features/receipts/api';
import { ReceiptReview } from '@/features/receipts/ReceiptReview';
import { ScanProgress } from '@/features/receipts/ScanProgress';
import { isApiError } from '@/lib/api';
import { errorMessage } from '@/lib/errors';
import { EmptyState, ErrorState, LoadingState, Screen, toast } from '@/ui';

export default function ReceiptReviewScreen() {
  const { t } = useT('receipts');
  const { id } = useLocalSearchParams<{ id: string }>();
  const scan = useScan(id);
  const queryClient = useQueryClient();
  const [busy, setBusy] = useState(false);
  useReceiptsRealtime();

  if (scan.isPending || scan.isError) {
    return (
      <Screen back="/patungan" title={t('review.title')} testID="receipt-review-loading">
        {scan.isPending ? (
          <LoadingState />
        ) : isApiError(scan.error) && scan.error.status === 404 ? (
          <EmptyState icon="receipt-outline" title={t('review.notFound')} />
        ) : (
          <ErrorState error={scan.error} onRetry={() => void scan.refetch()} />
        )}
      </Screen>
    );
  }

  const data = scan.data;
  if (data.status === 'done') return <ReceiptReview key={data.id} scan={data} />;

  const back = data.billId ? (`/bills/${data.billId}` as const) : ('/patungan' as const);
  const run = async (fn: () => Promise<ReceiptScan>) => {
    setBusy(true);
    try {
      queryClient.setQueryData(receiptKeys.scan(data.id), await fn());
    } catch (error) {
      toast.error(errorMessage(error, t));
    } finally {
      setBusy(false);
    }
  };
  return (
    <Screen back={back} title={t('review.title')} testID="receipt-review-pending">
      <ScanProgress
        scan={data}
        busy={busy}
        onCancel={() => void run(() => receiptsApi.cancel(data.id))}
        onBackground={() => void run(() => receiptsApi.notifyWhenDone(data.id))}
        onRetry={() => void run(() => receiptsApi.retry(data.id))}
        onManual={() => router.replace(back)}
        onRescan={() => router.replace(data.billId ? `/bills/${data.billId}/scan` : '/patungan')}
      />
    </Screen>
  );
}
