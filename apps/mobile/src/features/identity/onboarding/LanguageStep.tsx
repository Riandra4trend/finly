import { useT } from '@finly/i18n/react';
import { useState } from 'react';

import { auth } from '@/lib/api';
import { errorMessage } from '@/lib/errors';
import { useAuthStore } from '@/stores/auth';
import { useUiStore } from '@/stores/ui';
import { Button, Card, Divider, Icon, ListItem, Text } from '@/ui';

import { StepFrame, type StepProps } from './StepFrame';

export function LanguageStep({ index, total, next }: StepProps) {
  const { t } = useT('identity');
  const locale = useUiStore((s) => s.locale);
  const setLocale = useUiStore((s) => s.setLocale);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const submit = async () => {
    setBusy(true);
    setError(null);
    try {
      const me = await auth.updateMe({ locale });
      await useAuthStore.getState().setUser({ ...useAuthStore.getState().user, ...me });
      await next();
    } catch (e) {
      setError(errorMessage(e, t));
    } finally {
      setBusy(false);
    }
  };

  const option = (value: 'id' | 'en', label: string) => (
    <ListItem
      title={label}
      left="language-outline"
      right={locale === value ? <Icon name="checkmark-circle" size={22} color="primary" /> : undefined}
      onPress={() => setLocale(value)}
      accessibilityLabel={label}
      testID={`onboarding-lang-${value}`}
    />
  );

  return (
    <StepFrame
      index={index}
      total={total}
      title={t('onboarding.language.title')}
      body={t('onboarding.language.body')}
      testID="onboarding-language"
      footer={<Button label={t('onboarding.next')} onPress={() => void submit()} loading={busy} fullWidth testID="onboarding-next" />}
    >
      <Card padded={false}>
        {option('id', 'Bahasa Indonesia')}
        <Divider />
        {option('en', 'English')}
      </Card>
      {error ? (
        <Text variant="caption" color="negative" accessibilityRole="alert">
          {error}
        </Text>
      ) : null}
    </StepFrame>
  );
}
