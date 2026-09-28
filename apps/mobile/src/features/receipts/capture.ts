// Receipt photo capture (F3 step 1): camera and gallery through
// expo-image-picker (camera shots can be cropped on Android/iOS), several
// photos for long receipts, and drag and drop of image files on web. A
// document scanner with edge detection needs a native module and is deferred.
import * as ImagePicker from 'expo-image-picker';
import { useEffect, type RefObject } from 'react';
import { Platform, type View } from 'react-native';

import type { LocalPhoto } from './api';

function fromAsset(asset: ImagePicker.ImagePickerAsset, index: number): LocalPhoto {
  const mime = asset.mimeType ?? (/\.png$/i.test(asset.fileName ?? asset.uri) ? 'image/png' : 'image/jpeg');
  const ext = mime === 'image/png' ? 'png' : mime === 'image/webp' ? 'webp' : 'jpg';
  return { uri: asset.uri, name: asset.fileName ?? `struk-${Date.now()}-${index}.${ext}`, mime, ...(asset.file ? { file: asset.file } : {}) };
}

export type CaptureError = 'camera_denied';

/** Opens the camera; null when cancelled. Throws 'camera_denied'. */
export async function takePhoto(): Promise<LocalPhoto | null> {
  if (Platform.OS !== 'web') {
    const permission = await ImagePicker.requestCameraPermissionsAsync();
    if (!permission.granted) throw new Error('camera_denied' satisfies CaptureError);
  }
  const result = await ImagePicker.launchCameraAsync({
    mediaTypes: ['images'],
    // JPEG (not HEIC) at a size that keeps text sharp.
    quality: 0.85,
    allowsEditing: Platform.OS !== 'web',
    exif: false,
  });
  const asset = result.canceled ? undefined : result.assets[0];
  return asset ? fromAsset(asset, 0) : null;
}

/** Picks up to `limit` photos from the gallery (files on web), top to bottom in selection order. */
export async function pickPhotos(limit: number): Promise<LocalPhoto[]> {
  if (limit <= 0) return [];
  const result = await ImagePicker.launchImageLibraryAsync({
    mediaTypes: ['images'],
    quality: 0.85,
    allowsMultipleSelection: limit > 1,
    selectionLimit: limit,
    orderedSelection: true,
    exif: false,
  });
  return result.canceled ? [] : result.assets.slice(0, limit).map(fromAsset);
}

/**
 * Web only: image files dropped on the view behind `ref` (React Native Web
 * renders a View as a DOM element). `onActive` reports drag-over for styling.
 */
export function useDropZone(ref: RefObject<View | null>, onFiles: (photos: LocalPhoto[]) => void, onActive?: (active: boolean) => void): void {
  useEffect(() => {
    if (Platform.OS !== 'web') return;
    const node = ref.current as unknown as HTMLElement | null;
    if (!node || typeof node.addEventListener !== 'function') return;
    const over = (event: DragEvent) => {
      event.preventDefault();
      onActive?.(true);
    };
    const leave = () => onActive?.(false);
    const drop = (event: DragEvent) => {
      event.preventDefault();
      onActive?.(false);
      const files = Array.from(event.dataTransfer?.files ?? []);
      const photos = files
        .filter((f) => f.type.startsWith('image/'))
        .map((f) => ({ uri: URL.createObjectURL(f), name: f.name || 'struk.jpg', mime: f.type, file: f }));
      if (photos.length > 0) onFiles(photos);
    };
    node.addEventListener('dragover', over);
    node.addEventListener('dragleave', leave);
    node.addEventListener('drop', drop);
    return () => {
      node.removeEventListener('dragover', over);
      node.removeEventListener('dragleave', leave);
      node.removeEventListener('drop', drop);
    };
  }, [ref, onFiles, onActive]);
}
