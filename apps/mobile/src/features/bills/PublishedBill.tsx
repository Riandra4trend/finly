// A published bill (F4). The payer sees "Kamu yang bayar" (paid, collected,
// remaining, progress, one row per person with status); a participant sees
// "Kamu perlu bayar" (large amount and recipient, due date, own breakdown,
// receipt). Header, role label and primary action differ by role. Settlement
// actions open /settle/<obligationId> (settlement stream); "Ubah tagihan"
// opens the lifecycle stream's edit flow.
import { useT } from '@finly/i18n/react';
import type { BillDetail, ObligationView } from '@finly/validation';
import { useQueryClient } from '@tanstack/react-query';
import * as Clipboard from 'expo-clipboard';
import { Image } from 'expo-image';
import { router } from 'expo-router';
import { useState } from 'react';
import { Platform, Pressable, Share, View } from 'react-native';

import { BillLifecyclePanel } from '@/features/lifecycle/BillLifecyclePanel';
import { api } from '@/lib/api';
import { errorMessage } from '@/lib/errors';
import { formatMoney } from '@/lib/money';
import { Amount, Avatar, Badge, Button, Card, Divider, ListItem, Screen, SectionHeader, Sheet, Text, toast, useTheme } from '@/ui';

import { billKeys, useBillContext } from './api';
import { Chip, ChipRow, ProgressBar, Row } from './components/Chip';
import { ShareBreakdown, ShareBreakdownSheet } from './components/ShareBreakdown';
import { formatDate, OBLIGATION_TONE, participantName, userName } from './format';

const OUTSTANDING_DEBTOR = new Set(['open', 'disputed']);
const OUTSTANDING_CREDITOR = new Set(['open', 'marked_paid', 'disputed']);

function sum(list: ObligationView[]): number {
  return list.reduce((a, o) => a + o.amountMinor, 0);
}

function PayingAccountCard({ bill }: { bill: BillDetail }) {
  const { t } = useT('bills');
  const queryClient = useQueryClient();
  const context = useBillContext();
  const [saving, setSaving] = useState<string | null>(null);
  const choose = async (ledgerAccountId: string) => {
    setSaving(ledgerAccountId);
    try {
      const raw = await api.put<BillDetail>(`/v1/bills/${bill.id}/paying-account`, { ledgerAccountId });
      queryClient.setQueryData(billKeys.detail(bill.id), raw);
      toast.success(t('payer.accountSaved'));
    } catch (error) {
      toast.error(errorMessage(error, t));
    } finally {
      setSaving(null);
    }
  };
  return (
    <Card testID="bill-paying-account-card">
      <Text variant="bodyStrong">{t('payer.accountPendingTitle')}</Text>
      <Text variant="caption" color="textMuted">
        {t('payer.accountPendingBody')}
      </Text>
      <ChipRow>
        {(context.data?.accounts ?? []).map((a) => (
          <Chip key={a.id} label={a.name} disabled={saving !== null} onPress={() => void choose(a.id)} testID={`bill-paying-account-${a.id}`} />
        ))}
      </ChipRow>
    </Card>
  );
}

function PayerSection({ bill, myUserId }: { bill: BillDetail; myUserId: string }) {
  const { t } = useT('bills');
  const { spacing } = useTheme();
  const myPayer = bill.payers.find((p) => p.participantId === bill.me.participantId);
  const owedToMe = bill.obligations.filter((o) => o.creditorUserId === myUserId && o.status !== 'cancelled');
  const collected = sum(owedToMe.filter((o) => o.status === 'confirmed'));
  const forgiven = sum(owedToMe.filter((o) => o.status === 'forgiven'));
  const remaining = sum(owedToMe.filter((o) => OUTSTANDING_CREDITOR.has(o.status)));
  const all = sum(owedToMe);
  const settledCount = owedToMe.filter((o) => o.status === 'confirmed' || o.status === 'forgiven').length;

  return (
    <View style={{ gap: spacing.lg }} testID="bill-payer-view">
      <Card>
        <Badge label={t('payer.roleLabel')} tone="primary" testID="bill-role-payer" />
        <Text variant="label" color="textMuted">
          {t('payer.totalPaid')}
        </Text>
        <Amount value={myPayer?.amountPaidMinor ?? 0} variant="title" testID="bill-payer-paid" />
        <View style={{ flexDirection: 'row', gap: spacing.lg }}>
          <View style={{ flex: 1 }}>
            <Text variant="small" color="textMuted">
              {t('payer.collected')}
            </Text>
            <Amount value={collected} variant="bodyStrong" tone="positive" testID="bill-payer-collected" />
          </View>
          <View style={{ flex: 1 }}>
            <Text variant="small" color="textMuted">
              {t('payer.remaining')}
            </Text>
            <Amount value={remaining} variant="bodyStrong" tone={remaining > 0 ? 'negative' : 'default'} testID="bill-payer-remaining" />
          </View>
        </View>
        {all > 0 ? (
          <>
            <ProgressBar value={(collected + forgiven) / all} accessibilityLabel={t('payer.progress', { settled: settledCount, total: owedToMe.length })} testID="bill-payer-progress" />
            <Text variant="small" color="textMuted">
              {t('payer.progress', { settled: settledCount, total: owedToMe.length })}
            </Text>
          </>
        ) : null}
      </Card>
      {myPayer?.accountPending ? <PayingAccountCard bill={bill} /> : null}
      <SectionHeader title={t('payer.perPerson')} />
      {owedToMe.length === 0 ? (
        <Text variant="caption" color="textMuted">
          {t('payer.noDebtors')}
        </Text>
      ) : (
        <Card padded={false} testID="bill-payer-rows">
          {owedToMe.map((o, i) => {
            const name = participantName(bill, o.debtorParticipantId);
            return (
              <View key={o.id}>
                {i > 0 ? <Divider inset={64} /> : null}
                <ListItem
                  title={name}
                  left={<Avatar name={name} size={36} />}
                  right={
                    <View style={{ alignItems: 'flex-end', gap: spacing.xxs }}>
                      <Amount value={o.amountMinor} variant="bodyStrong" />
                      <Badge label={t(`obligation.${o.status}`)} tone={OBLIGATION_TONE[o.status]} testID={`bill-obligation-status-${i}`} />
                    </View>
                  }
                  href={`/settle/${o.id}`}
                  testID={`bill-payer-row-${i}`}
                />
              </View>
            );
          })}
        </Card>
      )}
    </View>
  );
}

function ParticipantSection({ bill, myDebts }: { bill: BillDetail; myDebts: ObligationView[] }) {
  const { t, locale } = useT('bills');
  const { spacing } = useTheme();
  const outstanding = myDebts.filter((o) => OUTSTANDING_DEBTOR.has(o.status));
  const due = myDebts.find((o) => o.dueOn)?.dueOn ?? bill.dueOn;
  const byCreditor = new Map<string, ObligationView[]>();
  for (const o of outstanding) byCreditor.set(o.creditorUserId, [...(byCreditor.get(o.creditorUserId) ?? []), o]);
  const first = myDebts[0];
  let headline: string;
  if (outstanding.length > 0) {
    headline = [...byCreditor].map(([creditor, list]) => t('participant.payTo', { amount: formatMoney(sum(list)), name: userName(bill, creditor) })).join('\n');
  } else if (myDebts.some((o) => o.status === 'marked_paid')) {
    headline = t('participant.waiting', { name: userName(bill, myDebts.find((o) => o.status === 'marked_paid')?.creditorUserId) });
  } else if (first?.status === 'forgiven') {
    headline = t('participant.forgiven', { name: userName(bill, first.creditorUserId) });
  } else {
    headline = t('participant.settled');
  }
  return (
    <Card testID="bill-participant-view">
      <Badge label={t('participant.roleLabel')} tone="warning" testID="bill-role-participant" />
      <Text variant="title" testID="bill-participant-headline">
        {headline}
      </Text>
      {outstanding.length > 0 ? <Amount value={sum(outstanding)} variant="display" tone="negative" testID="bill-participant-amount" /> : null}
      {due && outstanding.length > 0 ? (
        <Text variant="caption" color="warning">
          {t('participant.due', { date: formatDate(due, locale) })}
        </Text>
      ) : null}
      <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: spacing.xs }}>
        {myDebts.map((o) => (
          <Badge key={o.id} label={`${userName(bill, o.creditorUserId)}: ${t(`obligation.${o.status}`)}`} tone={OBLIGATION_TONE[o.status]} />
        ))}
      </View>
    </Card>
  );
}

export function PublishedBill({ bill }: { bill: BillDetail }) {
  const { t, locale } = useT('bills');
  const { spacing } = useTheme();
  const [why, setWhy] = useState<string | null>(null);
  const [showReceipt, setShowReceipt] = useState(false);
  const me = bill.participants.find((p) => p.id === bill.me.participantId);
  const myUserId = me?.userId ?? '';
  const myDebts = bill.obligations.filter((o) => o.debtorUserId === myUserId && myUserId && o.status !== 'cancelled');
  const outstanding = myDebts.filter((o) => OUTSTANDING_DEBTOR.has(o.status));
  const myShare = bill.split.shares.find((s) => s.participantId === bill.me.participantId) ?? null;
  const isPayer = bill.me.isPayer;
  const isDebtor = myDebts.length > 0;
  const payerNames = bill.payers.map((p) => participantName(bill, p.participantId)).join(', ');
  const whyShare = bill.split.shares.find((s) => s.participantId === why) ?? null;

  const shareSummary = async () => {
    const lines = [
      t('payer.shareText', { title: bill.title, total: formatMoney(bill.totalMinor) }),
      ...bill.obligations
        .filter((o) => o.status !== 'cancelled')
        .map((o) => t('payer.shareLine', { name: participantName(bill, o.debtorParticipantId), amount: formatMoney(o.amountMinor), status: t(`obligation.${o.status}`) })),
      t('payer.shareFooter'),
    ];
    const message = lines.join('\n');
    try {
      if (Platform.OS === 'web' && !(typeof navigator !== 'undefined' && 'share' in navigator)) throw new Error('no web share');
      await Share.share({ message });
    } catch {
      await Clipboard.setStringAsync(message);
      toast.success(t('payer.copied'));
    }
  };

  const roleLabel = isPayer ? t('roles.payer') : isDebtor ? t('roles.participant') : me ? t('roles.participantSettled') : t('roles.viewer');
  const footer = isDebtor && outstanding.length > 0 ? (
    <View style={{ gap: spacing.sm }}>
      {[...new Map(outstanding.map((o) => [o.creditorUserId, o])).values()].map((o) => (
        <Button
          key={o.id}
          label={new Set(outstanding.map((x) => x.creditorUserId)).size > 1 ? t('participant.payTo_button', { name: userName(bill, o.creditorUserId) }) : t('participant.pay')}
          icon="card-outline"
          onPress={() => router.push(`/settle/${o.id}`)}
          fullWidth
          testID="bill-pay-now"
        />
      ))}
    </View>
  ) : isPayer ? (
    <Button label={t('payer.share')} icon="share-social-outline" onPress={() => void shareSummary()} fullWidth testID="bill-share" />
  ) : undefined;

  return (
    <Screen back="/patungan" title={bill.title} subtitle={roleLabel} testID="bill-published" footer={footer}>
      {isDebtor ? <ParticipantSection bill={bill} myDebts={myDebts} /> : null}
      {isPayer ? <PayerSection bill={bill} myUserId={myUserId} /> : null}
      {!isPayer && !isDebtor ? (
        <Card>
          <Badge label={roleLabel} tone="neutral" />
          <Text variant="caption" color="textMuted">
            {me ? t('participant.noShare') : t('detail.viewerNote')}
          </Text>
        </Card>
      ) : null}

      {myShare ? (
        <>
          <SectionHeader title={t('participant.breakdown')} />
          <Card>
            <ShareBreakdown share={myShare} testID="bill-my-breakdown" />
          </Card>
        </>
      ) : null}

      {bill.receiptUrl ? (
        <>
          <SectionHeader title={t('participant.receipt')} />
          <Pressable accessibilityRole="imagebutton" accessibilityLabel={t('editor.viewReceipt')} onPress={() => setShowReceipt(true)}>
            <Image source={{ uri: bill.receiptUrl }} style={{ width: '100%', height: 180, borderRadius: 12 }} contentFit="cover" />
          </Pressable>
        </>
      ) : null}

      <SectionHeader title={t('detail.info')} />
      <Card>
        {bill.merchant ? <Row label={bill.merchant}>{null}</Row> : null}
        <Row label={formatDate(bill.occurredAt, locale, true)}>{null}</Row>
        {bill.circle ? <Row label={`${bill.circle.emoji ? `${bill.circle.emoji} ` : ''}${bill.circle.name}`}>{null}</Row> : null}
        <Row label={t('detail.createdBy', { name: bill.creator.displayName })}>{null}</Row>
        {payerNames ? <Row label={t('detail.paidBy', { names: payerNames })}>{null}</Row> : null}
        <Divider />
        <Row label={t('row.total')} strong>
          <Amount value={bill.totalMinor} variant="bodyStrong" testID="bill-detail-total" />
        </Row>
      </Card>

      <SectionHeader title={t('detail.participants')} />
      <Card padded={false}>
        {bill.participants.map((p, i) => {
          const share = bill.split.shares.find((s) => s.participantId === p.id);
          const debt = bill.obligations.find((o) => o.debtorParticipantId === p.id && o.status !== 'cancelled');
          return (
            <View key={p.id}>
              {i > 0 ? <Divider inset={64} /> : null}
              <ListItem
                title={p.displayName}
                subtitle={debt ? t(`obligation.${debt.status}`) : bill.payers.some((x) => x.participantId === p.id) ? t('roles.payer') : undefined}
                left={<Avatar name={p.displayName} uri={p.avatarUrl} size={36} />}
                right={<Amount value={share?.totalMinor ?? 0} variant="bodyStrong" />}
                onPress={share ? () => setWhy(p.id) : undefined}
                accessibilityHint={t('summary.why')}
                testID={`bill-participant-row-${i}`}
              />
            </View>
          );
        })}
      </Card>
      <BillLifecyclePanel bill={bill} />
      {bill.me.isCreator ? (
        <Button label={t('payer.edit')} icon="create-outline" variant="secondary" onPress={() => router.push(`/bills/${bill.id}/edit`)} testID="bill-edit" />
      ) : null}

      <ShareBreakdownSheet share={whyShare} name={participantName(bill, why)} onClose={() => setWhy(null)} />
      {bill.receiptUrl ? (
        <Sheet visible={showReceipt} onClose={() => setShowReceipt(false)} title={t('participant.receipt')}>
          <Image source={{ uri: bill.receiptUrl }} style={{ width: '100%', aspectRatio: 0.6 }} contentFit="contain" />
        </Sheet>
      ) : null}
    </Screen>
  );
}
