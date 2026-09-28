// The PIN prompt behind useStepUp(). Mounted once in the root layout.
import { useT } from '@finly/i18n/react';
import { useEffect, useState } from 'react';

import { auth } from '@/lib/api';
import { errorMessage } from '@/lib/errors';
import { Button, Sheet, Text, TextField } from '@/ui';

import { cancelStepUp, completeStepUp, useStepUpStore } from './useStepUp';

export function StepUpHost() {
  const { t } = useT('shell');
  const open = useStepUpStore((s) => s.pending !== null);
  const [pin, setPin] = useState('');
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);

  useEffect(() => {
    if (open) {
      setPin('');
      setError(null);
    }
  }, [open]);

  const submit = async (value = pin) => {
    if (!/^\d{6}$/.test(value)) {
      setError(t('stepUp.invalid'));
      return;
    }
    setBusy(true);
    setError(null);
    try {
      const result = await auth.stepUp(value);
      completeStepUp(result.stepUpToken, result.expiresAt);
    } catch (e) {
      setError(errorMessage(e));
      setPin('');
    } finally {
      setBusy(false);
    }
  };

  return (
    <Sheet
      visible={open}
      onClose={cancelStepUp}
      title={t('stepUp.title')}
      presentation="dialog"
      testID="step-up-sheet"
      footer={<Button label={t('stepUp.submit')} onPress={() => void submit()} loading={busy} fullWidth testID="step-up-submit" />}
    >
      <Text variant="body" color="textMuted">
        {t('stepUp.body')}
      </Text>
      <TextField
        label={t('stepUp.pinLabel')}
        value={pin}
        onChangeText={(text) => {
          const digits = text.replace(/\D/g, '').slice(0, 6);
          setPin(digits);
          if (digits.length === 6) void submit(digits);
        }}
        secureTextEntry
        keyboardType="number-pad"
        inputMode="numeric"
        maxLength={6}
        autoFocus
        autoComplete="off"
        error={error}
        testID="step-up-pin"
      />
    </Sheet>
  );
}
