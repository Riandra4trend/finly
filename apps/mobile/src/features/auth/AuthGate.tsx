// Route guard for the whole app (root layout):
//   signed out            → /sign-in (remembers the deep link in returnTo)
//   onboarding incomplete → /onboarding
//   app locked            → /lock
//   signed in on /, the sign-in screens, /onboarding or /lock → returnTo or /beranda
// PUBLIC_SEGMENTS are reachable in every state (invite landing, guest bill page).
import { router, usePathname, useGlobalSearchParams, useRootNavigationState, useSegments } from 'expo-router';
import { useEffect } from 'react';
import { Platform } from 'react-native';

import { useLockStore } from '@/features/identity/lock';
import { useAuthStore } from '@/stores/auth';

import { useOtpFlow } from './session';

/** First route segments that never require sign-in: /i/<token>, /g/<token>. */
export const PUBLIC_SEGMENTS: readonly string[] = ['i', 'g'];

const AUTH_GROUP = '(auth)';

/**
 * Screens the first-run flow links to before it is finished (capture setup,
 * contact discovery, friends, first circle, accounts); their back button
 * returns to /onboarding, which resumes from the server-side state (F9).
 */
export const ONBOARDING_DETOURS: readonly string[] = ['capture', 'friends', 'circles', 'accounts'];

function currentHref(pathname: string, params: Record<string, string | string[] | undefined>): string {
  if (Platform.OS === 'web' && typeof window !== 'undefined') return window.location.pathname + window.location.search;
  const query = new URLSearchParams();
  for (const [key, value] of Object.entries(params)) {
    if (typeof value === 'string' && !pathname.split('/').includes(value)) query.append(key, value);
  }
  const s = query.toString();
  return s ? `${pathname}?${s}` : pathname;
}

export function useAuthGate(): void {
  const segments = useSegments() as string[];
  const pathname = usePathname();
  const params = useGlobalSearchParams();
  const navigationReady = Boolean(useRootNavigationState()?.key);
  const status = useAuthStore((s) => s.status);
  const onboarded = useAuthStore((s) => s.user?.onboardingCompleted === true);
  const locked = useLockStore((s) => s.locked);

  useEffect(() => {
    if (!navigationReady || status === 'loading') return;
    const first = segments[0] ?? '';
    const isPublic = PUBLIC_SEGMENTS.includes(first);
    const inAuth = first === AUTH_GROUP;
    const flow = useOtpFlow.getState();

    if (status === 'signedOut') {
      if (!inAuth && !isPublic) {
        // The lock and onboarding screens are states, not destinations worth restoring.
        if (pathname !== '/' && pathname !== '/beranda' && first !== 'lock' && first !== 'onboarding') flow.setReturnTo(currentHref(pathname, params));
        router.replace('/sign-in');
      }
      return;
    }
    if (isPublic) return;
    if (!onboarded) {
      if (first !== 'onboarding' && !ONBOARDING_DETOURS.includes(first)) router.replace('/onboarding');
      return;
    }
    if (locked) {
      if (first !== 'lock') {
        flow.setReturnTo(currentHref(pathname, params));
        router.replace('/lock');
      }
      return;
    }
    if (inAuth || first === 'onboarding' || first === 'lock' || pathname === '/') {
      const target = flow.returnTo ?? '/beranda';
      flow.setReturnTo(null);
      router.replace(target as '/beranda');
    }
    // `params` changes identity every render; the pathname covers route changes.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [navigationReady, status, onboarded, locked, pathname, segments]);
}
