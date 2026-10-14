// Beranda: the Review Inbox count ("3 transaksi menunggu dicek"). Hidden when
// nothing waits and nothing was confirmed automatically in the last 24 hours.
import { useT } from '@finly/i18n/react';
import { router } from 'expo-router';
import { useEffect } from 'react';
import { View } from 'react-native';

import { Button, Text, Card, useTheme } from '@/ui';

import { useCaptureRealtime, useReviewSummary } from './api';
import { flushCaptureQueue, useCaptureQueue } from './pipeline';

export default function HomeReviewWidget() {
  const { t } = useT('capture');
  const { spacing } = useTheme();
  useCaptureRealtime();
  const summary = useReviewSummary();
  const queued = useCaptureQueue((s) => s.items.length);
  useEffect(() => {
    if (queued > 0) void flushCaptureQueue();
  }, [queued]);

  const s = summary.data;
  if (!s || (s.pendingCount === 0 && s.autoConfirmedToday === 0)) return null;
  const details = [
    s.lowConfidenceCount ? t('widget.reviewLow', { count: s.lowConfidenceCount }) : null,
    s.needsAccountCount ? t('widget.reviewNeedsAccount', { count: s.needsAccountCount }) : null,
    s.autoConfirmedToday ? t('widget.reviewAuto', { count: s.autoConfirmedToday }) : null,
  ].filter(Boolean);

  return (
    // The card opens the inbox itself only when it shows no button (a button inside a button is invalid on the web).
    <Card title={t('widget.reviewTitle')} onPress={s.pendingCount ? undefined : () => router.push('/review')} testID="capture-review-widget">
      <View style={{ gap: spacing.xs }}>
        {s.pendingCount ? (
          <Text variant="bodyStrong" testID="capture-review-widget-count">
            {t('widget.reviewPending', { count: s.pendingCount })}
          </Text>
        ) : null}
        {details.map((line) => (
          <Text key={line} variant="caption" color="textMuted">
            {line}
          </Text>
        ))}
      </View>
      {s.pendingCount ? <Button label={t('widget.reviewOpen')} size="sm" icon="checkmark-done" onPress={() => router.push('/review')} testID="capture-review-widget-open" /> : null}
    </Card>
  );
}
