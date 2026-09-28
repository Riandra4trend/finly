// Beranda widget "Struk": captures waiting for a connection, scans being read
// (with progress) and scans ready to review. Hidden when there is nothing.
// Mounting it (re)starts the offline queue after the app opens.
import { useT } from '@finly/i18n/react';
import { useEffect } from 'react';

import { Button, Card, ListItem } from '@/ui';

import { ACTIVE_STATUSES, useActiveScans, useReceiptsRealtime } from './api';
import { processQueue, startQueueRunner, useReceiptQueue } from './queue';

export default function ReceiptQueueWidget() {
  const { t } = useT('receipts');
  const queued = useReceiptQueue();
  const scans = useActiveScans();
  useReceiptsRealtime();

  useEffect(() => {
    startQueueRunner();
  }, []);

  const items = scans.data?.items ?? [];
  if (queued.length === 0 && items.length === 0) return null;

  return (
    <Card title={t('widget.title')} padded={false} testID="receipts-widget">
      {queued.length > 0 ? (
        <ListItem
          title={t('widget.offline', { count: queued.length })}
          subtitle={t('widget.offlineHint')}
          left="cloud-offline-outline"
          right={<Button label={t('widget.sendNow')} size="sm" variant="ghost" onPress={() => void processQueue()} testID="receipts-widget-send" />}
          testID="receipts-widget-offline"
        />
      ) : null}
      {items.map((scan) =>
        ACTIVE_STATUSES.includes(scan.status) ? (
          <ListItem
            key={scan.id}
            title={t('widget.processing', { percent: scan.status === 'queued' ? 0 : scan.progress })}
            subtitle={scan.billTitle ?? undefined}
            left="hourglass-outline"
            href={`/receipts/${scan.id}`}
            chevron
            testID={`receipts-widget-scan-${scan.id}`}
          />
        ) : (
          <ListItem
            key={scan.id}
            title={t('widget.ready')}
            subtitle={scan.billTitle ?? undefined}
            left="receipt-outline"
            href={`/receipts/${scan.id}`}
            chevron
            testID={`receipts-widget-scan-${scan.id}`}
          />
        ),
      )}
    </Card>
  );
}
