// Screenshot or text capture (F1 share/upload channel; iOS and web): an image
// goes to POST /v1/ocr/text, the text is checked by the user, parsed on the
// device with @finly/parsers (capture-core's pipeline) and sent to the Review
// Inbox. Unreadable text gets a quick-fill form. OCR output is untrusted: the
// user sees and edits it, and the server re-validates every candidate.
import { useT } from '@finly/i18n/react';
import type { CaptureBatchResult, CaptureCandidateInputRaw, CaptureChannel, Direction, OcrTextResult } from '@finly/validation';
import * as ImagePicker from 'expo-image-picker';
import { router } from 'expo-router';
import { useState } from 'react';
import { Platform, View } from 'react-native';

import { useCaptureChannels } from '@/features/capture/api';
import { prepareCapture, submitCandidates, useCaptureRegistry, type Prepared } from '@/features/capture/pipeline';
import { Chip } from '@/features/money/components/Visuals';
import { imageForm } from '@/features/payment-methods/api';
import { api, newIdempotencyKey } from '@/lib/api';
import { errorMessage } from '@/lib/errors';
import { useAuthStore } from '@/stores/auth';
import { Amount, AmountInput, Badge, Button, Card, Screen, SegmentedControl, Text, TextField, toast, useTheme } from '@/ui';

const IMAGE_CHANNEL: CaptureChannel = Platform.OS === 'android' ? 'android_share' : Platform.OS === 'ios' ? 'ios_share' : 'web_upload';

type SendResult = CaptureBatchResult['results'][number] | 'queued';

export default function ScreenshotCaptureScreen() {
  const { t } = useT('capture-setup');
  const { spacing } = useTheme();
  const tz = useAuthStore((s) => s.user?.timezone);
  const registry = useCaptureRegistry();
  const channels = useCaptureChannels();
  const [text, setText] = useState('');
  const [fromImage, setFromImage] = useState(false);
  const [sourceCode, setSourceCode] = useState<string | null>(null);
  const [reading, setReading] = useState(false);
  const [prepared, setPrepared] = useState<Prepared | null>(null);
  const [amount, setAmount] = useState<number | null>(null);
  const [direction, setDirection] = useState<Direction>('out');
  const [description, setDescription] = useState('');
  const [sending, setSending] = useState(false);
  const [sent, setSent] = useState<SendResult | null>(null);

  const sources = (registry.data?.sources ?? []).filter((s) => s.enabled && (s.verified || s.isDemo));
  const paused = new Set((channels.data?.channels ?? []).filter((c) => c.paused).map((c) => c.channel));
  const channel: CaptureChannel = fromImage ? IMAGE_CHANNEL : 'paste';

  const reset = () => {
    setPrepared(null);
    setSent(null);
  };

  const pickImage = async () => {
    const result = await ImagePicker.launchImageLibraryAsync({ mediaTypes: ['images'], quality: 0.9 });
    const asset = result.canceled ? undefined : result.assets[0];
    if (!asset) return;
    setReading(true);
    reset();
    try {
      const ocr = await api.post<OcrTextResult>('/v1/ocr/text', await imageForm(asset, 'image'));
      if (!ocr.fullText.trim()) {
        toast.error(t('shot.ocrFailed'));
        return;
      }
      setText(ocr.fullText.slice(0, 4000));
      setFromImage(true);
    } catch (error) {
      toast.error(errorMessage(error));
    } finally {
      setReading(false);
    }
  };

  const check = () => {
    if (!registry.data || !text.trim()) return;
    setSent(null);
    const result = prepareCapture({ text, channel, sourceCode, receivedAt: new Date().toISOString(), timeZone: tz }, registry.data, paused);
    setPrepared(result);
    if (result.candidate) {
      setAmount(null);
      setDescription('');
    }
  };

  const quickCandidate = (): CaptureCandidateInputRaw | null => {
    if (!amount || amount <= 0) return null;
    return {
      clientId: newIdempotencyKey(),
      channel,
      sourceCode,
      receivedAt: new Date().toISOString(),
      direction,
      amountMinor: amount,
      currency: 'IDR',
      merchant: description.trim() || null,
      confidence: { amount: 1, direction: 1 },
      parserId: 'quick_fill',
      parserVersion: '1',
      rawText: text.slice(0, 4000),
    };
  };

  const send = async () => {
    const candidate = prepared?.candidate ?? quickCandidate();
    if (!candidate) return;
    setSending(true);
    try {
      const results = await submitCandidates([candidate]);
      const first: SendResult | null = results === 'queued' ? 'queued' : (results[0] ?? null);
      setSent(first);
      if (first === 'queued') toast.show(t('shot.queued'));
      else if (first?.status === 'created' || first?.status === 'merged') toast.success(t('shot.sent'));
      else if (first?.status === 'duplicate') toast.show(t('shot.duplicate'));
      else if (first) toast.error(t('shot.rejected', { reason: first.reason ?? '' }));
    } catch (error) {
      toast.error(errorMessage(error));
    } finally {
      setSending(false);
    }
  };

  const parsed = prepared?.outcome.status === 'parsed' ? prepared.outcome.parsed : null;
  const canSend = Boolean(prepared?.candidate) || Boolean(prepared && !prepared.candidate && amount && amount > 0);

  return (
    <Screen title={t('shot.title')} back="/capture/setup" testID="screenshot-capture-screen">
      <Text variant="body" color="textMuted">
        {t('shot.intro')}
      </Text>
      <Button label={reading ? t('shot.reading') : t('shot.pick')} icon="image-outline" loading={reading} onPress={() => void pickImage()} testID="shot-pick" />

      <Card title={t('shot.pasteTitle')}>
        <TextField
          label={t('shot.textLabel')}
          hint={t('shot.textHint')}
          value={text}
          onChangeText={(v) => {
            setText(v);
            reset();
          }}
          multiline
          numberOfLines={6}
          maxLength={4000}
          testID="shot-text"
        />
        <Text variant="label">{t('shot.source')}</Text>
        <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: spacing.sm }}>
          <Chip label={t('shot.sourceAny')} selected={sourceCode === null} onPress={() => setSourceCode(null)} testID="shot-source-any" />
          {sources.map((s) => (
            <Chip key={s.code} label={s.name} selected={sourceCode === s.code} onPress={() => setSourceCode(s.code)} testID={`shot-source-${s.code}`} />
          ))}
        </View>
        <Button label={t('shot.check')} variant="secondary" onPress={check} disabled={!text.trim() || !registry.data} testID="shot-check" />
      </Card>

      {prepared ? (
        <Card title={t('shot.resultTitle')} testID="shot-result">
          {parsed ? (
            <View style={{ gap: spacing.xs }}>
              <Badge label={parsed.direction === 'in' ? t('shot.in') : t('shot.out')} tone={parsed.direction === 'in' ? 'positive' : 'neutral'} />
              <Amount value={parsed.amountMinor} variant="heading" testID="shot-amount" />
              {parsed.merchant || parsed.counterpartyName ? <Text variant="body">{parsed.merchant ?? parsed.counterpartyName}</Text> : null}
              {parsed.method === 'heuristic' ? (
                <Text variant="caption" color="warning">
                  {t('shot.lowConfidence')}
                </Text>
              ) : null}
            </View>
          ) : (
            <View style={{ gap: spacing.sm }}>
              <Text variant="caption" color="textMuted">
                {t('shot.unparsed')}
              </Text>
              <SegmentedControl
                options={[
                  { value: 'out', label: t('shot.out') },
                  { value: 'in', label: t('shot.in') },
                ]}
                value={direction}
                onChange={setDirection}
              />
              <AmountInput label={t('shot.amount')} value={amount} onChange={setAmount} keypad={false} testID="shot-quick-amount" />
              <TextField label={t('shot.description')} value={description} onChangeText={setDescription} maxLength={120} testID="shot-quick-description" />
            </View>
          )}
          <Button label={t('shot.send')} icon="send-outline" onPress={() => void send()} loading={sending} disabled={!canSend || Boolean(sent)} testID="shot-send" />
          {sent && sent !== 'queued' && sent.status !== 'rejected' ? (
            <Button label={t('shot.openReview')} variant="ghost" onPress={() => router.push('/review')} testID="shot-open-review" />
          ) : null}
        </Card>
      ) : null}
    </Screen>
  );
}
