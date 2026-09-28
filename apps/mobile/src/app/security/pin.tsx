// Change the PIN (current → new → repeat), create one, or set a new one right
// after "Lupa PIN?" and a fresh OTP sign-in (?mode=reset; the server allows
// that only within 10 minutes of signing in).
import { useT } from '@finly/i18n/react';
import { isWeakPin } from '@finly/validation';
import { router, useLocalSearchParams } from 'expo-router';
import { useState } from 'react';

import { identityApi } from '@/features/identity/api';
import { clearBiometricSecret } from '@/features/identity/biometrics';
import { PinPad } from '@/features/identity/PinPad';
import { completeStepUp } from '@/features/identity/useStepUp';
import { isApiError } from '@/lib/api';
import { errorMessage } from '@/lib/errors';
import { useAuthStore } from '@/stores/auth';
import { Screen, Text, toast } from '@/ui';

type Phase = 'current' | 'new' | 'confirm';

export default function PinScreen() {
  const { t } = useT('identity');
  const params = useLocalSearchParams<{ mode?: string }>();
  const hasPin = useAuthStore((s) => s.user?.hasPin === true);
  const mode = params.mode === 'reset' ? 'reset' : hasPin && params.mode !== 'create' ? 'change' : 'create';
  const [phase, setPhase] = useState<Phase>(mode === 'change' ? 'current' : 'new');
  const [current, setCurrent] = useState('');
  const [first, setFirst] = useState('');
  const [pin, setPin] = useState('');
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);

  const restart = (message: string) => {
    setError(message);
    setPin('');
    setFirst('');
    setPhase(mode === 'change' ? 'current' : 'new');
    if (mode === 'change') setCurrent('');
  };

  const onComplete = async (value: string) => {
    if (phase === 'current') {
      setCurrent(value);
      setPin('');
      setError(null);
      setPhase('new');
      return;
    }
    if (phase === 'new') {
      if (isWeakPin(value)) {
        setError(t('onboarding.pin.weak'));
        setPin('');
        return;
      }
      setFirst(value);
      setPin('');
      setError(null);
      setPhase('confirm');
      return;
    }
    if (value !== first) {
      restart(t('pin.mismatch'));
      return;
    }
    setBusy(true);
    try {
      const result = await identityApi.setPin(value, mode === 'change' ? current : undefined);
      completeStepUp(result.stepUpToken, result.expiresAt);
      const user = useAuthStore.getState().user;
      if (user) {
        // The server dropped biometric secrets approved with the old PIN.
        if (hasPin) await clearBiometricSecret(user.id);
        await useAuthStore.getState().setUser({ ...user, hasPin: true });
      }
      toast.success(hasPin ? t('pin.changed') : t('pin.created'));
      if (router.canGoBack()) router.back();
      else router.replace('/beranda');
    } catch (e) {
      restart(errorMessage(e, t));
      // An expired reset window (or a wrong current PIN) needs the current PIN.
      if (isApiError(e, 'current_pin_required')) router.replace('/security/pin');
    } finally {
      setBusy(false);
    }
  };

  const title = mode === 'change' ? t('pin.changeTitle') : t('pin.resetTitle');
  const prompt = phase === 'current' ? t('pin.current') : phase === 'new' ? t('pin.new') : t('pin.confirm');

  return (
    <Screen title={title} back="/security" testID="pin-screen">
      <Text variant="subheading" accessibilityRole="header" testID="pin-prompt">
        {prompt}
      </Text>
      <PinPad
        key={phase}
        value={pin}
        onChange={(v) => {
          setPin(v);
          if (v) setError(null);
        }}
        onComplete={(v) => void onComplete(v)}
        disabled={busy}
        error={error}
        testID={`pin-${phase}`}
      />
    </Screen>
  );
}
