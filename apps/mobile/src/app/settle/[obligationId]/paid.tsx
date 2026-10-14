// "Tandai sudah bayar" (F4): method, destination (masked), source account,
// optional fee, and an optional proof screenshot whose OCR (POST
// /v1/ocr/text) pre-fills the time and reference. Status stays "Menunggu
// konfirmasi" until the payer confirms.
import { parseTransferProof } from '@finly/domain';
import type { ObligationDetail, SettlementMethod } from '@finly/validation';
import { useT } from '@finly/i18n/react';
import { useQueryClient } from '@tanstack/react-query';
import { router, useLocalSearchParams } from 'expo-router';
import { useRef, useState } from 'react';
import { Image, View } from 'react-native';

import { pickAndUpload } from '@/features/payment-methods/api';
import { Chips, Notice } from '@/features/payment-methods/components';
import { applyDetail, settleApi, useObligation } from '@/features/settlement/api';
import { formatWhen } from '@/features/settlement/parts';
import { isApiError, newIdempotencyKey } from '@/lib/api';
import { errorMessage } from '@/lib/errors';
import { formatMoney } from '@/lib/money';
import { useAuthStore } from '@/stores/auth';
import { AmountInput, Button, Card, QueryState, Screen, SegmentedControl, Text, TextField, toast, useTheme } from '@/ui';

const METHODS: SettlementMethod[] = ['bank_transfer', 'ewallet', 'qris', 'cash', 'other'];

function defaultMethod(ob: ObligationDetail): SettlementMethod {
  const first = ob.methods[0]?.kind;
  if (first === 'ewallet') return 'ewallet';
  if (first === 'qris_image') return 'qris';
  return 'bank_transfer';
}

function subtypeFor(method: SettlementMethod): string {
  if (method === 'cash') return 'cash';
  if (method === 'ewallet' || method === 'qris') return 'ewallet';
  return 'bank';
}

function MarkPaidForm({ ob }: { ob: ObligationDetail }) {
  const { t, locale } = useT('settlement');
  const { spacing } = useTheme();
  const queryClient = useQueryClient();
  const timezone = useAuthStore((s) => s.user?.timezone ?? 'Asia/Jakarta');
  // One key per attempt: reused after a network failure, renewed after an API error (the API replays stored 4xx answers).
  const [idempotencyKey, setIdempotencyKey] = useState(() => newIdempotencyKey());
  const [method, setMethod] = useState<SettlementMethod>(defaultMethod(ob));
  const [paymentMethodId, setPaymentMethodId] = useState<string | null>(ob.methods[0]?.id ?? null);
  const [sourceAccountId, setSourceAccountId] = useState<string | null>(
    ob.myAccounts.find((a) => a.subtype === subtypeFor(defaultMethod(ob)))?.id ?? ob.myAccounts[0]?.id ?? null,
  );
  const [fee, setFee] = useState<number | null>(null);
  const [reference, setReference] = useState('');
  const [note, setNote] = useState('');
  const [proof, setProof] = useState<{ fileId: string; previewUri: string } | null>(null);
  const [reading, setReading] = useState(false);
  const [proofResult, setProofResult] = useState<'read' | 'unread' | null>(null);
  const [proofAmount, setProofAmount] = useState<number | null>(null);
  const [proofTime, setProofTime] = useState<string | null>(null);
  const [timeChoice, setTimeChoice] = useState<'now' | 'proof'>('now');
  const [saving, setSaving] = useState(false);
  // The latest proof upload: "Tandai sudah bayar" waits for it, so a quick tap never drops the proof.
  const proofUpload = useRef<ReturnType<typeof pickAndUpload> | null>(null);

  const chooseMethod = (m: SettlementMethod) => {
    setMethod(m);
    const account = ob.myAccounts.find((a) => a.subtype === subtypeFor(m));
    if (account) setSourceAccountId(account.id);
    if (m === 'cash') setPaymentMethodId(null);
  };

  const pickProof = async () => {
    try {
      // Busy from the moment a photo is chosen: the upload and the OCR both take a while.
      const pending = pickAndUpload('proof', () => setReading(true));
      proofUpload.current = pending;
      const uploaded = await pending;
      if (!uploaded) return;
      setProof({ fileId: uploaded.fileId, previewUri: uploaded.previewUri });
      setReading(true);
      const ocr = await settleApi.ocr(uploaded.asset);
      const parsed = ocr ? parseTransferProof(ocr.fullText, { expectedMinor: ob.amountMinor, timeZone: timezone }) : null;
      if (parsed && (parsed.amountMinor !== null || parsed.occurredAt || parsed.reference)) {
        setProofResult('read');
        setProofAmount(parsed.amountMinor);
        if (parsed.reference) setReference(parsed.reference);
        if (parsed.occurredAt && Date.parse(parsed.occurredAt) <= Date.now() + 60_000) {
          setProofTime(parsed.occurredAt);
          setTimeChoice('proof');
        }
      } else {
        setProofResult('unread');
      }
    } catch (e) {
      toast.error(errorMessage(e, t));
    } finally {
      setReading(false);
    }
  };

  const submit = async () => {
    setSaving(true);
    try {
      const uploaded = await proofUpload.current?.catch(() => null);
      const proofFileId = uploaded?.fileId ?? proof?.fileId;
      const detail = await settleApi.markPaid(
        ob.id,
        {
          method,
          ...(paymentMethodId && method !== 'cash' ? { paymentMethodId } : {}),
          ...(sourceAccountId ? { sourceAccountId } : {}),
          ...(fee ? { feeMinor: fee } : {}),
          ...(timeChoice === 'proof' && proofTime ? { occurredAt: proofTime } : {}),
          ...(reference.trim() ? { reference: reference.trim() } : {}),
          ...(note.trim() ? { note: note.trim() } : {}),
          ...(proofFileId ? { proofFileId } : {}),
        },
        idempotencyKey,
      );
      applyDetail(queryClient, detail);
      toast.success(t('paid.submitted'));
      // Back to the settle screen underneath (a replace would stack a second one).
      if (router.canGoBack()) router.back();
      else router.replace(`/settle/${ob.id}`);
    } catch (e) {
      if (isApiError(e)) setIdempotencyKey(newIdempotencyKey());
      toast.error(errorMessage(e, t));
    } finally {
      setSaving(false);
    }
  };

  return (
    <View style={{ gap: spacing.md }} testID="mark-paid-form">
      <Card>
        <View style={{ gap: spacing.xs }}>
          <Text variant="label" color="textMuted">
            {t('paid.amount')}
          </Text>
          <Text variant="heading" testID="mark-paid-amount">
            {formatMoney(ob.amountMinor, ob.currency)}
          </Text>
          <Text variant="caption" color="textMuted">
            {t('settle.payHeadline', { amount: formatMoney(ob.amountMinor, ob.currency), name: ob.creditor.displayName })}
          </Text>
        </View>
      </Card>

      <Text variant="label" color="textMuted">
        {t('paid.method')}
      </Text>
      <Chips options={METHODS.map((m) => ({ value: m, label: t(`methods.${m}`) }))} value={method} onChange={chooseMethod} testIDPrefix="mark-paid-method" />

      {method !== 'cash' && ob.methods.length > 0 ? (
        <>
          <Text variant="label" color="textMuted">
            {t('paid.to')}
          </Text>
          <Chips options={ob.methods.map((m) => ({ value: m.id, label: m.masked }))} value={paymentMethodId} onChange={setPaymentMethodId} testIDPrefix="mark-paid-to" />
        </>
      ) : null}

      <Text variant="label" color="textMuted">
        {t('paid.from')}
      </Text>
      {ob.myAccounts.length > 0 ? (
        <Chips options={ob.myAccounts.map((a) => ({ value: a.id, label: a.name, testID: `mark-paid-from-${a.subtype}` }))} value={sourceAccountId} onChange={setSourceAccountId} />
      ) : (
        <Text variant="caption" color="textMuted">
          {t('paid.fromNone')}
        </Text>
      )}

      <Card>
        <View style={{ gap: spacing.md }}>
          <Text variant="label" color="textMuted">
            {t('paid.proof')}
          </Text>
          {proof ? <Image source={{ uri: proof.previewUri }} style={{ width: '100%', height: 220 }} resizeMode="contain" accessibilityLabel={t('paid.proof')} /> : null}
          <Button
            label={reading ? t('paid.proofReading') : proof ? t('paid.proofChange') : t('paid.proofPick')}
            icon="image-outline"
            variant="secondary"
            loading={reading}
            onPress={() => void pickProof()}
            testID="mark-paid-proof"
          />
          {proofResult === 'read' ? (
            <Text variant="caption" color="positive" testID="mark-paid-proof-read">
              {t('paid.proofRead')}
            </Text>
          ) : null}
          {proofResult === 'unread' ? (
            <Text variant="caption" color="textMuted">
              {t('paid.proofUnread')}
            </Text>
          ) : null}
          {proofAmount !== null && proofAmount !== ob.amountMinor ? (
            <Notice
              tone="warning"
              icon="alert-circle-outline"
              body={t('paid.proofAmountDiffers', { found: formatMoney(proofAmount, ob.currency), expected: formatMoney(ob.amountMinor, ob.currency) })}
              testID="mark-paid-amount-differs"
            />
          ) : null}
        </View>
      </Card>

      {proofTime ? (
        <>
          <Text variant="label" color="textMuted">
            {t('paid.time')}
          </Text>
          <SegmentedControl
            accessibilityLabel={t('paid.time')}
            options={[
              { value: 'now', label: t('paid.timeNow') },
              { value: 'proof', label: t('paid.timeFromProof', { date: formatWhen(proofTime, locale) }) },
            ]}
            value={timeChoice}
            onChange={setTimeChoice}
          />
        </>
      ) : null}

      {method !== 'cash' ? <AmountInput label={t('paid.fee')} value={fee} onChange={setFee} currency={ob.currency} keypad={false} testID="mark-paid-fee" /> : null}
      <TextField label={t('paid.reference')} value={reference} onChangeText={setReference} maxLength={64} autoCapitalize="characters" testID="mark-paid-reference" />
      <TextField label={t('paid.note')} value={note} onChangeText={setNote} maxLength={280} testID="mark-paid-note" />
      <Button label={t('paid.submit')} icon="checkmark-done-outline" onPress={() => void submit()} loading={saving} disabled={reading} testID="mark-paid-submit" />
    </View>
  );
}

export default function MarkPaidScreen() {
  const { t } = useT('settlement');
  const { obligationId } = useLocalSearchParams<{ obligationId: string }>();
  const ob = useObligation(obligationId);
  return (
    <Screen back={obligationId ? `/settle/${obligationId}` : '/patungan'} title={t('paid.title')} testID="mark-paid-screen">
      <QueryState query={ob}>
        {(data) =>
          data.actions.markPaid ? (
            <MarkPaidForm ob={data} />
          ) : (
            <Notice tone="info" icon="information-circle-outline" body={t(`status.${data.status}`)} testID="mark-paid-unavailable" />
          )
        }
      </QueryState>
    </Screen>
  );
}
