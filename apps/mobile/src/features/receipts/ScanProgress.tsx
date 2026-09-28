// Scan job state (F3 step 2): progress with cancel and "process in the
// background" while queued or processing; retry or manual entry when it
// failed; scan again when cancelled.
import { useT } from '@finly/i18n/react';
import type { ReceiptScan } from '@finly/validation';
import { View } from 'react-native';

import { Button, Card, Icon, Text, useTheme } from '@/ui';

export interface ScanProgressProps {
  scan: ReceiptScan;
  busy?: boolean;
  onCancel: () => void;
  onBackground: () => void;
  onRetry: () => void;
  onManual: () => void;
  onRescan: () => void;
}

export function ScanProgress({ scan, busy, onCancel, onBackground, onRetry, onManual, onRescan }: ScanProgressProps) {
  const { t } = useT('receipts');
  const { colors, spacing, radius } = useTheme();
  const active = scan.status === 'queued' || scan.status === 'processing';
  const percent = scan.status === 'queued' ? 0 : scan.progress;

  if (scan.status === 'failed') {
    return (
      <Card testID="receipt-scan-failed">
        <View style={{ gap: spacing.md }}>
          <View style={{ flexDirection: 'row', gap: spacing.sm, alignItems: 'center' }}>
            <Icon name="alert-circle-outline" color="negative" />
            <Text variant="bodyStrong" accessibilityRole="alert">
              {t('progress.failedTitle')}
            </Text>
          </View>
          <Text variant="caption" color="textMuted">
            {t(`errors.${scan.error ?? 'ocr_failed'}`, { defaultValue: t('errors.ocr_failed') })}
          </Text>
          <Button label={t('common:actions.retry')} icon="refresh-outline" onPress={onRetry} loading={busy} testID="receipt-scan-retry" />
          <Button label={t('progress.manual')} variant="secondary" icon="create-outline" onPress={onManual} testID="receipt-scan-manual" />
        </View>
      </Card>
    );
  }

  if (scan.status === 'cancelled') {
    return (
      <Card testID="receipt-scan-cancelled">
        <View style={{ gap: spacing.md }}>
          <Text variant="bodyStrong">{t('progress.cancelledTitle')}</Text>
          <Button label={t('progress.rescan')} icon="scan-outline" onPress={onRescan} testID="receipt-scan-rescan" />
          <Button label={t('progress.manual')} variant="secondary" icon="create-outline" onPress={onManual} />
        </View>
      </Card>
    );
  }

  return (
    <Card testID="receipt-scan-progress">
      <View style={{ gap: spacing.md }}>
        <View style={{ flexDirection: 'row', gap: spacing.sm, alignItems: 'center' }}>
          <Icon name="scan-outline" color="primary" />
          <Text variant="bodyStrong" accessibilityLiveRegion="polite">
            {scan.status === 'queued' ? t('progress.queued') : scan.status === 'done' ? t('progress.done') : t('progress.reading', { percent })}
          </Text>
        </View>
        <View
          accessibilityRole="progressbar"
          accessibilityLabel={t('progress.label')}
          accessibilityValue={{ min: 0, max: 100, now: percent }}
          style={{ height: 8, borderRadius: radius.pill, backgroundColor: colors.surfaceAlt, overflow: 'hidden' }}
        >
          <View style={{ width: `${Math.max(3, percent)}%`, height: '100%', backgroundColor: colors.primary }} testID="receipt-scan-progress-bar" />
        </View>
        <Text variant="caption" color="textMuted">
          {scan.pageCount > 1 ? t('progress.hintPages', { count: scan.pageCount }) : t('progress.hint')}
        </Text>
        {active ? (
          <View style={{ gap: spacing.sm }}>
            {!scan.notifyWhenDone ? (
              <Button label={t('progress.background')} variant="secondary" icon="notifications-outline" onPress={onBackground} disabled={busy} testID="receipt-scan-background" />
            ) : (
              <Text variant="caption" color="textMuted">
                {t('progress.willNotify')}
              </Text>
            )}
            <Button label={t('progress.cancel')} variant="ghost" icon="close-circle-outline" onPress={onCancel} disabled={busy} testID="receipt-scan-cancel" />
          </View>
        ) : null}
      </View>
    </Card>
  );
}
