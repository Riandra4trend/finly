// Step 3: a 6-digit PIN (entered twice), then an offer to turn on biometrics
// where the device has strong biometrics (never on the web).
import { useT } from '@finly/i18n/react';
import { isWeakPin } from '@finly/validation';
import { useEffect, useState } from 'react';
import { View } from 'react-native';

import { errorMessage } from '@/lib/errors';
import { useAuthStore } from '@/stores/auth';
import { Button, Icon, Text, useTheme } from '@/ui';

import { identityApi } from '../api';
import { authenticateBiometric, biometricSupport, saveBiometricSecret } from '../biometrics';
import { PinPad } from '../PinPad';
import { completeStepUp, withStepUp } from '../useStepUp';
import { StepFrame, type StepProps } from './StepFrame';

type Phase = 'enter' | 'confirm' | 'biometric' | 'done';

export function PinStep({ index, total, next }: StepProps) {
  const { t } = useT('identity');
  const { spacing } = useTheme();
  const hasPin = useAuthStore((s) => s.user?.hasPin === true);
  const userId = useAuthStore((s) => s.user?.id ?? null);
  const [phase, setPhase] = useState<Phase>(hasPin ? 'done' : 'enter');
  const [first, setFirst] = useState('');
  const [pin, setPin] = useState('');
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const [bioAvailable, setBioAvailable] = useState(false);

  useEffect(() => {
    void biometricSupport().then((s) => setBioAvailable(s.available));
  }, []);

  const afterPin = async () => {
    if (bioAvailable) setPhase('biometric');
    else await next();
  };

  const onComplete = async (value: string) => {
    if (phase === 'enter') {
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
      setError(t('onboarding.pin.mismatch'));
      setFirst('');
      setPin('');
      setPhase('enter');
      return;
    }
    setBusy(true);
    try {
      const result = await identityApi.setPin(value);
      // Setting the PIN proves it: keep the step-up token for enrolling biometrics.
      completeStepUp(result.stepUpToken, result.expiresAt);
      const user = useAuthStore.getState().user;
      if (user) await useAuthStore.getState().setUser({ ...user, hasPin: true });
      setPhase('done');
      await afterPin();
    } catch (e) {
      setError(errorMessage(e, t));
      setFirst('');
      setPin('');
      setPhase('enter');
    } finally {
      setBusy(false);
    }
  };

  const enableBiometrics = async () => {
    if (!userId) return;
    setBusy(true);
    setError(null);
    try {
      if (!(await authenticateBiometric(t('onboarding.pin.biometricTitle'), t('common:actions.cancel')))) return;
      const enrolled = await withStepUp((token) => identityApi.enrollBiometrics(token));
      await saveBiometricSecret(userId, enrolled.biometricSecret);
      await next();
    } catch (e) {
      setError(errorMessage(e, t));
    } finally {
      setBusy(false);
    }
  };

  if (phase === 'biometric' || phase === 'done') {
    const offer = phase === 'biometric' || bioAvailable;
    return (
      <StepFrame
        index={index}
        total={total}
        title={offer ? t('onboarding.pin.biometricTitle') : t('pin.created')}
        body={offer ? t('onboarding.pin.biometricBody') : undefined}
        testID="onboarding-pin"
        footer={
          <>
            {offer ? (
              <Button label={t('onboarding.pin.enableBiometric')} icon="finger-print" onPress={() => void enableBiometrics()} loading={busy} fullWidth testID="onboarding-biometric-enable" />
            ) : null}
            <Button
              label={offer ? t('onboarding.later') : t('onboarding.next')}
              variant={offer ? 'ghost' : 'primary'}
              onPress={() => void next()}
              fullWidth
              testID="onboarding-next"
            />
          </>
        }
      >
        <View style={{ alignItems: 'center', paddingVertical: spacing.xl }}>
          <Icon name={offer ? 'finger-print' : 'lock-closed'} size={72} color="primary" />
        </View>
        {error ? (
          <Text variant="caption" color="negative" accessibilityRole="alert">
            {error}
          </Text>
        ) : null}
      </StepFrame>
    );
  }

  return (
    <StepFrame
      index={index}
      total={total}
      title={phase === 'enter' ? t('onboarding.pin.title') : t('onboarding.pin.confirmTitle')}
      body={phase === 'enter' ? t('onboarding.pin.body') : t('onboarding.pin.confirmBody')}
      testID="onboarding-pin"
    >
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
        testID={`onboarding-pin-${phase}`}
      />
    </StepFrame>
  );
}
