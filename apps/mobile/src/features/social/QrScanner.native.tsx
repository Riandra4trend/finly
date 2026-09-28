// QR scanner on Android and iOS (expo-camera). Web uses QrScanner.tsx
// (no camera; the scan screen offers pasting the code instead).
import { useT } from '@finly/i18n/react';
import { CameraView, useCameraPermissions } from 'expo-camera';
import { useRef } from 'react';
import { StyleSheet, View } from 'react-native';

import { Button, Card, LoadingState, Text, useTheme } from '@/ui';

export function QrScanner({ onScan }: { onScan: (data: string) => void }) {
  const { t } = useT('social');
  const { radius, spacing } = useTheme();
  const [permission, requestPermission] = useCameraPermissions();
  const locked = useRef(false);

  if (!permission) return <LoadingState />;
  if (!permission.granted) {
    return (
      <Card>
        <View style={{ gap: spacing.md }}>
          <Text variant="body">{t('scan.permission')}</Text>
          <Button label={t('scan.allow')} icon="camera-outline" onPress={() => void requestPermission()} testID="scan-allow-camera" />
        </View>
      </Card>
    );
  }
  return (
    <View style={[styles.frame, { borderRadius: radius.lg }]} testID="scan-camera">
      <CameraView
        style={StyleSheet.absoluteFill}
        facing="back"
        barcodeScannerSettings={{ barcodeTypes: ['qr'] }}
        onBarcodeScanned={({ data }) => {
          if (locked.current) return;
          locked.current = true;
          onScan(data);
          setTimeout(() => {
            locked.current = false;
          }, 2000);
        }}
      />
    </View>
  );
}

const styles = StyleSheet.create({
  frame: { width: '100%', aspectRatio: 1, overflow: 'hidden' },
});
