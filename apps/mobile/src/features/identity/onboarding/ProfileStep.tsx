import { useT } from '@finly/i18n/react';
import { useState } from 'react';

import { errorMessage } from '@/lib/errors';
import { Button, Text } from '@/ui';

import { ProfileFields, useProfileForm } from '../ProfileFields';
import { CheckRow, StepFrame, type StepProps } from './StepFrame';

export function ProfileStep({ index, total, next, ageConfirmed }: StepProps & { ageConfirmed: boolean }) {
  const { t } = useT('identity');
  const form = useProfileForm();
  const [age, setAge] = useState(ageConfirmed);
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);

  const submit = async () => {
    if (!form.values.displayName.trim()) {
      setError(t('onboarding.profile.displayNameRequired'));
      return;
    }
    if (!form.valid) {
      const { check } = form;
      setError(
        check.state === 'checking'
          ? t('username.checking')
          : check.state === 'done' && !check.result.available
            ? t(`username.${check.result.reason ?? 'invalid'}`)
            : t('username.invalid'),
      );
      return;
    }
    if (!age) {
      setError(t('onboarding.profile.ageRequired'));
      return;
    }
    setBusy(true);
    setError(null);
    try {
      await form.save();
      await next({ ageConfirmed: true });
    } catch (e) {
      setError(errorMessage(e, t));
    } finally {
      setBusy(false);
    }
  };

  return (
    <StepFrame
      index={index}
      total={total}
      title={t('onboarding.profile.title')}
      body={t('onboarding.profile.body')}
      testID="onboarding-profile"
      footer={<Button label={t('onboarding.next')} onPress={() => void submit()} loading={busy} fullWidth testID="onboarding-next" />}
    >
      <ProfileFields form={form} testID="onboarding" />
      {/* Provisional 18+ gate: SPEC §11 (minimum age) is still an open question. */}
      <CheckRow label={t('onboarding.profile.age')} checked={age} onChange={setAge} testID="onboarding-age" />
      {error ? (
        <Text variant="caption" color="negative" accessibilityRole="alert" testID="onboarding-error">
          {error}
        </Text>
      ) : null}
    </StepFrame>
  );
}
