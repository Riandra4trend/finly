// Offline capture queue (F3: "captures taken offline queue and notify when
// ready"). A receipt photographed without a connection is kept on the device
// and sent when the API is reachable again; the scan is then created with
// notifyWhenDone, so an in-app notification says when it is ready to review.
// Storage: ./queueStore (web: this tab's memory; native: app documents).
import { isApiError, newIdempotencyKey, NetworkError } from '@finly/api-client';
import { useSyncExternalStore } from 'react';

import { t } from '@/lib/i18n';
import { toast } from '@/ui';

import { receiptsApi, type LocalPhoto } from './api';
import { deletePhoto, keepPhoto, loadIndex, PERSISTENT, saveIndex } from './queueStore';

export interface QueuedPhoto extends LocalPhoto {
  /** Set once uploaded (POST /v1/receipts/photos). */
  fileId?: string;
}

export interface QueuedCapture {
  id: string;
  billId: string;
  createdAt: string;
  attempts: number;
  photos: QueuedPhoto[];
}

const RETRY_MS = 20_000;
const MAX_ATTEMPTS = 3;
const GONE = new Set(['bill_not_found', 'bill_not_draft', 'file_not_found', 'not_found']);

let items: QueuedCapture[] = [];
let loaded: Promise<void> | null = null;
let running = false;
let timer: ReturnType<typeof setInterval> | null = null;
const listeners = new Set<() => void>();

function setItems(next: QueuedCapture[]): void {
  items = next;
  // Blobs (web) are never written; native photos are files by URI.
  if (PERSISTENT) saveIndex(items.map((c) => ({ ...c, photos: c.photos.map(({ file: _file, ...p }) => p) })));
  for (const listener of listeners) listener();
}

function isCapture(value: unknown): value is QueuedCapture {
  const c = value as QueuedCapture;
  return typeof c === 'object' && c !== null && typeof c.id === 'string' && typeof c.billId === 'string' && Array.isArray(c.photos);
}

function load(): Promise<void> {
  loaded ??= loadIndex().then((data) => {
    if (Array.isArray(data)) {
      const restored = data.filter(isCapture);
      if (restored.length > 0) setItems([...restored, ...items.filter((c) => !restored.some((r) => r.id === c.id))]);
    }
  });
  return loaded;
}

function remove(id: string): void {
  const capture = items.find((c) => c.id === id);
  for (const photo of capture?.photos ?? []) deletePhoto(photo.uri);
  setItems(items.filter((c) => c.id !== id));
}

/** Keeps a capture for later (native photos are copied into the app's storage). */
export async function enqueueCapture(billId: string, photos: readonly QueuedPhoto[]): Promise<void> {
  await load();
  const id = newIdempotencyKey();
  const stored: QueuedPhoto[] = [];
  for (const [i, photo] of photos.entries()) {
    const ext = photo.mime === 'image/png' ? 'png' : photo.mime === 'image/webp' ? 'webp' : 'jpg';
    stored.push(photo.fileId ? { ...photo } : { ...photo, uri: await keepPhoto(photo.uri, `${id}-${i}.${ext}`) });
  }
  setItems([...items, { id, billId, createdAt: new Date().toISOString(), attempts: 0, photos: stored }]);
  startQueueRunner();
}

/** Sends queued captures; stops at the first network error (still offline). Returns how many scans started. */
export async function processQueue(): Promise<number> {
  await load();
  if (running || items.length === 0) return 0;
  running = true;
  let started = 0;
  try {
    for (const capture of [...items]) {
      try {
        const photos = [...capture.photos];
        for (const [i, photo] of photos.entries()) {
          if (photo.fileId) continue;
          const uploaded = await receiptsApi.uploadPhoto(photo);
          photos[i] = { ...photo, fileId: uploaded.fileId };
          setItems(items.map((c) => (c.id === capture.id ? { ...c, photos } : c)));
        }
        await receiptsApi.createScan(
          { billId: capture.billId, fileIds: photos.map((p) => p.fileId ?? ''), notifyWhenDone: true },
          `receipt-queue:${capture.id}`,
        );
        remove(capture.id);
        started += 1;
      } catch (error) {
        if (error instanceof NetworkError) break;
        const attempts = capture.attempts + 1;
        if ((isApiError(error) && GONE.has(error.code)) || attempts >= MAX_ATTEMPTS) {
          remove(capture.id);
          toast.error(t('receipts:queue.dropped'));
        } else {
          setItems(items.map((c) => (c.id === capture.id ? { ...c, attempts } : c)));
        }
      }
    }
  } finally {
    running = false;
  }
  if (started > 0) toast.success(t('receipts:queue.sent', { count: started }));
  return started;
}

/** Sends now and then every 20 s while something is queued (Beranda widget, scan screen). */
export function startQueueRunner(): void {
  void load().then(() => {
    if (items.length > 0) void processQueue();
  });
  if (timer) return;
  timer = setInterval(() => {
    if (items.length > 0) void processQueue();
  }, RETRY_MS);
}

function subscribe(listener: () => void): () => void {
  listeners.add(listener);
  return () => {
    listeners.delete(listener);
  };
}

export function useReceiptQueue(): QueuedCapture[] {
  return useSyncExternalStore(subscribe, () => items, () => items);
}
