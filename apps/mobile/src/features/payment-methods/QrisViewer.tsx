// Full-screen QRIS view (F5 "other methods"): the original uploaded image,
// never re-rendered or modified, on a white background for scanning, with a
// save button (web download; native share sheet).
import { useT } from '@finly/i18n/react';
import { useState } from 'react';
import { Image, Modal, StyleSheet, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { errorMessage } from '@/lib/errors';
import { Button, IconButton, Text, toast } from '@/ui';

import { saveImage } from './saveImage';

export function QrisViewer({ url, title, hint, onClose }: { url: string | null; title: string; hint?: string; onClose: () => void }) {
  const { t } = useT('settlement');
  const insets = useSafeAreaInsets();
  const [saving, setSaving] = useState(false);
  const save = async () => {
    if (!url) return;
    setSaving(true);
    try {
      await saveImage(url, 'qris.png');
      toast.success(t('settle.qrisSaved'));
    } catch (e) {
      toast.error(errorMessage(e, t));
    } finally {
      setSaving(false);
    }
  };
  return (
    <Modal visible={Boolean(url)} onRequestClose={onClose} animationType="fade" transparent={false}>
      <View style={[styles.root, { paddingTop: insets.top + 8, paddingBottom: insets.bottom + 16 }]} testID="qris-viewer">
        <View style={styles.header}>
          <Text variant="subheading" style={styles.dark} numberOfLines={1}>
            {title}
          </Text>
          <IconButton icon="close" accessibilityLabel={t('common:actions.close')} onPress={onClose} testID="qris-viewer-close" />
        </View>
        {url ? <Image source={{ uri: url }} style={styles.image} resizeMode="contain" accessibilityLabel={title} testID="qris-viewer-image" /> : null}
        {hint ? (
          <Text variant="caption" align="center" style={styles.dark}>
            {hint}
          </Text>
        ) : null}
        <Button label={t('settle.qrisSave')} icon="download-outline" variant="secondary" loading={saving} onPress={() => void save()} testID="qris-viewer-save" />
      </View>
    </Modal>
  );
}

const styles = StyleSheet.create({
  // QR codes scan best dark-on-white in both themes.
  root: { flex: 1, backgroundColor: '#FFFFFF', paddingHorizontal: 16, gap: 16 },
  header: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', gap: 8 },
  dark: { color: '#111111', flexShrink: 1 },
  image: { flex: 1, width: '100%' },
});
