// Review Inbox (F1 item 8): captured transactions grouped by day with
// confidence, one-tap confirm, edit, ignore, bulk confirm, merge and undo.
import { useT } from '@finly/i18n/react';
import type { CandidateView } from '@finly/validation';
import { router } from 'expo-router';
import { useEffect, useMemo, useState } from 'react';
import { Platform, SectionList, View } from 'react-native';

import { captureApi, invalidateCapture, useCaptureRealtime, useReviewList, type ReviewStatus } from '@/features/capture/api';
import { groupByLocalDay } from '@/features/capture/format';
import { flushCaptureQueue, useCaptureQueue } from '@/features/capture/pipeline';
import { ReviewCard } from '@/features/capture/ReviewCard';
import { useReviewActions } from '@/features/capture/useReviewActions';
import { formatDayHeader, localDayKey } from '@/features/money/format';
import { errorMessage } from '@/lib/errors';
import { useAuthStore } from '@/stores/auth';
import { Button, confirm, EmptyState, ErrorState, IconButton, LoadingState, Screen, SegmentedControl, Text, toast, useTheme } from '@/ui';

const SHOW_SIMULATOR = __DEV__ || Platform.OS === 'web';

export default function ReviewInboxScreen() {
  const { t, locale } = useT('capture');
  const { spacing } = useTheme();
  const tz = useAuthStore((s) => s.user?.timezone);
  useCaptureRealtime();
  const [status, setStatus] = useState<ReviewStatus>('pending');
  const query = useReviewList(status);
  const actions = useReviewActions();
  const [selecting, setSelecting] = useState(false);
  const [selected, setSelected] = useState<string[]>([]);
  const [bulkBusy, setBulkBusy] = useState(false);
  const queued = useCaptureQueue((s) => s.items.length);

  useEffect(() => {
    if (queued > 0) void flushCaptureQueue();
  }, [queued]);

  const items = useMemo(() => query.data?.items ?? [], [query.data]);
  const sections = useMemo(
    () => groupByLocalDay(items, status === 'reviewed' ? (c) => (c.reviewedAt ? localDayKey(c.reviewedAt, tz) : c.localDay) : undefined),
    [items, status, tz],
  );
  const sure = items.filter((c) => c.status === 'pending' && c.confidenceLevel === 'high' && c.account && (c.txType !== 'transfer' || c.transferAccount) && !c.suggestion);
  const pendingCount = query.data?.pendingCount ?? 0;

  const stopSelecting = () => {
    setSelecting(false);
    setSelected([]);
  };
  const toggle = (c: CandidateView) => {
    if (c.status !== 'pending') return;
    setSelecting(true);
    setSelected((s) => (s.includes(c.id) ? s.filter((x) => x !== c.id) : [...s, c.id]));
  };

  const bulkConfirm = async (ids: string[]) => {
    setBulkBusy(true);
    try {
      const res = await captureApi.bulkConfirm(ids);
      const ok = res.results.filter((r) => r.ok).length;
      const failed = res.results.length - ok;
      toast.success(t('inbox.bulkDone', { count: ok }) + (failed ? `. ${t('inbox.bulkSkipped', { count: failed })}` : ''));
      await invalidateCapture();
      stopSelecting();
    } catch (error) {
      toast.error(errorMessage(error, t));
    } finally {
      setBulkBusy(false);
    }
  };

  const merge = async () => {
    const [a, b] = selected.map((id) => items.find((c) => c.id === id)).filter((c): c is CandidateView => Boolean(c));
    if (!a || !b || selected.length !== 2) {
      toast.show(t('inbox.mergeHint'));
      return;
    }
    if (!(await confirm({ title: t('inbox.mergeConfirmTitle'), body: t('inbox.mergeConfirmBody'), confirmLabel: t('inbox.merge') }))) return;
    // Keep the older capture (usually the first report) as the transaction.
    const [into, from] = a.occurredAt <= b.occurredAt ? [a, b] : [b, a];
    setBulkBusy(true);
    try {
      await captureApi.merge(from.id, into.id);
      await invalidateCapture();
      toast.success(t('card.merged'), { action: { label: t('card.undo'), onPress: () => void actions.undo(from) } });
      stopSelecting();
    } catch (error) {
      toast.error(errorMessage(error, t));
    } finally {
      setBulkBusy(false);
    }
  };

  const header = (
    <View style={{ gap: spacing.md, paddingHorizontal: spacing.lg, paddingBottom: spacing.sm }}>
      <SegmentedControl
        options={[
          { value: 'pending', label: pendingCount ? `${t('inbox.tabPending')} (${pendingCount})` : t('inbox.tabPending'), testID: 'review-tab-pending' },
          { value: 'reviewed', label: t('inbox.tabReviewed'), testID: 'review-tab-reviewed' },
        ]}
        value={status}
        onChange={(v) => {
          stopSelecting();
          setStatus(v);
        }}
        accessibilityLabel={t('screen.review')}
      />
      {status === 'pending' && !selecting && sure.length > 1 ? (
        <Button
          label={t('inbox.confirmSure', { count: sure.length })}
          icon="checkmark-done"
          variant="secondary"
          loading={bulkBusy}
          onPress={() => void bulkConfirm(sure.map((c) => c.id))}
          testID="review-confirm-sure"
        />
      ) : null}
      {selecting ? (
        <Text variant="caption" color="textMuted">
          {selected.length === 2 ? t('inbox.selectedCount', { count: selected.length }) : `${t('inbox.selectedCount', { count: selected.length })}. ${t('inbox.mergeHint')}`}
        </Text>
      ) : null}
    </View>
  );

  const footer = selecting ? (
    <View style={{ flexDirection: 'row', gap: spacing.sm, padding: spacing.md }}>
      <Button label={t('inbox.cancelSelect')} variant="ghost" onPress={stopSelecting} />
      <Button label={t('inbox.merge')} variant="secondary" disabled={selected.length !== 2} loading={bulkBusy} onPress={() => void merge()} testID="review-merge" />
      <Button
        label={`${t('inbox.confirmSelected')} (${selected.length})`}
        disabled={selected.length === 0}
        loading={bulkBusy}
        onPress={() => void bulkConfirm(selected)}
        style={{ flex: 1 }}
        testID="review-bulk-confirm"
      />
    </View>
  ) : undefined;

  return (
    <Screen
      title={t('screen.review')}
      back="/beranda"
      scroll={false}
      padded={false}
      footer={footer}
      testID="review-screen"
      headerRight={
        <View style={{ flexDirection: 'row' }}>
          {status === 'pending' && items.length > 0 ? (
            <IconButton
              icon={selecting ? 'close' : 'checkbox-outline'}
              accessibilityLabel={selecting ? t('inbox.cancelSelect') : t('inbox.select')}
              onPress={() => (selecting ? stopSelecting() : setSelecting(true))}
              testID="review-select"
            />
          ) : null}
          <IconButton icon="settings-outline" accessibilityLabel={t('inbox.settings')} onPress={() => router.push('/capture/transparency')} testID="review-settings" />
        </View>
      }
    >
      {actions.element}
      {query.isLoading ? (
        <LoadingState />
      ) : query.isError ? (
        <ErrorState error={query.error} onRetry={() => void query.refetch()} />
      ) : (
        <SectionList
          sections={sections}
          keyExtractor={(c) => c.id}
          ListHeaderComponent={header}
          stickySectionHeadersEnabled={false}
          refreshing={query.isRefetching}
          onRefresh={() => void query.refetch()}
          contentContainerStyle={{ paddingBottom: spacing.xxxl }}
          renderSectionHeader={({ section }) => (
            <Text variant="label" color="textMuted" accessibilityRole="header" style={{ paddingHorizontal: spacing.lg, paddingTop: spacing.md, paddingBottom: spacing.xs }} testID={`review-day-${section.day}`}>
              {formatDayHeader(section.day, tz, locale, { today: t('money:date.today'), yesterday: t('money:date.yesterday') })}
            </Text>
          )}
          renderItem={({ item }) => (
            <View style={{ paddingHorizontal: spacing.lg, paddingBottom: spacing.sm }}>
              <ReviewCard c={item} actions={actions} selecting={selecting} selected={selected.includes(item.id)} onToggleSelect={() => toggle(item)} />
            </View>
          )}
          ListEmptyComponent={
            <EmptyState
              icon={status === 'pending' ? 'checkmark-done-circle-outline' : 'time-outline'}
              title={status === 'pending' ? t('inbox.emptyTitle') : t('inbox.emptyReviewedTitle')}
              body={status === 'pending' ? t('inbox.emptyBody') : t('inbox.emptyReviewedBody')}
              action={SHOW_SIMULATOR && status === 'pending' ? { label: t('inbox.simulate'), onPress: () => router.push('/capture/simulate'), testID: 'review-simulate' } : undefined}
              testID="review-empty"
            />
          }
        />
      )}
    </Screen>
  );
}
