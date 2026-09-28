// Circle home "Saldo" tab (F7): my net position, who owes whom (one netted
// transfer per pair), each person's net with "Sudah keluar" and guest labels,
// "Lunasi semua", "Sederhanakan utang" with a before-and-after preview, and
// simple stats. Every number comes from the API's sums of open obligations.
import { useT } from '@finly/i18n/react';
import type { BalanceParty, BalanceTransfer, SettleAllItem } from '@finly/validation';
import { useQueryClient } from '@tanstack/react-query';
import { router } from 'expo-router';
import { useState } from 'react';
import { View } from 'react-native';

import { isApiError } from '@/lib/api';
import { errorMessage } from '@/lib/errors';
import { formatMoney } from '@/lib/money';
import type { CircleTabProps } from '@/registry/circleTabs';
import { Amount, Avatar, Badge, Button, Card, Divider, EmptyState, ErrorState, ListItem, LoadingState, SectionHeader, Sheet, Text, toast, useTheme, type BadgeTone } from '@/ui';

import { invalidateCircleBalances, lifecycleApi, useCircleBalances, useCircleBalancesRealtime, useCircleStats, useSettleAll, useSimplifyPreview } from './api';

const KIND_TONE: Record<BalanceParty['kind'], BadgeTone> = { member: 'neutral', left: 'warning', guest: 'info', outsider: 'neutral' };

function partyName(parties: BalanceParty[], key: string, you: string): string {
  const p = parties.find((x) => x.key === key);
  if (!p) return '?';
  return p.isMe ? you : p.displayName;
}

function KindBadge({ party }: { party: BalanceParty | undefined }) {
  const { t } = useT('lifecycle');
  if (!party || party.kind === 'member') return null;
  return <Badge label={t(`balances.kind.${party.kind}`)} tone={KIND_TONE[party.kind]} />;
}

function TransferList({ transfers, parties, testID }: { transfers: BalanceTransfer[]; parties: BalanceParty[]; testID: string }) {
  const { t } = useT('lifecycle');
  const { spacing } = useTheme();
  const you = t('balances.you');
  return (
    <Card padded={false} testID={testID}>
      {transfers.map((d, i) => (
        <View key={`${d.fromKey}-${d.toKey}`}>
          {i > 0 ? <Divider /> : null}
          <View style={{ flexDirection: 'row', alignItems: 'center', gap: spacing.sm, padding: spacing.md }}>
            <Text variant="body" style={{ flex: 1 }} numberOfLines={2}>
              {t('balances.debtRow', { from: partyName(parties, d.fromKey, you), to: partyName(parties, d.toKey, you) })}
            </Text>
            <Amount value={d.amountMinor} variant="bodyStrong" />
          </View>
        </View>
      ))}
    </Card>
  );
}

function SimplifySheet({ circleId, visible, onClose }: { circleId: string; visible: boolean; onClose: () => void }) {
  const { t } = useT('lifecycle');
  const { spacing } = useTheme();
  const queryClient = useQueryClient();
  const preview = useSimplifyPreview(circleId, visible);
  const [busy, setBusy] = useState(false);
  const data = preview.data;
  const apply = async () => {
    if (!data) return;
    setBusy(true);
    try {
      const res = await lifecycleApi.applySimplify(circleId, data.stateHash);
      toast.success(t('simplify.applied', { count: res.createdCount }));
      invalidateCircleBalances(queryClient, circleId);
      void queryClient.invalidateQueries({ queryKey: ['bills-summary'] });
      onClose();
    } catch (error) {
      if (isApiError(error) && error.code === 'balances_changed') {
        toast.error(t('simplify.changed'));
        void preview.refetch();
      } else toast.error(errorMessage(error, t));
    } finally {
      setBusy(false);
    }
  };
  return (
    <Sheet visible={visible} onClose={onClose} title={t('simplify.title')} testID="balances-simplify-sheet">
      {!data ? (
        <LoadingState />
      ) : (
        <View style={{ gap: spacing.md }}>
          <Text variant="label">{t('simplify.before', { count: data.before.length })}</Text>
          <TransferList transfers={data.before} parties={data.parties} testID="balances-simplify-before" />
          <Text variant="label">{t('simplify.after', { count: data.after.length })}</Text>
          <TransferList transfers={data.after} parties={data.parties} testID="balances-simplify-after" />
          <Text variant="label">{t('simplify.nets')}</Text>
          <Card padded={false} testID="balances-simplify-nets">
            {data.nets.map((n, i) => (
              <View key={n.key}>
                {i > 0 ? <Divider /> : null}
                <View style={{ flexDirection: 'row', alignItems: 'center', gap: spacing.sm, padding: spacing.md }}>
                  <Text variant="body" style={{ flex: 1 }}>
                    {partyName(data.parties, n.key, t('balances.you'))}
                  </Text>
                  <Amount value={n.beforeMinor} variant="caption" sign="always" tone="muted" />
                  <Text variant="caption">=</Text>
                  <Amount value={n.afterMinor} variant="bodyStrong" sign="always" tone="auto" />
                </View>
              </View>
            ))}
          </Card>
          {data.canApply ? (
            <Button label={t('simplify.apply')} icon="git-merge-outline" onPress={() => void apply()} loading={busy} fullWidth testID="balances-simplify-apply" />
          ) : (
            <Text variant="caption" color="textMuted">
              {data.improves ? t('balances.simplifyOff') : t('balances.simplifyNone')}
            </Text>
          )}
        </View>
      )}
    </Sheet>
  );
}

function SettleAllSheet({ circleId, visible, onClose }: { circleId: string; visible: boolean; onClose: () => void }) {
  const { t } = useT('lifecycle');
  const { spacing } = useTheme();
  const queryClient = useQueryClient();
  const list = useSettleAll(circleId, visible);
  const [busy, setBusy] = useState<string | null>(null);
  const open = async (item: SettleAllItem) => {
    setBusy(item.counterparty.userId);
    try {
      const prepared = item.obligationId ? { obligationId: item.obligationId, settled: false } : await lifecycleApi.prepareSettle(circleId, item.counterparty.userId);
      invalidateCircleBalances(queryClient, circleId);
      if (prepared.settled || !prepared.obligationId) {
        toast.success(t('settleAll.settled'));
        return;
      }
      onClose();
      router.push(`/settle/${prepared.obligationId}`);
    } catch (error) {
      toast.error(errorMessage(error, t));
    } finally {
      setBusy(null);
    }
  };
  const items = list.data?.items ?? [];
  return (
    <Sheet visible={visible} onClose={onClose} title={t('settleAll.title')} testID="balances-settle-all-sheet">
      <View style={{ gap: spacing.md }}>
        <Text variant="caption" color="textMuted">
          {t('settleAll.hint')}
        </Text>
        {list.isPending ? <LoadingState /> : null}
        {list.isSuccess && items.length === 0 ? <Text variant="body">{t('settleAll.empty')}</Text> : null}
        {items.map((item, i) => {
          const amount = formatMoney(item.amountMinor);
          const name = item.counterparty.displayName;
          return (
            <Card key={item.counterparty.userId} testID={`balances-settle-${i}`}>
              <View style={{ flexDirection: 'row', alignItems: 'center', gap: spacing.md }}>
                <Avatar name={name} uri={item.counterparty.avatarUrl} size={36} />
                <View style={{ flex: 1, gap: spacing.xxs }}>
                  <Text variant="bodyStrong">{item.direction === 'pay' ? t('settleAll.pay', { amount, name }) : t('settleAll.receive', { amount, name })}</Text>
                  {item.obligationIds.length > 1 ? (
                    <Text variant="small" color="textMuted">
                      {t('settleAll.combined', { count: item.obligationIds.length })}
                    </Text>
                  ) : null}
                </View>
                {item.counterparty.kind === 'left' ? <Badge label={t('balances.kind.left')} tone="warning" /> : null}
              </View>
              <Button
                label={item.direction === 'pay' ? t('settleAll.payButton') : t('settleAll.viewButton')}
                variant={item.direction === 'pay' ? 'primary' : 'secondary'}
                size="sm"
                onPress={() => void open(item)}
                loading={busy === item.counterparty.userId}
                disabled={busy !== null}
                testID={`balances-settle-open-${i}`}
              />
            </Card>
          );
        })}
      </View>
    </Sheet>
  );
}

function StatsCard({ circleId }: { circleId: string }) {
  const { t } = useT('lifecycle');
  const { spacing } = useTheme();
  const stats = useCircleStats(circleId);
  if (!stats.data) return null;
  const s = stats.data;
  return (
    <>
      <SectionHeader title={t('balances.statsTitle')} />
      <Card testID="balances-stats">
        <Text variant="label" color="textMuted">
          {t('balances.spentMonth')}
        </Text>
        <Amount value={s.spentTogetherMinor} variant="heading" testID="balances-stats-spent" />
        <Text variant="small" color="textMuted">
          {t('balances.billsMonth', { count: s.billCount })}
        </Text>
        <Divider />
        <Text variant="label" color="textMuted">
          {t('balances.places')}
        </Text>
        {s.topPlaces.length === 0 ? (
          <Text variant="caption" color="textMuted">
            {t('balances.noPlaces')}
          </Text>
        ) : (
          s.topPlaces.map((p, i) => (
            <View key={p.name} style={{ flexDirection: 'row', alignItems: 'center', gap: spacing.sm }} testID={`balances-place-${i}`}>
              <Text variant="body" style={{ flex: 1 }} numberOfLines={1}>
                {p.name}
              </Text>
              <Text variant="caption" color="textMuted">
                {t('balances.visits', { count: p.visits })}
              </Text>
              <Amount value={p.totalMinor} variant="caption" />
            </View>
          ))
        )}
      </Card>
    </>
  );
}

export default function CircleBalancesTab({ circleId }: CircleTabProps) {
  const { t } = useT('lifecycle');
  const { spacing } = useTheme();
  const balances = useCircleBalances(circleId);
  useCircleBalancesRealtime(circleId);
  const [sheet, setSheet] = useState<'simplify' | 'settle' | null>(null);

  if (balances.isPending) return <LoadingState />;
  if (balances.isError) return <ErrorState error={balances.error} onRetry={() => void balances.refetch()} />;
  const b = balances.data;
  const you = t('balances.you');
  const byKey = new Map(b.parties.map((p) => [p.key, p]));
  const myNet = b.myNetMinor;

  return (
    <View style={{ gap: spacing.lg }} testID="balances-tab">
      <Card testID="balances-my-net">
        <Text variant="label" color="textMuted">
          {t('balances.myNet')}
        </Text>
        <Text variant="caption">{myNet > 0 ? t('balances.youReceive') : myNet < 0 ? t('balances.youPay') : t('balances.even')}</Text>
        {myNet !== 0 ? <Amount value={Math.abs(myNet)} variant="title" tone={myNet > 0 ? 'positive' : 'negative'} testID="balances-my-net-amount" /> : null}
        {b.debts.length > 0 ? <Button label={t('balances.settleAll')} icon="checkmark-done-outline" onPress={() => setSheet('settle')} testID="balances-settle-all" /> : null}
      </Card>

      {b.pendingConfirmationCount > 0 ? (
        <Text variant="caption" color="warning" testID="balances-pending">
          {t('balances.pending', { count: b.pendingConfirmationCount })}
        </Text>
      ) : null}

      <SectionHeader title={t('balances.whoOwes')} />
      {b.debts.length === 0 ? (
        <EmptyState icon="happy-outline" title={t('balances.noDebts')} testID="balances-empty" />
      ) : (
        <Card padded={false} testID="balances-debts">
          {b.debts.map((d, i) => {
            const from = byKey.get(d.fromKey);
            const to = byKey.get(d.toKey);
            return (
              <View key={`${d.fromKey}-${d.toKey}`}>
                {i > 0 ? <Divider /> : null}
                <View style={{ padding: spacing.md, gap: spacing.xs }} testID={`balances-debt-${i}`}>
                  <View style={{ flexDirection: 'row', alignItems: 'center', gap: spacing.sm }}>
                    <Text variant="body" style={{ flex: 1 }} numberOfLines={2}>
                      {t('balances.debtRow', { from: partyName(b.parties, d.fromKey, you), to: partyName(b.parties, d.toKey, you) })}
                    </Text>
                    <Amount value={d.amountMinor} variant="bodyStrong" />
                  </View>
                  <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: spacing.xs, alignItems: 'center' }}>
                    <KindBadge party={from} />
                    <KindBadge party={to} />
                    <Text variant="small" color="textMuted">
                      {t('balances.bills', { count: d.obligationCount })}
                    </Text>
                  </View>
                </View>
              </View>
            );
          })}
        </Card>
      )}

      {b.debts.length > 0 ? (
        <Card testID="balances-simplify">
          <Text variant="bodyStrong">{t('balances.simplifyTitle')}</Text>
          <Text variant="caption" color="textMuted">
            {b.simplify.improves ? t('balances.simplifyBody', { before: b.simplify.beforeCount, after: b.simplify.afterCount }) : t('balances.simplifyNone')}
          </Text>
          {b.simplify.improves && !b.simplify.enabled ? (
            <Text variant="small" color="textMuted">
              {t('balances.simplifyOff')}
            </Text>
          ) : null}
          {b.simplify.improves ? (
            <Button label={t('balances.preview')} icon="git-merge-outline" variant="secondary" size="sm" onPress={() => setSheet('simplify')} testID="balances-simplify-preview" />
          ) : null}
        </Card>
      ) : null}

      <SectionHeader title={t('balances.perPerson')} />
      <Card padded={false} testID="balances-parties">
        {b.parties.map((p, i) => (
          <View key={p.key}>
            {i > 0 ? <Divider inset={64} /> : null}
            <ListItem
              title={p.isMe ? `${p.displayName} (${you})` : p.displayName}
              subtitle={p.kind !== 'member' ? t(`balances.kind.${p.kind}`) : undefined}
              left={<Avatar name={p.displayName} uri={p.avatarUrl} size={36} />}
              right={<Amount value={p.netMinor} variant="bodyStrong" sign="always" tone="auto" />}
              testID={`balances-party-${i}`}
            />
          </View>
        ))}
      </Card>

      <StatsCard circleId={circleId} />

      <SimplifySheet circleId={circleId} visible={sheet === 'simplify'} onClose={() => setSheet(null)} />
      <SettleAllSheet circleId={circleId} visible={sheet === 'settle'} onClose={() => setSheet(null)} />
    </View>
  );
}
