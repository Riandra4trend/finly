// "Yang kami baca" (F1 item 10): what Finly reads, per channel pause and
// resume, sources seen with their last event, retention of raw text, and
// "Hapus data mentah".
import { useT } from '@finly/i18n/react';
import type { CaptureChannel, CaptureTransparency } from '@finly/validation';
import { useState } from 'react';
import { Platform, View } from 'react-native';

import { captureApi, invalidateCapture, useCaptureChannels, useCaptureRealtime } from '@/features/capture/api';
import { clearCaptureQueue } from '@/features/capture/pipeline';
import { formatDateTime } from '@/features/money/format';
import { errorMessage } from '@/lib/errors';
import { useAuthStore } from '@/stores/auth';
import { Badge, Button, Card, confirm, Divider, ListItem, QueryState, Screen, SectionHeader, SwitchRow, Text, toast, useTheme } from '@/ui';

/** Channels shown on this platform (the web cannot read notifications; iOS neither). */
function visibleChannels(): CaptureChannel[] {
  const common: CaptureChannel[] = ['email', 'paste', 'import'];
  if (Platform.OS === 'android') return ['android_notification', 'android_share', ...common];
  if (Platform.OS === 'ios') return ['ios_share', 'shortcut', ...common];
  // Web also shows the Android channel so the simulator and phones can be managed.
  return ['android_notification', 'web_upload', ...common];
}

function Body({ data }: { data: CaptureTransparency }) {
  const { t, locale } = useT('capture');
  const { spacing } = useTheme();
  const tz = useAuthStore((s) => s.user?.timezone);
  const [busy, setBusy] = useState<string | null>(null);
  const [showSupported, setShowSupported] = useState(false);
  const channels = visibleChannels()
    .map((c) => data.channels.find((s) => s.channel === c))
    .filter((c): c is CaptureTransparency['channels'][number] => Boolean(c));
  const used = data.sources.filter((s) => s.lastEventAt);
  const supported = data.sources.filter((s) => s.verified || s.isDemo);
  const listener = data.channels.find((c) => c.channel === 'android_notification');

  const togglePause = async (channel: CaptureChannel, paused: boolean) => {
    setBusy(channel);
    try {
      await captureApi.setPaused(channel, paused);
      await invalidateCapture();
      toast.show(paused ? t('transparency.pausedToast', { channel: t(`channel.${channel}`) }) : t('transparency.resumedToast', { channel: t(`channel.${channel}`) }));
    } catch (error) {
      toast.error(errorMessage(error, t));
    } finally {
      setBusy(null);
    }
  };

  const purge = async () => {
    if (!(await confirm({ title: t('transparency.purgeTitle'), body: t('transparency.purgeBody'), confirmLabel: t('transparency.purge'), destructive: true }))) return;
    setBusy('purge');
    try {
      const result = await captureApi.purgeRaw();
      clearCaptureQueue();
      await invalidateCapture();
      toast.success(t('transparency.purged', { count: result.purged }));
    } catch (error) {
      toast.error(errorMessage(error, t));
    } finally {
      setBusy(null);
    }
  };

  return (
    <>
      <Card>
        <Text variant="body">{t('transparency.intro')}</Text>
        {Platform.OS !== 'android' ? (
          <Text variant="caption" color="textMuted">
            {t('transparency.iosNote')}
          </Text>
        ) : null}
      </Card>

      <SectionHeader title={t('transparency.channels')} />
      <Card padded={false}>
        {channels.map((c, i) => (
          <View key={c.channel}>
            {i > 0 ? <Divider inset={16} /> : null}
            <SwitchRow
              label={t(`channel.${c.channel}`)}
              hint={[
                c.paused ? t('transparency.paused') : t('transparency.active'),
                c.lastEventAt ? t('transparency.lastEvent', { when: formatDateTime(c.lastEventAt, tz, locale) }) : t('transparency.never'),
                c.events30d ? t('transparency.events30d', { count: c.events30d }) : null,
              ]
                .filter(Boolean)
                .join(' · ')}
              value={!c.paused}
              disabled={busy === c.channel}
              onValueChange={(on) => void togglePause(c.channel, !on)}
              testID={`transparency-channel-${c.channel}`}
            />
          </View>
        ))}
      </Card>

      {listener?.health ? (
        <Card title={t('transparency.health')}>
          <Badge
            label={
              !listener.health.permissionGranted
                ? t('transparency.healthPermission')
                : listener.health.listenerConnected
                  ? t('transparency.healthOk')
                  : t('transparency.healthDisconnected')
            }
            tone={listener.health.permissionGranted && listener.health.listenerConnected ? 'positive' : 'warning'}
          />
          <Text variant="small" color="textMuted">
            {formatDateTime(listener.health.reportedAt, tz, locale)}
          </Text>
        </Card>
      ) : null}

      <SectionHeader title={t('transparency.sources')} />
      <Card padded={false}>
        {used.length === 0 ? (
          <Text variant="caption" color="textMuted" style={{ padding: spacing.lg }}>
            {t('transparency.sourcesEmpty')}
          </Text>
        ) : (
          used.map((s, i) => (
            <View key={s.code}>
              {i > 0 ? <Divider inset={16} /> : null}
              <ListItem
                title={s.isDemo ? `${s.name} (${t('transparency.demo')})` : s.name}
                subtitle={[
                  s.channels.map((c) => t(`channel.${c}`)).join(', '),
                  s.lastEventAt ? t('transparency.lastEvent', { when: formatDateTime(s.lastEventAt, tz, locale) }) : null,
                  t('transparency.events30d', { count: s.events30d }),
                ]
                  .filter(Boolean)
                  .join(' · ')}
                left={s.kind === 'bank' ? 'business-outline' : 'wallet-outline'}
                testID={`transparency-source-${s.code}`}
              />
            </View>
          ))
        )}
      </Card>

      <ListItem
        title={t('transparency.supported')}
        subtitle={t('transparency.supportedHint')}
        left="shield-checkmark-outline"
        right={<Text variant="caption">{supported.length}</Text>}
        onPress={() => setShowSupported((v) => !v)}
        testID="transparency-supported-toggle"
      />
      {showSupported ? (
        <Card padded={false}>
          {supported.map((s, i) => (
            <View key={s.code}>
              {i > 0 ? <Divider inset={16} /> : null}
              <ListItem title={s.isDemo ? `${s.name} (${t('transparency.demo')})` : s.name} subtitle={s.androidPackages.join(', ') || undefined} />
            </View>
          ))}
        </Card>
      ) : null}

      <SectionHeader title={t('transparency.retention')} />
      <Card>
        <Text variant="body">{t('transparency.retentionBody', { days: data.retention.rawDays })}</Text>
        <Text variant="caption" color="textMuted" testID="transparency-raw-count">
          {t('transparency.rawCount', { count: data.retention.storedRawCount })}
        </Text>
        <Button label={t('transparency.purge')} variant="danger" icon="trash-outline" loading={busy === 'purge'} onPress={() => void purge()} testID="transparency-purge" />
      </Card>

      <Card padded={false}>
        <ListItem title={t('transparency.rules')} subtitle={t('transparency.rulesHint')} left="options-outline" href="/capture/transparency/rules" testID="transparency-rules" />
      </Card>
    </>
  );
}

export default function TransparencyScreen() {
  const { t } = useT('capture');
  useCaptureRealtime();
  const query = useCaptureChannels();
  return (
    <Screen title={t('screen.transparency')} back="/akun" onRefresh={() => query.refetch()} testID="transparency-screen">
      <QueryState query={query}>{(data) => <Body data={data} />}</QueryState>
    </Screen>
  );
}
