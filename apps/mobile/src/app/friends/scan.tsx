// Scan a Finly QR code (add-friend or circle invite). Native: camera. Web:
// paste the code or link (also available on native).
import { useT } from '@finly/i18n/react';
import { router } from 'expo-router';
import { useState } from 'react';
import { Platform } from 'react-native';

import { parseFinlyCode, routeForCode } from '@/features/social/links';
import { QrScanner } from '@/features/social/QrScanner';
import { Button, SectionHeader, Screen, Text, TextField, toast } from '@/ui';

export default function ScanScreen() {
  const { t } = useT('social');
  const [value, setValue] = useState('');
  const [error, setError] = useState<string | null>(null);

  const open = (raw: string): boolean => {
    const code = parseFinlyCode(raw);
    if (!code) return false;
    router.replace(routeForCode(code, 'friend'));
    return true;
  };

  const onScan = (data: string) => {
    if (!open(data)) toast.error(t('scan.unknown'));
  };

  const submit = () => {
    if (!open(value)) setError(t('scan.unknown'));
  };

  return (
    <Screen title={t('scan.title')} back="/friends/add" testID="friends-scan-screen">
      {Platform.OS !== 'web' ? <QrScanner onScan={onScan} /> : null}
      <SectionHeader title={t('scan.pasteTitle')} />
      <Text variant="caption" color="textMuted">
        {t('scan.pasteHint')}
      </Text>
      <TextField
        label={t('scan.pasteLabel')}
        value={value}
        onChangeText={(v) => {
          setValue(v);
          setError(null);
        }}
        autoCapitalize="none"
        autoCorrect={false}
        error={error}
        onSubmitEditing={submit}
        testID="scan-paste"
      />
      <Button label={t('scan.submit')} onPress={submit} testID="scan-submit" />
    </Screen>
  );
}
