// /bills/<id>/scan: scan or upload a receipt for a draft bill (F3 steps 1-2).
// Capture photos, then follow the scan job (progress, cancel, "process in the
// background" with a notification). When it is done the review opens
// (/receipts/<scanId>). ?scan=<id> resumes a running scan after a reload.
import { useT } from '@finly/i18n/react';
import type { ReceiptScan } from '@finly/validation';
import { useQueryClient } from '@tanstack/react-query';
import { router, useLocalSearchParams } from 'expo-router';
import { useEffect, useState } from 'react';

import { receiptKeys, receiptsApi, useReceiptsRealtime, useScan } from '@/features/receipts/api';
import { CaptureStep } from '@/features/receipts/CaptureStep';
import { startQueueRunner } from '@/features/receipts/queue';
import { ScanProgress } from '@/features/receipts/ScanProgress';
import { errorMessage } from '@/lib/errors';
import { ErrorState, LoadingState, Screen, toast } from '@/ui';

export default function ScanReceiptScreen() {
  const { t } = useT('receipts');
  const params = useLocalSearchParams<{ id: string; scan?: string }>();
  const billId = params.id;
  const [scanId, setScanId] = useState<string | null>(params.scan ? params.scan : null);
  const [busy, setBusy] = useState(false);
  const queryClient = useQueryClient();
  const scan = useScan(scanId ?? undefined);
  useReceiptsRealtime();

  useEffect(() => {
    startQueueRunner();
  }, []);

  const status = scan.data?.status;
  useEffect(() => {
    if (status === 'done' && scanId) router.replace(`/receipts/${scanId}`);
  }, [status, scanId]);

  const show = (next: ReceiptScan) => queryClient.setQueryData(receiptKeys.scan(next.id), next);

  const started = (next: ReceiptScan) => {
    show(next);
    setScanId(next.id);
    router.setParams({ scan: next.id });
  };

  const run = async (fn: () => Promise<ReceiptScan>): Promise<boolean> => {
    setBusy(true);
    try {
      show(await fn());
      return true;
    } catch (error) {
      toast.error(errorMessage(error, t));
      return false;
    } finally {
      setBusy(false);
    }
  };

  const back = `/bills/${billId}` as const;

  return (
    <Screen back={back} title={t('scan.title')} testID="receipt-scan-screen">
      {!scanId ? (
        <CaptureStep billId={billId} onStarted={started} onQueued={() => router.replace(back)} />
      ) : scan.isPending ? (
        <LoadingState />
      ) : scan.isError ? (
        <ErrorState error={scan.error} onRetry={() => void scan.refetch()} />
      ) : (
        <ScanProgress
          scan={scan.data}
          busy={busy}
          onCancel={() => void run(() => receiptsApi.cancel(scan.data.id))}
          onBackground={() =>
            void run(() => receiptsApi.notifyWhenDone(scan.data.id)).then((ok) => {
              if (!ok) return;
              toast.success(t('progress.backgroundToast'));
              router.replace(back);
            })
          }
          onRetry={() => void run(() => receiptsApi.retry(scan.data.id))}
          onManual={() => router.replace(back)}
          onRescan={() => {
            setScanId(null);
            router.setParams({ scan: '' });
          }}
        />
      )}
    </Screen>
  );
}
