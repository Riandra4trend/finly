// Akun → Keamanan (F9): PIN, biometrics on this device, auto-lock time,
// Mode privasi, devices, phone/email change, linked accounts, and the
// 24-hour lock notice after a contact change.
import { useT } from '@finly/i18n/react';
import { AUTO_LOCK_OPTIONS } from '@finly/validation';
import { useEffect, useState } from 'react';
import { Platform, View } from 'react-native';

import { identityApi, useSecurityLock } from '@/features/identity/api';
import {
  authenticateBiometric,
  biometricsEnabled,
  biometricSupport,
  clearBiometricSecret,
  saveBiometricSecret,
  type BiometricSupport,
} from '@/features/identity/biometrics';
import { formatDateTime } from '@/features/identity/format';
import { useLockStore } from '@/features/identity/lock';
import { StepUpCancelled, useStepUp } from '@/features/identity/useStepUp';
import { errorMessage } from '@/lib/errors';
import { useAuthStore } from '@/stores/auth';
import { useUiStore } from '@/stores/ui';
import { Card, Divider, ListItem, Screen, SectionHeader, SegmentedControl, SwitchRow, Text, toast, useTheme } from '@/ui';

type AutoLockValue = `${(typeof AUTO_LOCK_OPTIONS)[number]}`;

export default function SecurityScreen() {
  const { t } = useT('identity');
  const { spacing, colors, radius } = useTheme();
  const user = useAuthStore((s) => s.user);
  const locale = useUiStore((s) => s.locale);
  const privacyMode = useUiStore((s) => s.privacyMode);
  const setPrivacyMode = useUiStore((s) => s.setPrivacyMode);
  const autoLockSeconds = useLockStore((s) => s.autoLockSeconds);
  const lock = useSecurityLock();
  const { withStepUp } = useStepUp();
  const [support, setSupport] = useState<BiometricSupport>({ available: false, kind: null });
  const [bioOn, setBioOn] = useState(false);
  const [bioBusy, setBioBusy] = useState(false);
  const userId = user?.id ?? null;
  const hasPin = user?.hasPin === true;

  useEffect(() => {
    void biometricSupport().then(setSupport);
    void biometricsEnabled(userId).then(setBioOn);
  }, [userId]);

  const toggleBiometrics = async (on: boolean) => {
    if (!userId) return;
    setBioBusy(true);
    try {
      if (on) {
        if (!(await authenticateBiometric(t('security.biometrics'), t('common:actions.cancel')))) return;
        const enrolled = await withStepUp((token) => identityApi.enrollBiometrics(token));
        await saveBiometricSecret(userId, enrolled.biometricSecret);
        setBioOn(true);
        toast.success(t('security.biometricsOn'));
      } else {
        await identityApi.disableBiometrics().catch(() => undefined);
        await clearBiometricSecret(userId);
        setBioOn(false);
        toast.show(t('security.biometricsOff'));
      }
    } catch (e) {
      if (!(e instanceof StepUpCancelled)) toast.error(errorMessage(e, t));
    } finally {
      setBioBusy(false);
    }
  };

  const setAutoLock = async (value: AutoLockValue) => {
    const seconds = Number(value);
    useLockStore.getState().setAutoLockSeconds(seconds);
    try {
      await identityApi.updateSettings({ autoLockSeconds: seconds });
    } catch (e) {
      toast.error(errorMessage(e, t));
    }
  };

  const bioHint =
    Platform.OS === 'web' ? t('security.biometricsWeb') : support.available ? t('security.biometricsHint') : t('security.biometricsUnavailable');

  return (
    <Screen title={t('security.title')} back="/akun" testID="security-screen">
      {lock.data?.locked ? (
        <View style={{ padding: spacing.md, borderRadius: radius.md, backgroundColor: colors.warningSoft }} testID="security-lock-banner">
          <Text variant="body" accessibilityRole="alert">
            {t('security.lockActive', { time: formatDateTime(lock.data.lockedUntil, locale) })}
          </Text>
        </View>
      ) : null}

      <SectionHeader title={t('security.appLock')} />
      <Card padded={false}>
        <ListItem
          title={hasPin ? t('security.changePin') : t('security.createPin')}
          left="keypad-outline"
          href={hasPin ? '/security/pin' : '/security/pin?mode=create'}
          testID="security-change-pin"
        />
        <Divider inset={spacing.lg} />
        <SwitchRow
          icon="finger-print"
          label={t('security.biometrics')}
          hint={bioHint}
          value={bioOn}
          onValueChange={(on) => void toggleBiometrics(on)}
          disabled={bioBusy || !hasPin || (!support.available && !bioOn)}
          testID="security-biometrics"
        />
        <Divider inset={spacing.lg} />
        <View style={{ padding: spacing.lg, gap: spacing.sm }}>
          <Text variant="label" color="textMuted">
            {t('security.autoLock')}
          </Text>
          <Text variant="caption" color="textSubtle">
            {t('security.autoLockHint')}
          </Text>
          <SegmentedControl<AutoLockValue>
            accessibilityLabel={t('security.autoLock')}
            value={String(autoLockSeconds) as AutoLockValue}
            onChange={(v) => void setAutoLock(v)}
            options={AUTO_LOCK_OPTIONS.map((s) => ({ value: String(s) as AutoLockValue, label: t(`security.autoLock${s}`), testID: `security-autolock-${s}` }))}
          />
        </View>
        <Divider inset={spacing.lg} />
        <SwitchRow
          icon="eye-off-outline"
          label={t('security.privacy')}
          hint={t('security.privacyHint')}
          value={privacyMode}
          onValueChange={setPrivacyMode}
          testID="security-privacy-mode"
        />
      </Card>

      <SectionHeader title={t('security.sessions')} />
      <Card padded={false}>
        <ListItem title={t('security.devices')} left="phone-portrait-outline" href="/security/devices" testID="security-devices" />
        <Divider inset={spacing.lg} />
        <ListItem title={t('security.contact')} left="call-outline" href="/security/contact" testID="security-contact" />
        <Divider inset={spacing.lg} />
        <ListItem
          title={t('security.identities')}
          subtitle={t('security.identitiesHint')}
          left="link-outline"
          href="/security/identities"
          testID="security-identities"
        />
      </Card>
    </Screen>
  );
}
