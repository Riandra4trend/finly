// First-run flow (F9): language, profile (+18+ confirmation), PIN and
// biometrics, goals (which order the rest), accounts, capture setup,
// notifications, contacts, friends or a first circle. The step lives on the
// server (GET/PUT /v1/me/onboarding), so the flow resumes on any device.
import { onboardingSequence, nextOnboardingStep, type OnboardingState, type OnboardingStep, type OnboardingUpdate } from '@finly/validation';
import { useEffect } from 'react';

import { useOtpFlow } from '@/features/auth/session';
import { identityApi, identityKeys, refreshMe, useOnboardingState } from '@/features/identity/api';
import { AccountsStep } from '@/features/identity/onboarding/AccountsStep';
import { GoalsStep } from '@/features/identity/onboarding/GoalsStep';
import { LanguageStep } from '@/features/identity/onboarding/LanguageStep';
import { CaptureStep, ContactsStep, NotificationsStep, SocialStep } from '@/features/identity/onboarding/MoreSteps';
import { PinStep } from '@/features/identity/onboarding/PinStep';
import { ProfileStep } from '@/features/identity/onboarding/ProfileStep';
import type { StepProps } from '@/features/identity/onboarding/StepFrame';
import { queryClient } from '@/lib/queryClient';
import { ErrorState, LoadingState, Screen } from '@/ui';

async function save(update: OnboardingUpdate): Promise<OnboardingState> {
  const state = await identityApi.updateOnboarding(update);
  queryClient.setQueryData(identityKeys.onboarding, state);
  return state;
}

let finishing: Promise<void> | null = null;

/** Ends the flow on the server (which sets onboardingCompleted), then lets the auth gate move on. One at a time. */
function finishOnboarding(returnTo?: string): Promise<void> {
  if (returnTo) useOtpFlow.getState().setReturnTo(returnTo);
  finishing ??= (async () => {
    try {
      await save({ completeStep: 'done', step: 'done' });
      await refreshMe();
    } finally {
      finishing = null;
    }
  })();
  return finishing;
}

export default function OnboardingScreen() {
  const query = useOnboardingState();
  const state = query.data;

  // Resumed after the last step (for example the app closed while finishing).
  useEffect(() => {
    if (state?.step === 'done') void finishOnboarding().catch(() => undefined);
  }, [state?.step]);

  if (query.isLoading) {
    return (
      <Screen testID="onboarding-screen">
        <LoadingState />
      </Screen>
    );
  }
  if (!state) {
    return (
      <Screen testID="onboarding-screen">
        <ErrorState error={query.error} onRetry={() => void query.refetch()} />
      </Screen>
    );
  }

  const steps = onboardingSequence(state.goals).filter((s) => s !== 'done');
  const step: OnboardingStep = state.step === 'done' ? 'social' : state.step;
  const props: StepProps = {
    index: Math.max(1, steps.indexOf(step) + 1),
    total: steps.length,
    next: async (extra = {}) => {
      const goals = extra.goals ?? state.goals;
      const target = nextOnboardingStep(step, goals);
      if (target === 'done') {
        await save({ ...extra, completeStep: step });
        await finishOnboarding();
        return;
      }
      await save({ ...extra, completeStep: step, step: target });
    },
    finish: finishOnboarding,
  };

  switch (step) {
    case 'language':
      return <LanguageStep key={step} {...props} />;
    case 'profile':
      return <ProfileStep key={step} {...props} ageConfirmed={state.ageConfirmed} />;
    case 'pin':
      return <PinStep key={step} {...props} />;
    case 'goals':
      return <GoalsStep key={step} {...props} goals={state.goals} />;
    case 'accounts':
      return <AccountsStep key={step} {...props} />;
    case 'capture':
      return <CaptureStep key={step} {...props} />;
    case 'notifications':
      return <NotificationsStep key={step} {...props} />;
    case 'contacts':
      return <ContactsStep key={step} {...props} />;
    default:
      return <SocialStep key={step} {...props} />;
  }
}
