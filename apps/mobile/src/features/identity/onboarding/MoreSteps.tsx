// Steps 6-8: capture setup per platform (SPEC §3.1 wording for iOS),
// notification permission after an explainer, optional contact discovery,
// then friends or a first circle. Links open the owning streams' screens
// (onboarding detours in the auth gate) and come back here.
import { useT } from '@finly/i18n/react';
import { router } from 'expo-router';
import { useState } from 'react';
import { Platform, View } from 'react-native';

import { enablePush, PUSH_SUPPORTED, type PushState } from '@/features/social/push';
import { errorMessage } from '@/lib/errors';
import { Button, Card, Icon, Text, useTheme, type IconName } from '@/ui';

import { StepFrame, type StepProps } from './StepFrame';

function Hero({ icon }: { icon: IconName }) {
  const { spacing } = useTheme();
  return (
    <View style={{ alignItems: 'center', paddingVertical: spacing.lg }}>
      <Icon name={icon} size={72} color="primary" />
    </View>
  );
}

function useAdvance(next: StepProps['next']) {
  const { t } = useT('identity');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const run = async () => {
    setBusy(true);
    setError(null);
    try {
      await next();
    } catch (e) {
      setError(errorMessage(e, t));
    } finally {
      setBusy(false);
    }
  };
  return { busy, error, run };
}

function ErrorText({ error }: { error: string | null }) {
  return error ? (
    <Text variant="caption" color="negative" accessibilityRole="alert">
      {error}
    </Text>
  ) : null;
}

export function CaptureStep({ index, total, next }: StepProps) {
  const { t } = useT('identity');
  const { busy, error, run } = useAdvance(next);
  const text = Platform.OS === 'android' ? t('onboarding.capture.android') : Platform.OS === 'ios' ? t('onboarding.capture.ios') : t('onboarding.capture.web');
  return (
    <StepFrame
      index={index}
      total={total}
      title={t('onboarding.capture.title')}
      testID="onboarding-capture"
      footer={
        <>
          <Button label={t('onboarding.capture.setup')} icon="flash-outline" onPress={() => router.push('/capture/setup')} fullWidth testID="onboarding-capture-setup" />
          <Button label={t('onboarding.next')} variant="ghost" onPress={() => void run()} loading={busy} fullWidth testID="onboarding-next" />
        </>
      }
    >
      <Hero icon="flash" />
      <Card>
        <Text variant="body" testID="onboarding-capture-platform">
          {text}
        </Text>
      </Card>
      <Text variant="caption" color="textMuted">
        {t('onboarding.capture.noBank')}
      </Text>
      <ErrorText error={error} />
    </StepFrame>
  );
}

export function NotificationsStep({ index, total, next }: StepProps) {
  const { t } = useT('identity');
  const { busy, error, run } = useAdvance(next);
  const [state, setState] = useState<PushState | null>(PUSH_SUPPORTED ? null : 'unsupported');
  const [asking, setAsking] = useState(false);

  const ask = async () => {
    setAsking(true);
    try {
      const result = await enablePush(true);
      setState(result);
      if (result === 'granted') await run();
    } finally {
      setAsking(false);
    }
  };

  const status =
    state === 'granted'
      ? t('onboarding.notifications.enabled')
      : state === 'denied'
        ? t('onboarding.notifications.denied')
        : state === 'unsupported' || state === 'unavailable'
          ? t('onboarding.notifications.unsupported')
          : null;

  return (
    <StepFrame
      index={index}
      total={total}
      title={t('onboarding.notifications.title')}
      body={t('onboarding.notifications.body')}
      testID="onboarding-notifications"
      footer={
        <>
          {PUSH_SUPPORTED && state !== 'granted' && state !== 'denied' ? (
            <Button label={t('onboarding.notifications.enable')} icon="notifications-outline" onPress={() => void ask()} loading={asking} fullWidth testID="onboarding-notifications-enable" />
          ) : null}
          <Button
            label={PUSH_SUPPORTED && state === null ? t('onboarding.later') : t('onboarding.next')}
            variant={PUSH_SUPPORTED && state === null ? 'ghost' : 'primary'}
            onPress={() => void run()}
            loading={busy}
            fullWidth
            testID="onboarding-next"
          />
        </>
      }
    >
      <Hero icon="notifications" />
      {status ? (
        <Card>
          <Text variant="body" testID="onboarding-notifications-status">
            {status}
          </Text>
        </Card>
      ) : null}
      <ErrorText error={error} />
    </StepFrame>
  );
}

export function ContactsStep({ index, total, next }: StepProps) {
  const { t } = useT('identity');
  const { busy, error, run } = useAdvance(next);
  return (
    <StepFrame
      index={index}
      total={total}
      title={t('onboarding.contacts.title')}
      body={t('onboarding.contacts.body')}
      testID="onboarding-contacts"
      footer={
        <>
          <Button label={t('onboarding.contacts.find')} icon="people-outline" onPress={() => router.push('/friends/contacts')} fullWidth testID="onboarding-contacts-find" />
          <Button label={t('onboarding.next')} variant="ghost" onPress={() => void run()} loading={busy} fullWidth testID="onboarding-next" />
        </>
      }
    >
      <Hero icon="people-circle-outline" />
      <ErrorText error={error} />
    </StepFrame>
  );
}

export function SocialStep({ index, total, next, finish }: StepProps) {
  const { t } = useT('identity');
  const [busy, setBusy] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  // Split-bill users meet this step early: then the links are detours and the flow goes on.
  const last = index >= total;
  const go = async (which: string, returnTo?: string) => {
    if (!last && returnTo) {
      router.push(returnTo);
      return;
    }
    setBusy(which);
    setError(null);
    try {
      if (last) await finish(returnTo);
      else await next();
    } catch (e) {
      setError(errorMessage(e, t));
    } finally {
      setBusy(null);
    }
  };
  return (
    <StepFrame
      index={index}
      total={total}
      title={t('onboarding.social.title')}
      body={t('onboarding.social.body')}
      testID="onboarding-social"
      footer={
        last ? (
          <Button label={t('onboarding.social.finish')} onPress={() => void go('finish')} loading={busy === 'finish'} fullWidth testID="onboarding-finish" />
        ) : (
          <Button label={t('onboarding.next')} onPress={() => void go('next')} loading={busy === 'next'} fullWidth testID="onboarding-next" />
        )
      }
    >
      <Hero icon="people" />
      <Button
        label={t('onboarding.social.addFriend')}
        variant="secondary"
        icon="person-add-outline"
        onPress={() => void go('friend', '/friends/add')}
        loading={busy === 'friend'}
        fullWidth
        testID="onboarding-add-friend"
      />
      <Button
        label={t('onboarding.social.createCircle')}
        variant="secondary"
        icon="add-circle-outline"
        onPress={() => void go('circle', '/circles/new')}
        loading={busy === 'circle'}
        fullWidth
        testID="onboarding-create-circle"
      />
      <ErrorText error={error} />
    </StepFrame>
  );
}
