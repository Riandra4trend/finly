// Circle photo: pick from the library (square crop) and upload to /v1/files
// with purpose "circle_photo". Returns the file id and a local preview URI.
import * as ImagePicker from 'expo-image-picker';
import { Platform } from 'react-native';

import { api } from '@/lib/api';

export async function pickAndUploadCirclePhoto(): Promise<{ fileId: string; previewUri: string } | null> {
  const result = await ImagePicker.launchImageLibraryAsync({ mediaTypes: ['images'], allowsEditing: true, aspect: [1, 1], quality: 0.7 });
  const asset = result.canceled ? null : result.assets[0];
  if (!asset) return null;
  const form = new FormData();
  form.append('purpose', 'circle_photo');
  const name = asset.fileName ?? 'circle.jpg';
  if (Platform.OS === 'web') {
    const blob = asset.file ?? (await (await fetch(asset.uri)).blob());
    form.append('file', blob, name);
  } else {
    // React Native's FormData takes { uri, name, type } for files.
    form.append('file', { uri: asset.uri, name, type: asset.mimeType ?? 'image/jpeg' } as unknown as Blob);
  }
  const file = await api.post<{ id: string }>('/v1/files', form, { idempotencyKey: true });
  return { fileId: file.id, previewUri: asset.uri };
}
