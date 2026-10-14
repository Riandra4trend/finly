// Offline outbox for manual transactions (F10, SPEC §4). A save that fails
// with a network error is kept on the device and retried when the app is
// online again. Each item keeps its Idempotency-Key and the transaction's
// client id, so a retry never creates a second transaction (the server also
// dedupes by client id). Items live in the app's storage wrapper (secure
// storage on native, localStorage on web), one key per item plus an index,
// and are cleared on sign-out.
import { PROBLEM_CODE, type TransactionCreateInput } from '@finly/validation';
import { useEffect } from 'react';
import { AppState, Platform } from 'react-native';
import { create } from 'zustand';

import { ApiError, api, NetworkError } from '@/lib/api';
import { errorMessage } from '@/lib/errors';
import { t } from '@/lib/i18n';
import { storage } from '@/lib/storage';
import { currentUserId, useAuthStore } from '@/stores/auth';
import { toast } from '@/ui';

import { invalidateMoney } from './api';

export interface OutboxItem {
  /** The transaction's client id. */
  id: string;
  idempotencyKey: string;
  /** The signed-in user who queued it; other users never send it. */
  userId: string | null;
  body: TransactionCreateInput;
  createdAt: string;
  attempts: number;
}

const INDEX_KEY = 'money.outbox';
const itemKey = (id: string) => `money.outbox.${id}`;
const MAX_ITEMS = 40;

interface OutboxState {
  items: OutboxItem[];
  loaded: boolean;
  flushing: boolean;
}

export const useOutbox = create<OutboxState>()(() => ({ items: [], loaded: false, flushing: false }));

async function persistIndex(items: OutboxItem[]): Promise<void> {
  await storage.setJson(
    INDEX_KEY,
    items.map((i) => i.id),
  );
}

async function load(): Promise<void> {
  if (useOutbox.getState().loaded) return;
  const ids = (await storage.getJson<string[]>(INDEX_KEY)) ?? [];
  const items: OutboxItem[] = [];
  for (const id of ids) {
    const item = await storage.getJson<OutboxItem>(itemKey(id));
    if (item) items.push(item);
  }
  useOutbox.setState({ items, loaded: true });
}

async function remove(id: string): Promise<void> {
  const items = useOutbox.getState().items.filter((i) => i.id !== id);
  useOutbox.setState({ items });
  await storage.remove(itemKey(id));
  await persistIndex(items);
}

/** Queues a transaction that could not be sent. */
export async function enqueueTransaction(body: TransactionCreateInput, idempotencyKey: string): Promise<void> {
  await load();
  const current = useOutbox.getState().items;
  if (current.some((i) => i.id === body.id)) return;
  const item: OutboxItem = { id: body.id, idempotencyKey, userId: currentUserId(), body, createdAt: new Date().toISOString(), attempts: 0 };
  const items = [...current, item].slice(-MAX_ITEMS);
  useOutbox.setState({ items });
  await storage.setJson(itemKey(item.id), item);
  await persistIndex(items);
}

/** Sends queued transactions in order; stops at the first network failure. */
export async function flushOutbox(): Promise<void> {
  if (useAuthStore.getState().status !== 'signedIn') return;
  await load();
  const state = useOutbox.getState();
  if (state.flushing || state.items.length === 0) return;
  useOutbox.setState({ flushing: true });
  let sent = 0;
  try {
    const me = currentUserId();
    for (const item of [...useOutbox.getState().items]) {
      if (item.userId !== me) {
        // Queued by another account on this device: never send it as this user.
        await remove(item.id);
        continue;
      }
      try {
        await api.post('/v1/transactions', item.body, { idempotencyKey: item.idempotencyKey });
        await remove(item.id);
        sent += 1;
      } catch (error) {
        if (error instanceof NetworkError) break;
        if (error instanceof ApiError && (error.code === PROBLEM_CODE.REQUEST_IN_PROGRESS || error.status >= 500 || error.status === 401)) break;
        // The server refused it (for example an archived account): drop it and tell the user.
        await remove(item.id);
        toast.error(errorMessage(error));
      }
    }
  } finally {
    useOutbox.setState({ flushing: false });
  }
  if (sent > 0) await invalidateMoney();
}

async function clearAll(): Promise<void> {
  const ids = (await storage.getJson<string[]>(INDEX_KEY)) ?? useOutbox.getState().items.map((i) => i.id);
  for (const id of ids) await storage.remove(itemKey(id));
  await storage.remove(INDEX_KEY);
  useOutbox.setState({ items: [], loaded: false });
}

/**
 * Keeps the outbox moving while mounted: flushes on mount, every 20 seconds
 * while items wait, when the app becomes active and when the browser goes
 * online. Clears the outbox on sign-out. Mount it on screens that are usually
 * open (Beranda widget, Transaksi).
 */
export function useOutboxSync(): void {
  const status = useAuthStore((s) => s.status);
  const pending = useOutbox((s) => s.items.length);

  useEffect(() => {
    if (status === 'signedIn') void flushOutbox();
    if (status === 'signedOut') void clearAll();
  }, [status]);

  useEffect(() => {
    if (status !== 'signedIn' || pending === 0) return undefined;
    const timer = setInterval(() => void flushOutbox(), 20_000);
    return () => clearInterval(timer);
  }, [status, pending]);

  useEffect(() => {
    const sub = AppState.addEventListener('change', (next) => {
      if (next === 'active') void flushOutbox();
    });
    let removeOnline: (() => void) | undefined;
    if (Platform.OS === 'web' && typeof window !== 'undefined') {
      const onOnline = () => void flushOutbox();
      window.addEventListener('online', onOnline);
      removeOnline = () => window.removeEventListener('online', onOnline);
    }
    return () => {
      sub.remove();
      removeOnline?.();
    };
  }, []);
}

/** A human label for a queued item's age, for the pending list. */
export function outboxLabel(): string {
  return t('money:badges.pending');
}
