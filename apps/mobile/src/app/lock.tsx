// App lock (F9): the PIN pad (checked by the server, which applies the
// lockout: delays from the 5th wrong PIN, full sign-in at the 10th) and
// biometrics where they are on for this device. "Lupa PIN?" signs out and
// asks for a new PIN after the OTP sign-in.
import { useT } from '@finly/i18n/react';
import { useCallback, useEffect, useState } from 'react';
import { View } from 'react-native';

import { signOut, useOtpFlow } from '@/features/auth/session';
import { identityApi } from '@/features/identity/api';
import { authenticateBiometric, biometricsEnabled } from '@/features/identity/biometrics';
import { waitText } from '@/features/identity/format';
import { useLockStore } from '@/features/identity/lock';
import { PinPad } from '@/features/identity/PinPad';
import { PIN_RESET_ROUTE } from '@/features/identity/routes';
import { isApiError } from '@/lib/api';
import { errorMessage } from '@/lib/errors';
import { useAuthStore } from '@/stores/auth';
import { Avatar, Button, confirm, Screen, Text, useTheme } from '@/ui';


export default function LockScreen() {
  const { t } = useT('identity');
  const { spacing } = useTheme();
  const user = useAuthStore((s) => s.user);
  const unlock = useLockStore((s) => s.unlock);
  const [pin, setPin] = useState('');
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const [lockedUntil, setLockedUntil] = useState<number | null>(null);
  const [now, setNow] = useState(() => Date.now());
  const [bioOn, setBioOn] = useState(false);
  const userId = user?.id ?? null;
  const name = user?.displayName ?? user?.username ?? '';

  const tryBiometric = useCallback(async () => {
    if (await authenticateBiometric(t('lock.biometricPrompt'), t('common:actions.cancel'))) unlock();
  }, [t, unlock]);

  useEffect(() => {
    let cancelled = false;
    void biometricsEnabled(userId).then((on) => {
      if (cancelled) return;
      setBioOn(on);
      if (on) void tryBiometric();
    });
    // A lockout from an earlier attempt (another screen or device) shows its countdown.
    void identityApi
      .pinStatus()
      .then((status) => {
        if (!cancelled && status.lockedUntil) setLockedUntil(Date.parse(status.lockedUntil));
      })
      .catch(() => undefined);
    return () => {
      cancelled = true;
    };
  }, [userId, tryBiometric]);

  useEffect(() => {
    if (!lockedUntil) return undefined;
    const timer = setInterval(() => {
      const current = Date.now();
      setNow(current);
      if (current >= lockedUntil) {
        setLockedUntil(null);
        setError(null);
      }
    }, 1000);
    return () => clearInterval(timer);
  }, [lockedUntil]);

  const submit = async (value: string) => {
    setBusy(true);
    setError(null);
    try {
      await identityApi.verifyPin(value);
      unlock();
    } catch (e) {
      setPin('');
      if (isApiError(e, 'pin_locked')) {
        const until = e.problem.lockedUntil ? Date.parse(e.problem.lockedUntil) : Date.now() + (e.retryAfter ?? 30) * 1000;
        setNow(Date.now());
        setLockedUntil(until);
        setError(null);
      } else if (isApiError(e, 'full_sign_in_required')) {
        // The API signed every session out; after the OTP sign-in, set a new PIN.
        useOtpFlow.getState().setReturnTo(PIN_RESET_ROUTE);
        setError(errorMessage(e, t));
      } else {
        setError(errorMessage(e, t));
      }
    } finally {
      setBusy(false);
    }
  };

  const forgot = async () => {
    const ok = await confirm({ title: t('lock.forgotTitle'), body: t('lock.forgotBody'), confirmLabel: t('lock.forgotConfirm') });
    if (!ok) return;
    useOtpFlow.getState().setReturnTo(PIN_RESET_ROUTE);
    await signOut();
  };

  const waiting = lockedUntil !== null && lockedUntil > now;

  return (
    <Screen testID="lock-screen" footer={<Button variant="ghost" label={t('lock.forgot')} onPress={() => void forgot()} fullWidth testID="lock-forgot" />}>
      <View style={{ alignItems: 'center', gap: spacing.sm, paddingTop: spacing.xl }}>
        <Avatar name={name || '?'} size={64} />
        <Text variant="title" accessibilityRole="header">
          {t('lock.title')}
        </Text>
        <Text variant="body" color="textMuted">
          {t('lock.body')}
        </Text>
      </View>
      <PinPad
        value={pin}
        onChange={(next) => {
          setPin(next);
          if (next) setError(null);
        }}
        onComplete={(value) => void submit(value)}
        disabled={busy || waiting}
        error={waiting ? t('lock.lockedFor', { time: waitText(t, lockedUntil ?? now, now) }) : error}
        extraKey={bioOn ? { icon: 'finger-print', label: t('lock.useBiometric'), onPress: () => void tryBiometric() } : undefined}
        testID="lock-pin"
      />
    </Screen>
  );
}
