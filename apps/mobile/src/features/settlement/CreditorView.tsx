// "Kamu yang bayar", one person's row (F4 payer actions): Konfirmasi diterima,
// Terima tunai, Traktir, Ingatkan (12 hours, quiet hours), Ubah bagian, the
// marked payment with its proof, corrections, and the auto-match banner.
import type { ObligationDetail } from '@finly/validation';
import { useT } from '@finly/i18n/react';
import { useQueryClient } from '@tanstack/react-query';
import { router } from 'expo-router';
import { useState } from 'react';
import { View } from 'react-native';

import { methodTitle, Notice } from '@/features/payment-methods/components';
import { QrisViewer } from '@/features/payment-methods/QrisViewer';
import { ShareDetailsSheet } from '@/features/payment-methods/ShareDetailsSheet';
import { isApiError } from '@/lib/api';
import { errorMessage } from '@/lib/errors';
import { formatMoney } from '@/lib/money';
import { Button, Card, confirm, SectionHeader, Text, toast, useTheme } from '@/ui';

import { applyDetail, settleApi, settleKeys } from './api';
import { AccountSheet, formatWhen, History, methodLabel, ShareBreakdown } from './parts';

type Receive = { kind: 'confirm'; captureCandidateId?: string; preferSubtype: string } | { kind: 'cash' };

export function CreditorView({ ob }: { ob: ObligationDetail }) {
  const { t, locale } = useT('settlement');
  const { spacing } = useTheme();
  const queryClient = useQueryClient();
  const [receive, setReceive] = useState<Receive | null>(null);
  const [busy, setBusy] = useState<string | null>(null);
  const [proof, setProof] = useState<string | null>(null);
  const [shareOpen, setShareOpen] = useState(false);
  const name = ob.debtor.displayName;
  const amount = formatMoney(ob.amountMinor, ob.currency);
  const marked = [...ob.settlements].reverse().find((s) => s.status === 'marked');
  const lastConfirm = [...ob.settlements].reverse().find((s) => s.status === 'confirmed');

  const run = async (key: string, action: () => Promise<ObligationDetail>, success?: string) => {
    setBusy(key);
    try {
      applyDetail(queryClient, await action());
      if (success) toast.success(success);
      return true;
    } catch (e) {
      toast.error(errorMessage(e, t));
      if (isApiError(e, 'obligation_status_conflict')) void queryClient.invalidateQueries({ queryKey: settleKeys.one(ob.id) });
      return false;
    } finally {
      setBusy(null);
    }
  };

  const nudge = async () => {
    setBusy('nudge');
    try {
      await settleApi.nudge(ob.id);
      toast.success(t('settle.nudgeSent', { name }));
      await queryClient.invalidateQueries({ queryKey: settleKeys.one(ob.id) });
    } catch (e) {
      toast.error(errorMessage(e, t));
    } finally {
      setBusy(null);
    }
  };

  const traktir = async () => {
    const ok = await confirm({ title: t('settle.traktirConfirm', { name }), body: t('settle.traktirBody', { amount }), confirmLabel: t('settle.traktir') });
    if (ok) await run('traktir', () => settleApi.traktir(ob.id), t('settle.done'));
  };
  const rejectMark = async () => {
    const ok = await confirm({ title: t('settle.rejectConfirm'), body: t('settle.rejectBody', { name }), confirmLabel: t('settle.rejectMark'), destructive: true });
    if (ok) await run('reject', () => settleApi.rejectMark(ob.id), t('settle.done'));
  };
  const rejectDispute = async () => {
    const ok = await confirm({ title: t('settle.rejectDisputeConfirm', { name }), body: t('settle.rejectDisputeBody'), confirmLabel: t('settle.rejectDispute') });
    if (ok) await run('rejectDispute', () => settleApi.rejectDispute(ob.id), t('settle.done'));
  };

  const match = ob.matchSuggestion;
  // Guests and bills outside a circle never see my methods: I can send my details myself.
  const canShareDetails = (ob.status === 'open' || ob.status === 'disputed') && (ob.debtor.isGuest || !ob.bill?.circleId || ob.methods.length === 0);
  const openDisputes = ob.disputes.filter((d) => d.status === 'open');

  return (
    <View style={{ gap: spacing.md }}>
      {match ? (
        <Notice
          tone="info"
          icon="flash-outline"
          body={t('settle.matchBanner', { name, amount: formatMoney(match.amountMinor, ob.currency), account: match.accountName ?? t('settle.matchAccountFallback') })}
          testID="settle-match-banner"
        >
          <Button
            label={t('settle.matchConfirm')}
            size="sm"
            loading={busy === 'match'}
            onPress={() => void run('match', () => settleApi.confirm(ob.id, { captureCandidateId: match.captureCandidateId }), t('settle.done'))}
            testID="settle-match-confirm"
          />
        </Notice>
      ) : null}

      {ob.status === 'marked_paid' && marked ? (
        <Card testID="settle-marked">
          <View style={{ gap: spacing.sm }}>
            <Text variant="bodyStrong">{t('settle.markedTitle', { name })}</Text>
            <Text variant="caption" color="textMuted">
              {t('settle.markedMeta', { method: methodLabel(marked.method, t), date: formatWhen(marked.occurredAt, locale) })}
            </Text>
            {marked.destination?.providerName || marked.destination?.last4 ? (
              <Text variant="caption">{t('settle.markedTo', { destination: [marked.destination.providerName, marked.destination.last4 ? `•••• ${marked.destination.last4}` : null].filter(Boolean).join(' ') })}</Text>
            ) : null}
            {marked.reference ? <Text variant="caption">{t('settle.markedRef', { reference: marked.reference })}</Text> : null}
            {marked.feeMinor > 0 ? <Text variant="caption">{t('settle.markedFee', { amount: formatMoney(marked.feeMinor, ob.currency) })}</Text> : null}
            {marked.note ? <Text variant="caption">“{marked.note}”</Text> : null}
            {marked.proofUrl ? <Button label={t('settle.proof')} icon="image-outline" variant="ghost" size="sm" onPress={() => setProof(marked.proofUrl)} testID="settle-proof" /> : null}
            <View style={{ flexDirection: 'row', gap: spacing.sm }}>
              <Button
                label={t('settle.confirm')}
                icon="checkmark-circle-outline"
                style={{ flex: 1 }}
                onPress={() => setReceive({ kind: 'confirm', preferSubtype: marked.method === 'ewallet' ? 'ewallet' : marked.method === 'cash' ? 'cash' : 'bank' })}
                testID="settle-confirm"
              />
              <Button label={t('settle.rejectMark')} variant="secondary" loading={busy === 'reject'} onPress={() => void rejectMark()} testID="settle-reject-mark" />
            </View>
          </View>
        </Card>
      ) : null}

      {openDisputes.map((d) => (
        <Notice key={d.id} tone="warning" icon="chatbubble-ellipses-outline" title={t('settle.disputeTitle', { name })} body={`${d.itemName ? `${t('settle.disputeItem', { item: d.itemName })}\n` : ''}${d.comment}`} testID="settle-dispute-card" />
      ))}

      {ob.status === 'confirmed' ? (
        <Notice tone="positive" icon="checkmark-circle" title={t('settle.paidTitle')} body={t('settle.paidBody', { date: lastConfirm?.confirmedAt ? formatWhen(lastConfirm.confirmedAt, locale) : '' })} testID="settle-paid" />
      ) : null}
      {ob.status === 'forgiven' ? <Notice tone="positive" icon="gift-outline" title={t('settle.forgivenTitle')} body={t('settle.forgivenCreditor', { name })} testID="settle-forgiven" /> : null}
      {ob.status === 'cancelled' ? <Notice tone="info" icon="close-circle-outline" body={t('settle.cancelledBody')} /> : null}

      {ob.actions.confirm && ob.status === 'open' ? (
        <Button label={t('settle.confirm')} icon="checkmark-circle-outline" onPress={() => setReceive({ kind: 'confirm', preferSubtype: 'bank' })} testID="settle-confirm" />
      ) : null}
      {ob.actions.cash ? <Button label={t('settle.cash')} icon="cash-outline" variant="secondary" onPress={() => setReceive({ kind: 'cash' })} testID="settle-cash" /> : null}
      {ob.actions.traktir ? <Button label={t('settle.traktir')} icon="gift-outline" variant="secondary" loading={busy === 'traktir'} onPress={() => void traktir()} testID="settle-traktir" /> : null}
      {ob.status === 'open' || ob.status === 'disputed' ? (
        ob.debtor.isGuest ? (
          <Text variant="caption" color="textMuted">
            {t('settle.guestNoNudge')}
          </Text>
        ) : (
          <View style={{ gap: spacing.xs }}>
            <Button label={t('settle.nudge')} icon="notifications-outline" variant="secondary" disabled={!ob.actions.nudge} loading={busy === 'nudge'} onPress={() => void nudge()} testID="settle-nudge" />
            {ob.nextNudgeAt ? (
              <Text variant="small" color="textMuted" align="center" testID="settle-nudge-next">
                {t('settle.nudgeNext', { date: formatWhen(ob.nextNudgeAt, locale) })}
              </Text>
            ) : null}
          </View>
        )
      ) : null}
      {canShareDetails ? <Button label={t('share.button')} icon="share-outline" variant="secondary" onPress={() => setShareOpen(true)} testID="settle-share-details" /> : null}
      {ob.actions.rejectDispute ? <Button label={t('settle.rejectDispute')} variant="ghost" loading={busy === 'rejectDispute'} onPress={() => void rejectDispute()} testID="settle-reject-dispute" /> : null}
      {ob.actions.edit && ob.bill ? (
        <Button label={t('settle.editShare')} icon="create-outline" variant="ghost" onPress={() => router.push(`/bills/${ob.bill?.id ?? ''}/edit`)} testID="settle-edit-share" />
      ) : null}

      {ob.methods.length > 0 ? (
        <>
          <SectionHeader title={t('settle.methodsTitle')} />
          <Card>
            <View style={{ gap: spacing.xs }}>
              {ob.methods.map((m) => (
                <Text key={m.id} variant="caption">
                  {methodTitle(m)} {m.label ? `· ${m.masked}` : ''}
                </Text>
              ))}
            </View>
          </Card>
        </>
      ) : null}

      <ShareBreakdown ob={ob} />
      {ob.bill ? <Button label={t('settle.openBill')} variant="ghost" size="sm" onPress={() => router.push(`/bills/${ob.bill?.id ?? ''}`)} testID="settle-open-bill" /> : null}
      <History ob={ob} />

      <QrisViewer url={proof} title={t('settle.proof')} onClose={() => setProof(null)} />
      <ShareDetailsSheet
        visible={shareOpen}
        onClose={() => setShareOpen(false)}
        context={`obligation:${ob.id}`}
        intro={t('share.intro', { name, amount, title: ob.bill?.title ?? '' })}
      />

      <AccountSheet
        visible={receive !== null}
        title={receive?.kind === 'cash' ? t('settle.receiveCashTitle') : t('settle.receiveTitle')}
        hint={t('settle.receiveHint')}
        accounts={ob.myAccounts}
        preferSubtype={receive?.kind === 'cash' ? 'cash' : receive?.preferSubtype}
        confirmLabel={receive?.kind === 'cash' ? t('settle.cash') : t('settle.confirm')}
        onClose={() => setReceive(null)}
        onSubmit={async (accountId) => {
          if (!receive) return;
          const ok =
            receive.kind === 'cash'
              ? await run('cash', () => settleApi.cash(ob.id, accountId), t('settle.done'))
              : await run('confirm', () => settleApi.confirm(ob.id, accountId ? { receivingAccountId: accountId } : {}), t('settle.done'));
          if (ok) setReceive(null);
        }}
        testID="settle-receive-sheet"
      />
    </View>
  );
}
