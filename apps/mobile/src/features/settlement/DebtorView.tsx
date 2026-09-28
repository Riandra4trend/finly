// "Kamu perlu bayar" (F4 participant view, F5 other methods without Flip): the
// payer's methods shared with the bill's circle, masked until tapped (PIN),
// one-tap copy of the number and the exact amount (digits only), the QRIS
// image full screen, a first-time guide, "Sudah transfer?" on return, mark
// paid, correction, and "Minta info pembayaran" when nothing is shared.
import { QRIS_MAX_TRANSACTION_MINOR } from '@finly/domain';
import type { ObligationDetail, PaymentMethodView, RevealedPaymentMethod } from '@finly/validation';
import { useT } from '@finly/i18n/react';
import { useQueryClient } from '@tanstack/react-query';
import * as Clipboard from 'expo-clipboard';
import { router } from 'expo-router';
import { useEffect, useRef, useState } from 'react';
import { AppState, View } from 'react-native';

import { useSecureScreen } from '@/features/identity/useSecureScreen';
import { StepUpCancelled, useStepUp } from '@/features/identity/useStepUp';
import { pmApi } from '@/features/payment-methods/api';
import { kindIcon, methodTitle, Notice } from '@/features/payment-methods/components';
import { QrisViewer } from '@/features/payment-methods/QrisViewer';
import { isApiError } from '@/lib/api';
import { errorMessage } from '@/lib/errors';
import { formatMoney, toMajorDigits } from '@/lib/money';
import { storage } from '@/lib/storage';
import { Button, Card, Icon, SectionHeader, Sheet, Text, toast, useTheme } from '@/ui';

import { applyDetail, settleApi, settleKeys } from './api';
import { AccountSheet, DisputeSheet, formatWhen, History, ShareBreakdown } from './parts';

const GUIDE_KEY = 'settle.guideSeen';

function MethodCard({
  ob,
  method,
  blocked,
  onCopied,
  onQris,
  index,
}: {
  ob: ObligationDetail;
  method: PaymentMethodView;
  blocked: boolean;
  onCopied: () => void;
  onQris: (url: string, title: string) => void;
  index: number;
}) {
  const { t } = useT('settlement');
  const { spacing } = useTheme();
  const { withStepUp } = useStepUp();
  const [revealed, setRevealed] = useState<RevealedPaymentMethod | null>(null);
  useSecureScreen(revealed !== null);
  const [busy, setBusy] = useState(false);

  const reveal = async () => {
    setBusy(true);
    try {
      const r = await withStepUp((token) => pmApi.reveal(method.id, token, `obligation:${ob.id}`));
      setRevealed(r);
      if (method.kind === 'qris_image' && r.qrisImageUrl) onQris(r.qrisImageUrl, methodTitle(method));
    } catch (e) {
      if (!(e instanceof StepUpCancelled)) toast.error(errorMessage(e, t));
    } finally {
      setBusy(false);
    }
  };
  const copy = async (value: string, message: string) => {
    await Clipboard.setStringAsync(value);
    toast.success(message);
    onCopied();
  };
  const amountDigits = toMajorDigits(ob.amountMinor, ob.currency);
  return (
    <Card testID={`settle-method-${index}`}>
      <View style={{ gap: spacing.sm }}>
        <View style={{ flexDirection: 'row', alignItems: 'center', gap: spacing.md }}>
          <Icon name={kindIcon(method.kind)} color="primary" />
          <View style={{ flex: 1 }}>
            <Text variant="bodyStrong" selectable testID={`settle-method-${index}-number`}>
              {revealed?.accountNumber ?? method.masked}
            </Text>
            <Text variant="caption" color="textMuted">
              {[method.label, (revealed?.holderName ?? method.holderName) ? t('settle.holderName', { name: revealed?.holderName ?? method.holderName }) : null].filter(Boolean).join(' · ')}
            </Text>
          </View>
        </View>
        {blocked ? (
          <Text variant="caption" color="warning">
            {t('settle.changedAckNeeded')}
          </Text>
        ) : method.kind === 'qris_image' ? (
          <Button
            label={t('settle.viewQris')}
            icon="qr-code-outline"
            variant="secondary"
            loading={busy}
            onPress={() => (revealed?.qrisImageUrl ? onQris(revealed.qrisImageUrl, methodTitle(method)) : void reveal())}
            testID={`settle-method-${index}-qris`}
          />
        ) : revealed?.accountNumber ? (
          <View style={{ flexDirection: 'row', gap: spacing.sm }}>
            <Button
              label={t('settle.copyNumber')}
              icon="copy-outline"
              style={{ flex: 1 }}
              onPress={() => void copy(revealed.accountNumber ?? '', t('settle.numberCopied'))}
              testID={`settle-method-${index}-copy-number`}
            />
            <Button
              label={t('settle.copyAmount')}
              icon="cash-outline"
              variant="secondary"
              style={{ flex: 1 }}
              onPress={() => void copy(amountDigits, t('settle.amountCopied', { amount: formatMoney(ob.amountMinor, ob.currency) }))}
              testID={`settle-method-${index}-copy-amount`}
            />
          </View>
        ) : (
          <Button label={t('settle.reveal')} icon="eye-outline" variant="secondary" loading={busy} onPress={() => void reveal()} testID={`settle-method-${index}-reveal`} />
        )}
      </View>
    </Card>
  );
}

export function DebtorView({ ob }: { ob: ObligationDetail }) {
  const { t, locale } = useT('settlement');
  const { spacing } = useTheme();
  const queryClient = useQueryClient();
  const [qris, setQris] = useState<{ url: string; title: string; isReceipt?: boolean } | null>(null);
  const [guideOpen, setGuideOpen] = useState(false);
  const [askOpen, setAskOpen] = useState(false);
  const [disputeOpen, setDisputeOpen] = useState(false);
  const [sourceOpen, setSourceOpen] = useState(false);
  const [busy, setBusy] = useState<string | null>(null);
  const awaitingReturn = useRef(false);
  const creditor = ob.creditor.displayName;

  // First time on a pay sheet with methods: a three-step guide.
  useEffect(() => {
    if (!ob.actions.markPaid || ob.methods.length === 0) return;
    let active = true;
    void storage.get(GUIDE_KEY).then((seen) => {
      if (active && !seen) setGuideOpen(true);
    });
    return () => {
      active = false;
    };
  }, [ob.actions.markPaid, ob.methods.length]);

  // Back from the bank app after copying: "Sudah transfer?"
  useEffect(() => {
    let wentAway = false;
    const sub = AppState.addEventListener('change', (state) => {
      if (!awaitingReturn.current) return;
      if (state !== 'active') wentAway = true;
      else if (wentAway) {
        wentAway = false;
        awaitingReturn.current = false;
        setAskOpen(true);
      }
    });
    return () => sub.remove();
  }, []);

  const closeGuide = () => {
    setGuideOpen(false);
    void storage.set(GUIDE_KEY, '1');
  };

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

  const acknowledge = async (paymentMethodId: string, version: number) => {
    try {
      await pmApi.acknowledge(paymentMethodId, version);
      await queryClient.invalidateQueries({ queryKey: settleKeys.one(ob.id) });
    } catch (e) {
      toast.error(errorMessage(e, t));
    }
  };

  const unacknowledged = ob.changeWarnings.filter((w) => !w.acknowledged);
  const blockedIds = new Set(unacknowledged.map((w) => w.paymentMethodId));
  const lastMark = [...ob.settlements].reverse().find((s) => s.status === 'marked');
  const lastConfirm = [...ob.settlements].reverse().find((s) => s.status === 'confirmed');
  const qrisOverLimit = ob.amountMinor > QRIS_MAX_TRANSACTION_MINOR && ob.methods.some((m) => m.kind === 'qris_image');

  return (
    <View style={{ gap: spacing.md }}>
      {ob.status === 'marked_paid' ? (
        <Notice tone="info" icon="time-outline" title={t('settle.waitingTitle')} body={t('settle.waitingBody', { date: lastMark ? formatWhen(lastMark.occurredAt, locale) : '', name: creditor })} testID="settle-waiting" />
      ) : null}
      {ob.status === 'confirmed' ? (
        <Notice tone="positive" icon="checkmark-circle" title={t('settle.paidTitle')} body={t('settle.paidBody', { date: lastConfirm?.confirmedAt ? formatWhen(lastConfirm.confirmedAt, locale) : '' })} testID="settle-paid" />
      ) : null}
      {ob.status === 'forgiven' ? <Notice tone="positive" icon="gift-outline" title={t('settle.forgivenTitle')} body={t('settle.forgivenDebtor', { name: creditor })} testID="settle-forgiven" /> : null}
      {ob.status === 'cancelled' ? <Notice tone="info" icon="close-circle-outline" body={t('settle.cancelledBody')} /> : null}
      {ob.needsSourceAccount ? (
        <Notice tone="info" icon="wallet-outline" title={t('settle.sourceTitle', { name: creditor })} body={t('settle.sourceBody')} testID="settle-needs-source">
          <Button label={t('settle.sourceSave')} size="sm" onPress={() => setSourceOpen(true)} testID="settle-source-open" />
        </Notice>
      ) : null}
      {ob.status === 'disputed'
        ? ob.disputes
            .filter((d) => d.status === 'open')
            .map((d) => (
              <Notice key={d.id} tone="warning" icon="chatbubble-ellipses-outline" title={t('settle.dispute')} body={`${d.itemName ? `${t('settle.disputeItem', { item: d.itemName })}\n` : ''}${d.comment}`} />
            ))
        : null}

      {unacknowledged.length > 0 ? (
        <Notice
          tone="warning"
          icon="warning-outline"
          title={t('settle.changedTitle')}
          body={t('settle.changedBody', { name: creditor, date: formatWhen(unacknowledged[0]?.changedAt ?? new Date().toISOString(), locale) })}
          testID="settle-changed-warning"
        >
          <Button label={t('settle.changedAck')} size="sm" onPress={() => void Promise.all(unacknowledged.map((w) => acknowledge(w.paymentMethodId, w.version)))} testID="settle-changed-ack" />
        </Notice>
      ) : null}

      {ob.actions.markPaid ? (
        <>
          <SectionHeader title={t('settle.methodsTitle')} />
          {ob.methods.length > 0 ? (
            <>
              <Text variant="caption" color="textMuted">
                {t('settle.methodsHint')}
              </Text>
              {ob.methods.map((m, i) => (
                <MethodCard
                  key={m.id}
                  ob={ob}
                  method={m}
                  index={i}
                  blocked={blockedIds.has(m.id)}
                  onCopied={() => {
                    awaitingReturn.current = true;
                  }}
                  onQris={(url, title) => setQris({ url, title })}
                />
              ))}
              {qrisOverLimit ? <Notice tone="warning" icon="alert-circle-outline" body={t('settle.qrisLimit')} /> : null}
            </>
          ) : (
            <Notice tone="info" icon="information-circle-outline" body={ob.bill?.circleId ? t('settle.noMethods', { name: creditor }) : t('settle.noMethodsNoCircle', { name: creditor })} testID="settle-no-methods">
              {ob.actions.requestPaymentInfo ? (
                <Button
                  label={t('settle.requestInfo')}
                  size="sm"
                  variant="secondary"
                  loading={busy === 'info'}
                  onPress={() => void run('info', () => settleApi.requestPaymentInfo(ob.id), t('settle.requestInfoSent', { name: creditor }))}
                  testID="settle-request-info"
                />
              ) : null}
              {ob.paymentInfoRequestedAt ? (
                <Text variant="small" color="textMuted">
                  {t('settle.requestedAt', { date: formatWhen(ob.paymentInfoRequestedAt, locale) })}
                </Text>
              ) : null}
            </Notice>
          )}
          <Button label={t('settle.markPaid')} icon="checkmark-done-outline" onPress={() => router.push(`/settle/${ob.id}/paid`)} testID="settle-mark-paid" />
        </>
      ) : null}
      {ob.actions.dispute ? <Button label={t('settle.dispute')} icon="chatbubble-outline" variant="secondary" onPress={() => setDisputeOpen(true)} testID="settle-dispute" /> : null}

      <ShareBreakdown ob={ob} />
      {ob.bill ? (
        <View style={{ flexDirection: 'row', gap: spacing.sm }}>
          <Button label={t('settle.openBill')} variant="ghost" size="sm" onPress={() => router.push(`/bills/${ob.bill?.id ?? ''}`)} testID="settle-open-bill" />
          {ob.bill.receiptUrl ? <Button label={t('settle.receipt')} variant="ghost" size="sm" onPress={() => setQris({ url: ob.bill?.receiptUrl ?? '', title: ob.bill?.title ?? '', isReceipt: true })} /> : null}
        </View>
      ) : null}
      <History ob={ob} />

      <QrisViewer url={qris?.url ?? null} title={qris?.title ?? ''} hint={qris && !qris.isReceipt ? t('settle.qrisHint', { amount: formatMoney(ob.amountMinor, ob.currency) }) : undefined} onClose={() => setQris(null)} />

      <Sheet visible={guideOpen} onClose={closeGuide} title={t('settle.guideTitle')} testID="settle-guide" footer={<Button label={t('settle.guideOk')} onPress={closeGuide} fullWidth testID="settle-guide-ok" />}>
        <View style={{ gap: spacing.md }}>
          {[t('settle.guide1'), t('settle.guide2'), t('settle.guide3')].map((step, i) => (
            <View key={step} style={{ flexDirection: 'row', gap: spacing.md, alignItems: 'flex-start' }}>
              <Text variant="bodyStrong" color="primary">
                {i + 1}.
              </Text>
              <Text style={{ flex: 1 }}>{step}</Text>
            </View>
          ))}
        </View>
      </Sheet>

      <Sheet
        visible={askOpen}
        onClose={() => setAskOpen(false)}
        title={t('settle.askTitle')}
        testID="settle-ask"
        footer={
          <View style={{ gap: spacing.sm }}>
            <Button
              label={t('settle.askYes')}
              fullWidth
              onPress={() => {
                setAskOpen(false);
                router.push(`/settle/${ob.id}/paid`);
              }}
              testID="settle-ask-yes"
            />
            <Button label={t('settle.askNo')} variant="ghost" fullWidth onPress={() => setAskOpen(false)} testID="settle-ask-no" />
          </View>
        }
      >
        <Text>{t('settle.askBody', { name: creditor })}</Text>
      </Sheet>

      <DisputeSheet
        ob={ob}
        visible={disputeOpen}
        onClose={() => setDisputeOpen(false)}
        onSubmit={async (itemId, comment) => {
          const ok = await run('dispute', () => settleApi.dispute(ob.id, { ...(itemId ? { itemId } : {}), comment }), t('disputeSheet.sent'));
          if (ok) setDisputeOpen(false);
        }}
      />

      <AccountSheet
        visible={sourceOpen}
        title={t('settle.sourceTitle', { name: creditor })}
        hint={t('settle.sourceBody')}
        accounts={ob.myAccounts}
        preferSubtype={lastConfirm?.method === 'cash' ? 'cash' : 'bank'}
        confirmLabel={t('settle.sourceSave')}
        onClose={() => setSourceOpen(false)}
        onSubmit={async (accountId) => {
          const ok = await run('source', () => settleApi.acknowledgePayment(ob.id, accountId), t('settle.sourceSaved'));
          if (ok) setSourceOpen(false);
        }}
        testID="settle-source-sheet"
      />
    </View>
  );
}
