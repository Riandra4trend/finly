// The step-up prompt behind useStepUp(). Mounted once in the root layout.
// Offers biometrics first when they are on for this device, and the PIN pad.
import { useT } from '@finly/i18n/react';
import { useCallback, useEffect, useState } from 'react';

import { auth, isApiError } from '@/lib/api';
import { errorMessage } from '@/lib/errors';
import { useAuthStore } from '@/stores/auth';
import { Sheet, Text } from '@/ui';

import { identityApi } from './api';
import { authenticateBiometric, biometricsEnabled, clearBiometricSecret, readBiometricSecret } from './biometrics';
import { PinPad } from './PinPad';
import { cancelStepUp, completeStepUp, useStepUpStore } from './useStepUp';

/** Mounted fresh for every prompt, so the PIN and error start empty. */
function StepUpForm() {
  const { t } = useT('identity');
  const userId = useAuthStore((s) => s.user?.id ?? null);
  const [pin, setPin] = useState('');
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const [bioOn, setBioOn] = useState(false);

  const tryBiometric = useCallback(async () => {
    if (!userId) return;
    const ok = await authenticateBiometric(t('stepUp.biometricPrompt'), t('common:actions.cancel'));
    if (!ok) return;
    const secret = await readBiometricSecret(userId);
    if (!secret) return;
    setBusy(true);
    try {
      const result = await identityApi.stepUpWithBiometric(secret);
      completeStepUp(result.stepUpToken, result.expiresAt);
    } catch (e) {
      if (isApiError(e, 'biometric_invalid')) {
        await clearBiometricSecret(userId);
        setBioOn(false);
      }
      setError(errorMessage(e, t));
    } finally {
      setBusy(false);
    }
  }, [t, userId]);

  useEffect(() => {
    let cancelled = false;
    void biometricsEnabled(userId).then((on) => {
      if (cancelled) return;
      setBioOn(on);
      if (on) void tryBiometric();
    });
    return () => {
      cancelled = true;
    };
  }, [userId, tryBiometric]);

  const submit = async (value: string) => {
    setBusy(true);
    setError(null);
    try {
      const result = await auth.stepUp(value);
      completeStepUp(result.stepUpToken, result.expiresAt);
    } catch (e) {
      setError(errorMessage(e, t));
      setPin('');
    } finally {
      setBusy(false);
    }
  };

  return (
    <Sheet visible onClose={cancelStepUp} title={t('stepUp.title')} presentation="dialog" testID="step-up-sheet">
      <Text variant="body" color="textMuted">
        {t('stepUp.body')}
      </Text>
      <PinPad
        value={pin}
        onChange={(next) => {
          setPin(next);
          if (next) setError(null);
        }}
        onComplete={(value) => void submit(value)}
        disabled={busy}
        error={error}
        extraKey={bioOn ? { icon: 'finger-print', label: t('stepUp.useBiometric'), onPress: () => void tryBiometric() } : undefined}
        testID="step-up-pin"
      />
    </Sheet>
  );
}

export function StepUpHost() {
  const pending = useStepUpStore((s) => s.pending);
  return pending ? <StepUpForm /> : null;
}
