// Step 4: the goal choice orders the next steps (onboardingSequence).
import { useT } from '@finly/i18n/react';
import type { OnboardingGoal } from '@finly/validation';
import { useState } from 'react';

import { errorMessage } from '@/lib/errors';
import { Button, Text } from '@/ui';

import { CheckRow, StepFrame, type StepProps } from './StepFrame';

export function GoalsStep({ index, total, next, goals: initial }: StepProps & { goals: OnboardingGoal[] }) {
  const { t } = useT('identity');
  const [goals, setGoals] = useState<OnboardingGoal[]>(initial.length > 0 ? initial : []);
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);

  const toggle = (goal: OnboardingGoal, on: boolean) => {
    setError(null);
    setGoals((current) => (on ? [...current.filter((g) => g !== goal), goal] : current.filter((g) => g !== goal)));
  };

  const submit = async () => {
    if (goals.length === 0) {
      setError(t('onboarding.goals.pickOne'));
      return;
    }
    setBusy(true);
    try {
      await next({ goals });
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
      title={t('onboarding.goals.title')}
      body={t('onboarding.goals.body')}
      testID="onboarding-goals"
      footer={<Button label={t('onboarding.next')} onPress={() => void submit()} loading={busy} fullWidth testID="onboarding-next" />}
    >
      <CheckRow
        label={t('onboarding.goals.autoCapture')}
        hint={t('onboarding.goals.autoCaptureHint')}
        checked={goals.includes('auto_capture')}
        onChange={(on) => toggle('auto_capture', on)}
        testID="onboarding-goal-auto_capture"
      />
      <CheckRow
        label={t('onboarding.goals.splitBill')}
        hint={t('onboarding.goals.splitBillHint')}
        checked={goals.includes('split_bill')}
        onChange={(on) => toggle('split_bill', on)}
        testID="onboarding-goal-split_bill"
      />
      {error ? (
        <Text variant="caption" color="negative" accessibilityRole="alert">
          {error}
        </Text>
      ) : null}
    </StepFrame>
  );
}
