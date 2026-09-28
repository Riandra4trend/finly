// Android notification capture setup (F9 step 6, SPEC 3.2): the prominent
// disclosure with an explicit "Setuju" (stored as a consent record) comes
// immediately before Notification Access; then the battery guide for the
// phone's brand, a self-test notification, and the health indicator.
import { useT } from '@finly/i18n/react';
import { NOTIFICATION_CAPTURE_CONSENT_VERSION } from '@finly/validation';
import { router } from 'expo-router';
import { useEffect, useState } from 'react';
import { View } from 'react-native';

import { useCaptureChannels } from '@/features/capture/api';
import { useCaptureRegistry } from '@/features/capture/pipeline';
import {
  nativeCaptureAvailable,
  refreshNativeStatus,
  syncAndroidCapture,
  useAndroidCapture,
  useAndroidCaptureSync,
} from '@/features/capture-setup/androidCapture';
import { captureSetupApi, captureSetupKeys, useCaptureConsents } from '@/features/capture-setup/api';
import { BATTERY_BRANDS, BATTERY_STEPS, brandOf, type BatteryBrand } from '@/features/capture-setup/batteryGuides';
import { ensureNotificationPermission } from '@/features/capture-setup/notifyPermission';
import { Chip } from '@/features/money/components/Visuals';
import { formatDateTime } from '@/features/money/format';
import { errorMessage } from '@/lib/errors';
import { queryClient } from '@/lib/queryClient';
import { useAuthStore } from '@/stores/auth';
import { Badge, Button, Card, confirm, Icon, Screen, Text, toast, useTheme } from '@/ui';

import { NotificationCapture } from '../../../../modules/notification-capture';

function Bullet({ text }: { text: string }) {
  const { spacing } = useTheme();
  return (
    <View style={{ flexDirection: 'row', gap: spacing.sm }}>
      <Text variant="body">•</Text>
      <Text variant="body" style={{ flex: 1 }}>
        {text}
      </Text>
    </View>
  );
}

function Unavailable({ title, body }: { title: string; body: string }) {
  const { t } = useT('capture-setup');
  return (
    <Card title={title} testID="android-capture-unavailable">
      <Text variant="body">{body}</Text>
      <Button label={t('android.useEmail')} icon="mail-outline" onPress={() => router.push('/capture/setup/email')} testID="android-capture-use-email" />
    </Card>
  );
}

function Disclosure({ onAgreed }: { onAgreed: () => void }) {
  const { t } = useT('capture-setup');
  const { spacing } = useTheme();
  const registry = useCaptureRegistry();
  const [busy, setBusy] = useState(false);
  const sources = registry.data?.sources ?? [];
  const verified = sources.filter((s) => s.enabled && s.verified && s.androidPackages.length > 0);
  const demo = sources.filter((s) => s.enabled && s.isDemo);

  const agree = async () => {
    setBusy(true);
    try {
      await captureSetupApi.grantConsent('notification_capture', NOTIFICATION_CAPTURE_CONSENT_VERSION);
      await NotificationCapture?.setEnabled(true);
      await queryClient.invalidateQueries({ queryKey: captureSetupKeys.consents });
      await refreshNativeStatus();
      onAgreed();
    } catch (error) {
      toast.error(errorMessage(error));
    } finally {
      setBusy(false);
    }
  };

  return (
    <Card title={t('android.disclosureTitle')} testID="android-capture-disclosure">
      <Text variant="small" color="textMuted">
        {t('android.step', { n: 1 })}
      </Text>
      <View style={{ gap: spacing.sm }}>
        <Bullet text={t('android.disclosure1')} />
        <Bullet text={t('android.disclosure2')} />
        <Bullet text={t('android.disclosure3')} />
        <Bullet text={t('android.disclosure4')} />
      </View>
      <Text variant="label">{t('android.supportedApps')}</Text>
      <Text variant="caption" color="textMuted" testID="android-capture-apps">
        {verified.length ? verified.map((s) => s.name).join(', ') : t('android.noSupportedApps')}
      </Text>
      {demo.length ? (
        <Text variant="small" color="textMuted">
          {t('android.demoApps', { names: demo.map((s) => s.name).join(', ') })}
        </Text>
      ) : null}
      <Button label={t('android.agree')} onPress={() => void agree()} loading={busy} fullWidth testID="android-capture-agree" />
      <Button label={t('android.notNow')} variant="ghost" onPress={() => router.back()} fullWidth testID="android-capture-not-now" />
    </Card>
  );
}

export default function AndroidCaptureSetupScreen() {
  const { t, locale } = useT('capture-setup');
  const { spacing } = useTheme();
  const tz = useAuthStore((s) => s.user?.timezone);
  const status = useAndroidCapture((s) => s.status);
  const selfTestSeenAt = useAndroidCapture((s) => s.selfTestSeenAt);
  const consents = useCaptureConsents();
  const channels = useCaptureChannels();
  useAndroidCaptureSync();
  const [brand, setBrand] = useState<BatteryBrand | null>(null);
  const [testStartedAt, setTestStartedAt] = useState<number | null>(null);
  const [testTimedOut, setTestTimedOut] = useState(false);
  const [syncing, setSyncing] = useState(false);

  useEffect(() => {
    void refreshNativeStatus();
  }, []);

  useEffect(() => {
    if (!testStartedAt) return;
    const timer = setTimeout(() => setTestTimedOut(true), 12_000);
    return () => clearTimeout(timer);
  }, [testStartedAt]);

  if (!nativeCaptureAvailable || !NotificationCapture) {
    return (
      <Screen title={t('android.title')} back="/capture/setup" testID="android-capture-screen">
        <Unavailable title={t('android.unavailableTitle')} body={t('android.unavailableBody')} />
      </Screen>
    );
  }
  if (status?.lowRamUnsupported) {
    return (
      <Screen title={t('android.title')} back="/capture/setup" testID="android-capture-screen">
        <Unavailable title={t('android.lowRamTitle')} body={t('android.lowRamBody')} />
      </Screen>
    );
  }

  const consented = (consents.data?.items ?? []).some((c) => c.purpose === 'notification_capture');
  const shownBrand = brand ?? brandOf(status?.manufacturer, status?.brand);
  const testOk = Boolean(testStartedAt && selfTestSeenAt && selfTestSeenAt >= testStartedAt);
  const serverLast = channels.data?.channels.find((c) => c.channel === 'android_notification')?.lastEventAt ?? null;
  const lastCaptured = status?.lastNotificationAt ? new Date(status.lastNotificationAt).toISOString() : serverLast;

  const sendTest = async () => {
    const allowed = await ensureNotificationPermission();
    if (!allowed) {
      toast.error(t('android.notificationsOff'));
      return;
    }
    setTestTimedOut(false);
    setTestStartedAt(Date.now());
    const posted = await NotificationCapture?.postSelfTest(t('android.testChannel'), t('android.testNotifTitle'), t('android.testNotifText'));
    if (!posted) {
      toast.error(t('android.notificationsOff'));
      setTestStartedAt(null);
      return;
    }
    // The listener event triggers a sync; poll once more in case the app missed it.
    setTimeout(() => void syncAndroidCapture(), 3000);
  };

  const syncNow = async () => {
    setSyncing(true);
    try {
      await syncAndroidCapture();
      toast.success(t('android.synced'));
    } finally {
      setSyncing(false);
    }
  };

  const turnOff = async () => {
    const ok = await confirm({ title: t('android.turnOffConfirm'), body: t('android.turnOffBody'), confirmLabel: t('android.turnOff'), destructive: true });
    if (!ok) return;
    try {
      await NotificationCapture?.setEnabled(false);
      await captureSetupApi.withdrawConsent('notification_capture');
      await queryClient.invalidateQueries({ queryKey: captureSetupKeys.consents });
      await refreshNativeStatus();
      toast.success(t('android.turnedOff'));
      await NotificationCapture?.openAccessSettings();
    } catch (error) {
      toast.error(errorMessage(error));
    }
  };

  if (!consented || !status?.enabled) {
    return (
      <Screen title={t('android.title')} back="/capture/setup" testID="android-capture-screen">
        <Disclosure onAgreed={() => void syncAndroidCapture()} />
      </Screen>
    );
  }

  return (
    <Screen
      title={t('android.title')}
      back="/capture/setup"
      testID="android-capture-screen"
      footer={<Button label={t('android.done')} onPress={() => router.back()} fullWidth testID="android-capture-done" />}
    >
      <Card title={t('android.accessTitle')} testID="android-capture-access">
        <Text variant="small" color="textMuted">
          {t('android.step', { n: 2 })}
        </Text>
        <Text variant="body">{t('android.accessBody')}</Text>
        <Badge label={status.accessGranted ? t('android.accessGranted') : t('android.accessMissing')} tone={status.accessGranted ? 'positive' : 'warning'} />
        {!status.accessGranted ? (
          <Button label={t('android.openAccess')} icon="open-outline" onPress={() => void NotificationCapture?.openAccessSettings()} testID="android-capture-open-access" />
        ) : null}
      </Card>

      <Card title={t('android.batteryTitle')} testID="android-capture-battery">
        <Text variant="small" color="textMuted">
          {t('android.step', { n: 3 })}
        </Text>
        <Text variant="body">{t('android.batteryBody')}</Text>
        <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: spacing.sm }}>
          {BATTERY_BRANDS.map((b) => (
            <Chip key={b} label={t(`battery.brand.${b}`)} selected={b === shownBrand} onPress={() => setBrand(b)} testID={`android-capture-brand-${b}`} />
          ))}
        </View>
        <View style={{ gap: spacing.xs }}>
          {Array.from({ length: BATTERY_STEPS[shownBrand] }, (_, i) => (
            <Text key={i} variant="body">
              {i + 1}. {t(`battery.${shownBrand}.step${i + 1}`)}
            </Text>
          ))}
        </View>
        <Text variant="small" color="textMuted">
          {t('android.batteryNote')}
        </Text>
        <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: spacing.sm }}>
          <Button label={t('android.openBattery')} size="sm" variant="secondary" onPress={() => void NotificationCapture?.openBatterySettings()} />
          <Button label={t('android.openAppInfo')} size="sm" variant="secondary" onPress={() => void NotificationCapture?.openAppSettings()} />
        </View>
      </Card>

      <Card title={t('android.testTitle')} testID="android-capture-test">
        <Text variant="small" color="textMuted">
          {t('android.step', { n: 4 })}
        </Text>
        <Text variant="body">{t('android.testBody')}</Text>
        <Button label={t('android.sendTest')} icon="notifications-outline" onPress={() => void sendTest()} disabled={!status.accessGranted} testID="android-capture-send-test" />
        {testStartedAt && testOk ? (
          <View style={{ flexDirection: 'row', gap: spacing.sm, alignItems: 'center' }}>
            <Icon name="checkmark-circle" color="positive" />
            <Text variant="bodyStrong" color="positive" accessibilityRole="alert" testID="android-capture-test-ok">
              {t('android.testOk')}
            </Text>
          </View>
        ) : testStartedAt && testTimedOut ? (
          <Text variant="caption" color="negative" accessibilityRole="alert">
            {t('android.testFailed')}
          </Text>
        ) : testStartedAt ? (
          <Text variant="caption" color="textMuted">
            {t('android.testWaiting')}
          </Text>
        ) : null}
      </Card>

      <Card title={t('android.healthTitle')} testID="android-capture-health">
        <View style={{ flexDirection: 'row', gap: spacing.sm, alignItems: 'center' }}>
          <Icon name={status.accessGranted && status.listenerConnected ? 'radio-button-on' : 'alert-circle'} color={status.accessGranted && status.listenerConnected ? 'positive' : 'warning'} />
          <Text variant="bodyStrong">{status.accessGranted && status.listenerConnected ? t('android.listenerOn') : t('android.listenerOff')}</Text>
        </View>
        <Text variant="caption" color="textMuted" testID="android-capture-last">
          {lastCaptured ? t('android.lastCaptured', { when: formatDateTime(lastCaptured, tz, locale) }) : t('android.neverCaptured')}
        </Text>
        {status.lastSelfTestAt ? (
          <Text variant="caption" color="textMuted">
            {t('android.lastSelfTest', { when: formatDateTime(new Date(status.lastSelfTestAt).toISOString(), tz, locale) })}
          </Text>
        ) : null}
        {status.queueSize > 0 ? (
          <Text variant="caption" color="textMuted">
            {t('android.queued', { count: status.queueSize })}
          </Text>
        ) : null}
        <Button label={t('android.syncNow')} size="sm" variant="secondary" loading={syncing} onPress={() => void syncNow()} testID="android-capture-sync" />
      </Card>

      <Button label={t('android.turnOff')} variant="danger" onPress={() => void turnOff()} testID="android-capture-turn-off" />
    </Screen>
  );
}
