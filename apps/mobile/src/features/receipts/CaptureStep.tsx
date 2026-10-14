// Capture (F3 step 1): camera or gallery (drag and drop on web), up to five
// photos for a long receipt (top to bottom). Each photo uploads right away for
// a quality check (too small, blurry, too dark → retake prompt) and a
// duplicate hint. "Proses struk" starts the scan; without a connection the
// capture is queued on the device and processed later.
import { isApiError, NetworkError } from '@finly/api-client';
import { useT } from '@finly/i18n/react';
import { RECEIPT_MAX_PAGES, type ReceiptAiProvider, type ReceiptPhoto, type ReceiptScan } from '@finly/validation';
import { Image } from 'expo-image';
import { useCallback, useEffect, useRef, useState } from 'react';
import { Platform, Pressable, ScrollView, View } from 'react-native';

import { newIdempotencyKey } from '@/lib/api';
import { errorMessage } from '@/lib/errors';
import { Badge, Button, Card, confirm, Icon, IconButton, Text, toast, useTheme } from '@/ui';

import { isSupportedPhoto, receiptsApi, useReceiptEngine, type LocalPhoto } from './api';
import { pickPhotos, takePhoto, useDropZone } from './capture';
import { enqueueCapture } from './queue';

type Source = 'camera' | 'gallery' | 'drop';

interface PhotoEntry {
  key: string;
  local: LocalPhoto;
  source: Source;
  status: 'uploading' | 'ready' | 'offline' | 'failed';
  upload?: ReceiptPhoto;
  error?: string;
}

export interface CaptureStepProps {
  billId: string;
  onStarted: (scan: ReceiptScan) => void;
  onQueued: () => void;
}

let photoCounter = 0;

/** Who reads the photos when the server uses AI (an OpenAI-compatible host is named generically). */
const AI_PROVIDER_NAMES: Partial<Record<ReceiptAiProvider, string>> = { gemini: 'Google Gemini', anthropic: 'Anthropic Claude' };

export function CaptureStep({ billId, onStarted, onQueued }: CaptureStepProps) {
  const { t } = useT('receipts');
  const { colors, spacing, radius } = useTheme();
  const engine = useReceiptEngine();
  const [photos, setPhotosState] = useState<PhotoEntry[]>([]);
  const photosRef = useRef<PhotoEntry[]>([]);
  const [dragging, setDragging] = useState(false);
  const [starting, setStarting] = useState(false);
  const [idempotencyKey, setIdempotencyKey] = useState(() => newIdempotencyKey());
  const dropRef = useRef<View>(null);

  const setPhotos = (fn: (list: PhotoEntry[]) => PhotoEntry[]) => {
    photosRef.current = fn(photosRef.current);
    setPhotosState(photosRef.current);
  };
  const patch = (key: string, next: Partial<PhotoEntry>) => setPhotos((list) => list.map((p) => (p.key === key ? { ...p, ...next } : p)));
  const removePhoto = (key: string) => setPhotos((list) => list.filter((p) => p.key !== key));

  async function upload(entry: PhotoEntry): Promise<void> {
    patch(entry.key, { status: 'uploading', error: undefined });
    try {
      const result = await receiptsApi.uploadPhoto(entry.local);
      patch(entry.key, { status: 'ready', upload: result });
      if (!result.quality.ok) {
        const retake = await confirm({
          title: t('capture.qualityTitle'),
          body: result.quality.issues.map((issue) => t(`capture.issue_${issue}`)).join('\n'),
          confirmLabel: t('capture.retake'),
          cancelLabel: t('capture.keep'),
        });
        if (retake) {
          removePhoto(entry.key);
          if (entry.source !== 'drop') await addFrom(entry.source);
        }
      }
    } catch (error) {
      if (error instanceof NetworkError) patch(entry.key, { status: 'offline' });
      else patch(entry.key, { status: 'failed', error: errorMessage(error, t) });
    }
  }

  function addPhotos(locals: readonly LocalPhoto[], source: Source): void {
    const supported = locals.filter(isSupportedPhoto);
    if (supported.length < locals.length) toast.error(t('capture.unsupported'));
    const room = RECEIPT_MAX_PAGES - photosRef.current.length;
    if (supported.length > room) toast.error(t('capture.tooMany', { count: RECEIPT_MAX_PAGES }));
    const added: PhotoEntry[] = supported.slice(0, Math.max(0, room)).map((local) => {
      photoCounter += 1;
      return { key: `photo-${photoCounter}`, local, source, status: 'uploading' };
    });
    if (added.length === 0) return;
    setPhotos((list) => [...list, ...added]);
    for (const entry of added) void upload(entry);
  }

  async function addFrom(source: Source): Promise<void> {
    try {
      if (source === 'camera') {
        const photo = await takePhoto();
        if (photo) addPhotos([photo], 'camera');
      } else {
        addPhotos(await pickPhotos(RECEIPT_MAX_PAGES - photosRef.current.length), 'gallery');
      }
    } catch (error) {
      toast.error((error as Error).message === 'camera_denied' ? t('capture.cameraDenied') : errorMessage(error, t));
    }
  }

  // Drag and drop (web): a stable handler that calls the latest addPhotos.
  const dropHandler = useRef<(photos: LocalPhoto[]) => void>(() => undefined);
  useEffect(() => {
    dropHandler.current = (dropped) => addPhotos(dropped, 'drop');
  });
  const onDrop = useCallback((dropped: LocalPhoto[]) => dropHandler.current(dropped), []);
  useDropZone(dropRef, onDrop, setDragging);

  const full = photos.length >= RECEIPT_MAX_PAGES;
  const uploading = photos.some((p) => p.status === 'uploading');
  const failed = photos.some((p) => p.status === 'failed');
  const offline = photos.some((p) => p.status === 'offline');
  const duplicates = [
    ...new Map(
      photos
        .flatMap((p) => p.upload?.duplicates ?? [])
        .filter((d) => d.billId && d.billId !== billId)
        .map((d) => [d.billId, d] as const),
    ).values(),
  ];

  const queue = async () => {
    await enqueueCapture(
      billId,
      photos.map((p) => ({ ...p.local, ...(p.upload ? { fileId: p.upload.fileId } : {}) })),
    );
    toast.success(t('capture.queued'));
    onQueued();
  };

  const start = async () => {
    setStarting(true);
    try {
      if (offline) return await queue();
      const fileIds = photos.map((p) => p.upload?.fileId).filter((id): id is string => Boolean(id));
      const scan = await receiptsApi.createScan({ billId, fileIds, notifyWhenDone: false }, idempotencyKey);
      onStarted(scan);
    } catch (error) {
      if (error instanceof NetworkError) return await queue();
      // The API replays stored answers for a key: a new attempt needs a new key.
      if (isApiError(error)) setIdempotencyKey(newIdempotencyKey());
      toast.error(errorMessage(error, t));
    } finally {
      setStarting(false);
    }
  };

  return (
    <View style={{ gap: spacing.md }} testID="receipt-capture">
      <View
        ref={dropRef}
        style={{
          borderWidth: 2,
          borderStyle: 'dashed',
          borderColor: dragging ? colors.primary : colors.border,
          backgroundColor: dragging ? colors.primarySoft : colors.surface,
          borderRadius: radius.lg,
          padding: spacing.lg,
          gap: spacing.md,
        }}
        testID="receipt-dropzone"
      >
        <View style={{ alignItems: 'center', gap: spacing.xs }}>
          <Icon name="receipt-outline" size={36} color="primary" />
          <Text variant="bodyStrong" align="center">
            {t('capture.title')}
          </Text>
          <Text variant="caption" color="textMuted" align="center">
            {Platform.OS === 'web' ? t('capture.hintWeb') : t('capture.hint')}
          </Text>
        </View>
        <Button label={t('capture.camera')} icon="camera-outline" onPress={() => void addFrom('camera')} disabled={full} testID="receipt-capture-camera" />
        <Button label={t('capture.gallery')} icon="images-outline" variant="secondary" onPress={() => void addFrom('gallery')} disabled={full} testID="receipt-capture-gallery" />
      </View>

      <Card>
        <View style={{ gap: spacing.xs }}>
          <Text variant="label">{t('capture.tipsTitle')}</Text>
          <Text variant="caption" color="textMuted">
            {t('capture.tips')}
          </Text>
        </View>
      </Card>

      {engine.data?.mode === 'ai' ? (
        <View style={{ flexDirection: 'row', gap: spacing.sm, alignItems: 'flex-start' }} testID="receipt-ai-notice">
          <Icon name="sparkles-outline" size={18} color="info" />
          <Text variant="caption" color="textMuted" style={{ flex: 1 }}>
            {engine.data.provider && AI_PROVIDER_NAMES[engine.data.provider]
              ? t('capture.aiNotice', { provider: AI_PROVIDER_NAMES[engine.data.provider] })
              : t('capture.aiNoticeGeneric')}
          </Text>
        </View>
      ) : null}

      {photos.length > 0 ? (
        <View style={{ gap: spacing.sm }}>
          <Text variant="label" color="textMuted">
            {t('capture.photos', { count: photos.length, max: RECEIPT_MAX_PAGES })}
          </Text>
          <ScrollView horizontal contentContainerStyle={{ gap: spacing.sm }} testID="receipt-photos">
            {photos.map((p, index) => (
              <View key={p.key} style={{ width: 112, gap: spacing.xs }} testID={`receipt-photo-${index}`}>
                <View style={{ borderRadius: radius.md, overflow: 'hidden', borderWidth: 1, borderColor: colors.border }}>
                  <Image source={{ uri: p.local.uri }} style={{ width: 112, height: 150 }} contentFit="cover" accessibilityLabel={t('capture.photoLabel', { n: index + 1 })} />
                  <View style={{ position: 'absolute', top: 4, right: 4, backgroundColor: colors.surface, borderRadius: radius.pill }}>
                    <IconButton icon="close" size={18} accessibilityLabel={t('capture.remove', { n: index + 1 })} onPress={() => removePhoto(p.key)} testID={`receipt-photo-remove-${index}`} />
                  </View>
                </View>
                <PhotoStatus entry={p} onRetry={() => void upload(p)} />
              </View>
            ))}
          </ScrollView>
        </View>
      ) : null}

      {duplicates.length > 0 ? (
        <Card testID="receipt-duplicate-warning">
          <View style={{ flexDirection: 'row', gap: spacing.sm, alignItems: 'center' }}>
            <Icon name="copy-outline" color="warning" />
            <Text variant="bodyStrong">{t('duplicate.title')}</Text>
          </View>
          {duplicates.map((d) => (
            <Text key={d.scanId} variant="caption" color="textMuted">
              {t('duplicate.body', { title: d.billTitle ?? '' })}
            </Text>
          ))}
        </Card>
      ) : null}

      <Button
        label={offline ? t('capture.saveOffline') : t('capture.process', { count: photos.length })}
        icon="sparkles-outline"
        onPress={() => void start()}
        disabled={photos.length === 0 || uploading || failed}
        loading={starting}
        testID="receipt-capture-process"
      />
      {failed ? (
        <Text variant="caption" color="negative" accessibilityRole="alert">
          {t('capture.removeFailed')}
        </Text>
      ) : null}
    </View>
  );
}

function PhotoStatus({ entry, onRetry }: { entry: PhotoEntry; onRetry: () => void }) {
  const { t } = useT('receipts');
  if (entry.status === 'uploading') return <Badge label={t('capture.uploading')} tone="info" />;
  if (entry.status === 'offline') return <Badge label={t('capture.offline')} tone="warning" />;
  if (entry.status === 'failed') {
    return (
      <Pressable accessibilityRole="button" accessibilityLabel={t('common:actions.retry')} onPress={onRetry} testID="receipt-photo-retry">
        <Badge label={t('capture.failed')} tone="negative" />
        {entry.error ? (
          <Text variant="small" color="negative">
            {entry.error}
          </Text>
        ) : null}
      </Pressable>
    );
  }
  const issues = entry.upload?.quality.issues ?? [];
  return issues.length > 0 ? <Badge label={t(`capture.badge_${issues[0]}`)} tone="warning" /> : <Badge label={t('capture.ready')} tone="positive" />;
}
