// Developer tool "Simulasikan notifikasi" (dev builds and web only): runs a
// text through the same on-device pipeline as the Android listener (registry,
// allowlist, templates, heuristic), then uploads it to the Review Inbox, so
// the whole capture flow is testable on the web. DEMO formats are synthetic.
import { DEMO_FIXTURES, renderDemoText } from '@finly/parsers';
import { useT } from '@finly/i18n/react';
import type { CaptureBatchResult, CaptureCandidateInputRaw, CaptureChannel, Direction } from '@finly/validation';
import { Redirect, router } from 'expo-router';
import { useState } from 'react';
import { Platform, View } from 'react-native';

import { useCaptureChannels } from '@/features/capture/api';
import { getCaptureRegistry, prepareCapture, submitCandidates, useCaptureRegistry, type Prepared } from '@/features/capture/pipeline';
import { Chip } from '@/features/money/components/Visuals';
import { formatDateTime } from '@/features/money/format';
import { newIdempotencyKey } from '@/lib/api';
import { errorMessage } from '@/lib/errors';
import { formatMoney } from '@/lib/money';
import { useAuthStore } from '@/stores/auth';
import { AmountInput, Badge, Button, Card, Screen, SectionHeader, SegmentedControl, Text, TextField, toast, useTheme } from '@/ui';

const ALLOWED = __DEV__ || Platform.OS === 'web';
const CHANNELS: CaptureChannel[] = ['android_notification', 'email', 'paste'];

function SimulateScreen() {
  const { t, locale } = useT('capture');
  const { spacing } = useTheme();
  const tz = useAuthStore((s) => s.user?.timezone);
  const registry = useCaptureRegistry();
  const channels = useCaptureChannels();
  const [text, setText] = useState('');
  const [title, setTitle] = useState('');
  const [sourceCode, setSourceCode] = useState<string | null>(null);
  const [channel, setChannel] = useState<CaptureChannel>('android_notification');
  const [prepared, setPrepared] = useState<Prepared | null>(null);
  const [sent, setSent] = useState<CaptureBatchResult['results'][number] | null>(null);
  const [busy, setBusy] = useState(false);
  const [quickAmount, setQuickAmount] = useState<number | null>(null);
  const [quickDirection, setQuickDirection] = useState<Direction>('out');

  const sources = (registry.data?.sources ?? []).filter((s) => s.enabled && (s.isDemo || s.androidPackages.length > 0));
  const source = sources.find((s) => s.code === sourceCode) ?? null;
  const paused = new Set((channels.data?.channels ?? []).filter((c) => c.paused).map((c) => c.channel));

  const reset = () => {
    setPrepared(null);
    setSent(null);
  };

  const input = () => ({
    text,
    title: title || null,
    channel,
    sourceCode,
    // The listener reports the posting app's package: use the source's first verified one.
    packageName: channel === 'android_notification' && source && !source.isDemo ? (source.androidPackages[0] ?? null) : null,
    receivedAt: new Date().toISOString(),
    timeZone: tz ?? null,
  });

  const parse = async (): Promise<Prepared> => {
    const release = registry.data ?? (await getCaptureRegistry());
    const result = prepareCapture(input(), release, paused);
    setPrepared(result);
    setSent(null);
    return result;
  };

  const send = async () => {
    setBusy(true);
    try {
      const result = prepared ?? (await parse());
      let candidate: CaptureCandidateInputRaw | null = result.candidate;
      if (!candidate && result.outcome.status === 'unparsed' && quickAmount) {
        const i = input();
        candidate = {
          clientId: newIdempotencyKey(),
          channel,
          sourceCode: result.outcome.source?.code ?? sourceCode,
          sourcePackage: i.packageName,
          receivedAt: i.receivedAt,
          direction: quickDirection,
          amountMinor: quickAmount,
          currency: 'IDR',
          confidence: { amount: 1, direction: 1, overall: 1 },
          parserId: 'quick_fill',
          parserVersion: '1',
          rawText: text.slice(0, 4000),
        };
      }
      if (!candidate) return;
      const results = await submitCandidates([candidate]);
      if (results === 'queued') {
        toast.show(t('simulate.queued'));
        return;
      }
      const first = results[0] ?? null;
      setSent(first);
      // A new capture needs a new client id; parse again before the next send.
      setPrepared(null);
      if (first) {
        const message = t(`simulate.status.${first.status}`, { reason: first.reason ?? '' });
        if (first.status === 'rejected') toast.error(message);
        else toast.success(message, { action: { label: t('simulate.openInbox'), onPress: () => router.push('/review') } });
      }
    } catch (error) {
      toast.error(errorMessage(error, t));
    } finally {
      setBusy(false);
    }
  };

  const outcome = prepared?.outcome;
  const parsed = outcome?.status === 'parsed' ? outcome.parsed : null;
  const rows: [string, string | null][] = parsed
    ? [
        [t('simulate.fields.direction'), parsed.direction === 'in' ? t('detail.in') : t('detail.out')],
        [t('simulate.fields.amount'), formatMoney(parsed.amountMinor)],
        [t('simulate.fields.occurredAt'), parsed.occurredAt ? formatDateTime(parsed.occurredAt, tz, locale) : null],
        [t('simulate.fields.account'), parsed.accountHint ? `•••• ${parsed.accountHint}` : null],
        [t('simulate.fields.counterparty'), parsed.counterpartyName],
        [t('simulate.fields.merchant'), parsed.merchant],
        [t('simulate.fields.channelType'), parsed.channelType],
        [t('simulate.fields.reference'), parsed.reference],
        [t('simulate.fields.balance'), parsed.balanceAfterMinor !== null ? formatMoney(parsed.balanceAfterMinor) : null],
        [t('simulate.fields.fee'), parsed.feeMinor !== null ? formatMoney(parsed.feeMinor) : null],
      ]
    : [];

  return (
    <Screen title={t('screen.simulate')} back="/review" testID="simulate-screen">
      <Card>
        <Text variant="caption" color="textMuted">
          {t('simulate.intro')}
        </Text>
      </Card>

      <SectionHeader title={t('simulate.samples')} />
      <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: spacing.sm }}>
        {DEMO_FIXTURES.map((f) => (
          <Chip
            key={f.id}
            label={f.label}
            onPress={() => {
              setText(renderDemoText(f.text, new Date(), tz ?? 'Asia/Jakarta'));
              setTitle(f.title ?? '');
              setSourceCode(f.sourceCode || null);
              setChannel(f.channel === 'email' ? 'email' : f.channel === 'paste' ? 'paste' : 'android_notification');
              reset();
            }}
            testID={`simulate-sample-${f.id}`}
          />
        ))}
      </View>

      <SectionHeader title={t('simulate.channel')} />
      <SegmentedControl
        options={CHANNELS.map((c) => ({ value: c, label: t(`channel.${c}`), testID: `simulate-channel-${c}` }))}
        value={channel}
        onChange={(c) => {
          setChannel(c);
          reset();
        }}
        accessibilityLabel={t('simulate.channel')}
      />

      <SectionHeader title={t('simulate.source')} />
      <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: spacing.sm }}>
        <Chip label={t('simulate.noSource')} selected={sourceCode === null} onPress={() => {
            setSourceCode(null);
            reset();
          }} testID="simulate-source-none" />
        {sources.map((s) => (
          <Chip key={s.code} label={s.name} selected={sourceCode === s.code} onPress={() => {
              setSourceCode(s.code);
              reset();
            }} testID={`simulate-source-${s.code}`} />
        ))}
      </View>

      <TextField label={t('simulate.title')} value={title} onChangeText={(v) => {
          setTitle(v);
          reset();
        }} testID="simulate-title" />
      <TextField label={t('simulate.text')} value={text} onChangeText={(v) => {
          setText(v);
          reset();
        }}
        multiline
        numberOfLines={5} testID="simulate-text" />

      <View style={{ flexDirection: 'row', gap: spacing.sm }}>
        <Button label={t('simulate.parse')} variant="secondary" icon="scan-outline" onPress={() => void parse()} disabled={!text.trim()} testID="simulate-parse" />
        <Button label={t('simulate.send')} icon="send-outline" onPress={() => void send()} loading={busy} disabled={!text.trim()} style={{ flex: 1 }} testID="simulate-send" />
      </View>

      {outcome ? (
        <Card title={t('simulate.result')} testID="simulate-result">
          {outcome.status === 'dropped' ? (
            <Text variant="body" color="warning" testID="simulate-dropped">
              {t(`simulate.dropped.${outcome.reason}`)}
            </Text>
          ) : outcome.status === 'unparsed' ? (
            <View style={{ gap: spacing.md }}>
              <Text variant="body" color="warning">
                {t('simulate.unparsed')}
              </Text>
              <SegmentedControl
                options={[
                  { value: 'out' as Direction, label: t('detail.out') },
                  { value: 'in' as Direction, label: t('detail.in') },
                ]}
                value={quickDirection}
                onChange={setQuickDirection}
                accessibilityLabel={t('detail.direction')}
              />
              <AmountInput label={t('simulate.quickFill')} value={quickAmount} onChange={setQuickAmount} keypad={false} testID="simulate-quick-amount" />
            </View>
          ) : parsed ? (
            <View style={{ gap: spacing.xs }}>
              <Badge
                label={parsed.method === 'template' ? t('simulate.methodTemplate', { id: parsed.parserId }) : t('simulate.methodHeuristic')}
                tone={parsed.method === 'template' ? 'positive' : 'warning'}
                testID="simulate-method"
              />
              {rows
                .filter((r): r is [string, string] => Boolean(r[1]))
                .map(([label, value]) => (
                  <View key={label} style={{ flexDirection: 'row', justifyContent: 'space-between', gap: spacing.md }}>
                    <Text variant="caption" color="textMuted">
                      {label}
                    </Text>
                    <Text variant="caption" style={{ flexShrink: 1, textAlign: 'right' }}>
                      {value}
                    </Text>
                  </View>
                ))}
            </View>
          ) : null}
        </Card>
      ) : null}

      {sent ? (
        <Card testID="simulate-sent">
          <Text variant="bodyStrong" testID={`simulate-status-${sent.status}`}>
            {t(`simulate.status.${sent.status}`, { reason: sent.reason ?? '' })}
          </Text>
          {sent.status !== 'rejected' ? <Button label={t('simulate.openInbox')} variant="secondary" onPress={() => router.push('/review')} testID="simulate-open-inbox" /> : null}
        </Card>
      ) : null}
    </Screen>
  );
}

export default function SimulateRoute() {
  if (!ALLOWED) return <Redirect href="/beranda" />;
  return <SimulateScreen />;
}
