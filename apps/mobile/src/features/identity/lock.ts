// App lock (F9). The root layout sends a signed-in user to /lock whenever
// `locked` is true, and back to where they were after unlock().
//
// Auto-lock: when the user has a PIN and finished onboarding, the app locks
// after it spent `autoLockSeconds` in the background (default 60 s, 0 =
// immediately), and at a cold start when the last activity is older than that
// (a web reload a few seconds later does not lock). useAutoLock() also keeps
// Mode privasi and the auto-lock time in step with the server
// (GET/PATCH /v1/me/settings) and hides content in the iOS app switcher.
import { DEFAULT_AUTO_LOCK_SECONDS } from '@finly/validation';
import { useEffect } from 'react';
import { AppState, Platform } from 'react-native';
import { create } from 'zustand';

import { storage } from '@/lib/storage';
import { useAuthStore } from '@/stores/auth';
import { useUiStore } from '@/stores/ui';

import { identityApi, refreshMe } from './api';
import { protectAppSwitcher } from './useSecureScreen';
import { cancelStepUp, clearStepUp, useStepUpStore } from './useStepUp';

interface LockState {
  locked: boolean;
  /** Seconds in the background before the app locks (0 = immediately). */
  autoLockSeconds: number;
  lock(): void;
  unlock(): void;
  setAutoLockSeconds(seconds: number): void;
}

const AUTO_LOCK_KEY = 'identity.autoLockSeconds';
const LAST_ACTIVE_KEY = 'identity.lastActiveAt';

export const useLockStore = create<LockState>()((set) => ({
  locked: false,
  autoLockSeconds: DEFAULT_AUTO_LOCK_SECONDS,
  lock: () => set({ locked: true }),
  unlock: () => {
    set({ locked: false });
    markActive();
  },
  setAutoLockSeconds: (autoLockSeconds) => {
    set({ autoLockSeconds });
    void storage.set(AUTO_LOCK_KEY, String(autoLockSeconds)).catch(() => undefined);
  },
}));

/** A PIN exists and the first-run flow is done: only then can the app lock. */
export function canLock(): boolean {
  const { status, user } = useAuthStore.getState();
  return status === 'signedIn' && user?.onboardingCompleted === true && user.hasPin === true;
}

function lockDelayMs(): number {
  return useLockStore.getState().autoLockSeconds * 1000;
}

/** Records "the user was here just now" (read at the next cold start). */
export function markActive(): void {
  void storage.set(LAST_ACTIVE_KEY, String(Date.now())).catch(() => undefined);
}

async function lastActiveAt(): Promise<number | null> {
  const raw = await storage.get(LAST_ACTIVE_KEY).catch(() => null);
  const n = raw ? Number(raw) : NaN;
  return Number.isFinite(n) ? n : null;
}

// Module state: one app run has one cold start.
let sawLoading = false;
let coldStartChecked = false;
let applyingRemoteSettings = false;

/** Mount once (root layout). */
export function useAutoLock(): void {
  const status = useAuthStore((s) => s.status);

  // Start-up: stored auto-lock time and the iOS app-switcher cover.
  useEffect(() => {
    void (async () => {
      const raw = await storage.get(AUTO_LOCK_KEY).catch(() => null);
      const seconds = raw === null ? NaN : Number(raw);
      if (Number.isFinite(seconds)) useLockStore.setState({ autoLockSeconds: seconds });
    })();
    void protectAppSwitcher();
  }, []);

  // Cold start: lock when the last activity is too long ago. Sign-out clears the lock.
  useEffect(() => {
    if (status === 'loading') {
      sawLoading = true;
      return;
    }
    // Only the first resolved status of this app run is a cold start (not a later sign-in).
    const coldStart = sawLoading && !coldStartChecked;
    if (sawLoading) coldStartChecked = true;
    if (status === 'signedOut') {
      useLockStore.setState({ locked: false });
      if (useStepUpStore.getState().pending) cancelStepUp();
      clearStepUp();
      return;
    }
    if (coldStart) {
      void (async () => {
        const last = await lastActiveAt();
        if (canLock() && (last === null || Date.now() - last >= lockDelayMs())) useLockStore.getState().lock();
        else markActive();
      })();
    } else {
      markActive();
    }
  }, [status]);

  // Background and foreground.
  useEffect(() => {
    let backgroundAt: number | null = null;
    const subscription = AppState.addEventListener('change', (next) => {
      if (next === 'active') {
        if (backgroundAt !== null && Date.now() - backgroundAt >= lockDelayMs() && canLock()) useLockStore.getState().lock();
        backgroundAt = null;
        if (!useLockStore.getState().locked) markActive();
      } else if (next === 'background') {
        backgroundAt ??= Date.now();
        if (!useLockStore.getState().locked) markActive();
      }
    });
    // Web: a heartbeat while visible and a last write when the page goes away,
    // so a reload or a new tab soon after does not ask for the PIN again.
    let timer: ReturnType<typeof setInterval> | null = null;
    const onPageHide = () => {
      if (!useLockStore.getState().locked) markActive();
    };
    if (Platform.OS === 'web' && typeof window !== 'undefined') {
      timer = setInterval(() => {
        if (typeof document !== 'undefined' && document.visibilityState === 'visible' && !useLockStore.getState().locked) markActive();
      }, 10_000);
      window.addEventListener('pagehide', onPageHide);
    }
    return () => {
      subscription.remove();
      if (timer) clearInterval(timer);
      if (Platform.OS === 'web' && typeof window !== 'undefined') window.removeEventListener('pagehide', onPageHide);
    };
  }, []);

  // Signed in: complete the profile (hasPin), pull settings, push Mode privasi changes.
  useEffect(() => {
    if (status !== 'signedIn') return undefined;
    if (useAuthStore.getState().user?.hasPin === undefined) void refreshMe().catch(() => undefined);
    void identityApi
      .settings()
      .then((settings) => {
        applyingRemoteSettings = true;
        try {
          if (useUiStore.getState().privacyMode !== settings.privacyMode) useUiStore.getState().setPrivacyMode(settings.privacyMode);
          if (useLockStore.getState().autoLockSeconds !== settings.autoLockSeconds) useLockStore.getState().setAutoLockSeconds(settings.autoLockSeconds);
        } finally {
          applyingRemoteSettings = false;
        }
      })
      .catch(() => undefined);
    return useUiStore.subscribe((state, prev) => {
      if (applyingRemoteSettings || state.privacyMode === prev.privacyMode) return;
      void identityApi.updateSettings({ privacyMode: state.privacyMode }).catch(() => undefined);
    });
  }, [status]);
}
