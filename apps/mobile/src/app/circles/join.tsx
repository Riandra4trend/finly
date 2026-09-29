// Join a circle by pasting an invite link or code (opens the invite landing).
import { useT } from '@finly/i18n/react';
import { router } from 'expo-router';
import { useState } from 'react';

import { parseFinlyCode, routeForCode } from '@/features/social/links';
import { Button, Screen, Text, TextField } from '@/ui';

export default function JoinCircleScreen() {
  const { t } = useT('social');
  const [value, setValue] = useState('');
  const [error, setError] = useState<string | null>(null);

  const submit = () => {
    const code = parseFinlyCode(value);
    if (!code) {
      setError(t('join.invalid'));
      return;
    }
    router.push(routeForCode(code, 'invite') as '/circle');
  };

  return (
    <Screen
      title={t('join.title')}
      back="/circle"
      testID="circle-join-screen"
      footer={
        <>
          <Button label={t('join.submit')} onPress={submit} fullWidth testID="circle-join-submit" />
          <Button label={t('join.scan')} icon="qr-code-outline" variant="secondary" onPress={() => router.push('/friends/scan')} fullWidth />
        </>
      }
    >
      <Text variant="body" color="textMuted">
        {t('join.body')}
      </Text>
      <TextField
        label={t('join.label')}
        value={value}
        onChangeText={(v) => {
          setValue(v);
          setError(null);
        }}
        autoCapitalize="none"
        autoCorrect={false}
        error={error}
        onSubmitEditing={submit}
        testID="circle-join-input"
      />
    </Screen>
  );
}
