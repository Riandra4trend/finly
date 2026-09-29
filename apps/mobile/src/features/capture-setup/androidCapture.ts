// Android notification capture, app side: keeps the native allowlist in step
// with the server's source registry, drains the native queue, parses each
// text on the device (@finly/parsers through capture-core's pipeline) and
// uploads candidates to POST /v1/captures:batch, then acknowledges the queue.
// Runs on start, on foreground, on every capture event while the app runs and
// every 60 s while it is open. Reports listener health to the server and asks
// the system to rebind a listener that has access but is not bound.
// On iOS, web and builds without the native module everything here is a no-op.
import type { CaptureCandidateInputRaw, CaptureChannel, CaptureTransparency } from '@finly/validation';
import { useEffect } from 'react';
import { AppState } from 'react-native';
import { create } from 'zustand';

import { captureApi, invalidateCapture } from '@/features/capture/api';
import { getCaptureRegistry, prepareCapture } from '@/features/capture/pipeline';
import { api, newIdempotencyKey, NetworkError } from '@/lib/api';
import { useAuthStore } from '@/stores/auth';

import { NotificationCapture, type NativeCaptureStatus } from '../../../modules/notification-capture';
import { captureSetupApi } from './api';

export const nativeCaptureAvailable = NotificationCapture !== null;

interface CaptureState {
  status: NativeCaptureStatus | null;
  lastSyncAt: number | null;
  lastUploaded: number;
  /** A self-test notification came back through the listener (epoch ms). */
  selfTestSeenAt: number | null;
  setStatus: (status: NativeCaptureStatus | null) => void;
}

export const useAndroidCapture = create<CaptureState>()((set) => ({
  status: null,
  lastSyncAt: null,
  lastUploaded: 0,
  selfTestSeenAt: null,
  setStatus: (status) => set({ status }),
}));

let running: Promise<void> | null = null;
let lastHealthKey = '';
let lastHealthAt = 0;

export async function refreshNativeStatus(): Promise<NativeCaptureStatus | null> {
  if (!NotificationCapture) return null;
  try {
    const status = await NotificationCapture.getStatus();
    useAndroidCapture.getState().setStatus(status);
    return status;
  } catch {
    return null;
  }
}

async function reportHealth(status: NativeCaptureStatus): Promise<void> {
  const input = {
    permissionGranted: status.accessGranted,
    listenerConnected: status.listenerConnected,
    lowRamDevice: status.lowRamUnsupported,
    manufacturer: status.manufacturer.slice(0, 40),
  };
  const key = JSON.stringify(input);
  // Changes are reported at once; the same state at most every 10 minutes.
  if (key === lastHealthKey && Date.now() - lastHealthAt < 10 * 60_000) return;
  try {
    await captureSetupApi.reportAndroidHealth(input);
    lastHealthKey = key;
    lastHealthAt = Date.now();
    void invalidateCapture();
  } catch {
    // Offline: the next run reports it.
  }
}

async function pausedChannels(): Promise<Set<CaptureChannel> | null> {
  try {
    const data = await api.get<CaptureTransparency>('/v1/capture-channels');
    return new Set(data.channels.filter((c) => c.paused).map((c) => c.channel));
  } catch {
    return null;
  }
}

async function drainQueue(timeZone: string | null | undefined): Promise<number> {
  const native = NotificationCapture;
  if (!native) return 0;
  const registry = await getCaptureRegistry();
  await native.setAllowlist(registry.sources.filter((s) => s.enabled).flatMap((s) => s.androidPackages));
  const items = await native.peekQueue();
  if (items.length === 0) return 0;
  const paused = await pausedChannels();
  if (!paused) return 0; // offline: keep everything queued on the device

  const ack: string[] = [];
  const upload: { itemId: string; candidate: CaptureCandidateInputRaw }[] = [];
  for (const item of items) {
    if (item.selfTest) {
      useAndroidCapture.setState({ selfTestSeenAt: Date.now() });
      ack.push(item.id);
      continue;
    }
    const { candidate } = prepareCapture(
      {
        text: item.text ?? '',
        title: item.title,
        channel: 'android_notification',
        packageName: item.packageName,
        receivedAt: new Date(item.postedAt || Date.now()).toISOString(),
        timeZone,
      },
      registry,
      paused,
    );
    // Dropped (not allowlisted, paused) and unreadable texts are acknowledged and never uploaded.
    if (candidate) upload.push({ itemId: item.id, candidate });
    else ack.push(item.id);
  }

  let uploaded = 0;
  for (let i = 0; i < upload.length; i += 100) {
    const chunk = upload.slice(i, i + 100);
    try {
      await captureApi.batch(
        chunk.map((c) => c.candidate),
        newIdempotencyKey(),
      );
      ack.push(...chunk.map((c) => c.itemId));
      uploaded += chunk.length;
    } catch (error) {
      if (error instanceof NetworkError) break; // retried on the next run with the same texts
      ack.push(...chunk.map((c) => c.itemId)); // rejected by validation: would never succeed
    }
  }
  if (ack.length) await native.ackQueue(ack);
  if (uploaded) void invalidateCapture();
  return uploaded;
}

/** One sync run (single-flight). */
export function syncAndroidCapture(): Promise<void> {
  if (!NotificationCapture) return Promise.resolve();
  if (running) return running;
  running = (async () => {
    try {
      if (useAuthStore.getState().status !== 'signedIn') return;
      let status = await refreshNativeStatus();
      if (!status || !status.enabled) return;
      if (status.accessGranted && !status.listenerConnected && !status.lowRamUnsupported) {
        await NotificationCapture?.requestRebind();
        await new Promise((resolve) => setTimeout(resolve, 1500));
        status = (await refreshNativeStatus()) ?? status;
      }
      await reportHealth(status);
      const uploaded = await drainQueue(useAuthStore.getState().user?.timezone);
      useAndroidCapture.setState((s) => ({ lastSyncAt: Date.now(), lastUploaded: s.lastUploaded + uploaded }));
      await refreshNativeStatus();
    } catch {
      // Never surface sync errors; the next run retries. Nothing is logged (captured text).
    } finally {
      running = null;
    }
  })();
  return running;
}

/** Mount once (Beranda and the setup screen): runs the sync on start, foreground, capture events and every minute. */
export function useAndroidCaptureSync(): void {
  const signedIn = useAuthStore((s) => s.status === 'signedIn');
  useEffect(() => {
    const native = NotificationCapture;
    if (!native || !signedIn) return;
    void syncAndroidCapture();
    const appState = AppState.addEventListener('change', (state) => {
      if (state === 'active') void syncAndroidCapture();
    });
    let debounce: ReturnType<typeof setTimeout> | null = null;
    const captured = native.addListener('onCapture', () => {
      if (debounce) clearTimeout(debounce);
      debounce = setTimeout(() => void syncAndroidCapture(), 1500);
    });
    const listener = native.addListener('onListenerState', () => void refreshNativeStatus());
    const interval = setInterval(() => void syncAndroidCapture(), 60_000);
    return () => {
      appState.remove();
      captured.remove();
      listener.remove();
      clearInterval(interval);
      if (debounce) clearTimeout(debounce);
    };
  }, [signedIn]);
}
