// Session lifecycle: start-up, sign-in, sign-out, and the side effects that
// follow the auth status (socket connection, query cache).
import type { AuthSession, OtpChannel, OtpRequestResult } from '@finly/api-client';
import { ApiError } from '@finly/api-client';
import { useEffect, useRef } from 'react';
import { create } from 'zustand';

import { auth } from '@/lib/api';
import { log } from '@/lib/log';
import { LOG_EVENT } from '@/lib/logEvent';
import { errorFields } from '@/lib/logRecord';
import { queryClient } from '@/lib/queryClient';
import { connectSocket, disconnectSocket } from '@/lib/socket';
import { markSessionLoaded, readPersistedSession, useAuthStore } from '@/stores/auth';

/** The OTP challenge in progress between the sign-in and verify screens. */
interface OtpFlowState {
  channel: OtpChannel;
  destination: string;
  challenge: OtpRequestResult | null;
  /** Where to go after signing in (a deep link that needed auth). */
  returnTo: string | null;
  start(channel: OtpChannel, destination: string, challenge: OtpRequestResult): void;
  setReturnTo(path: string | null): void;
  reset(): void;
}

export const useOtpFlow = create<OtpFlowState>()((set) => ({
  channel: 'phone',
  destination: '',
  challenge: null,
  returnTo: null,
  start: (channel, destination, challenge) => set({ channel, destination, challenge }),
  setReturnTo: (returnTo) => set({ returnTo }),
  reset: () => set({ challenge: null }),
}));

/** Restores the saved session on app start and refreshes the profile. */
export async function bootstrapSession(): Promise<void> {
  const store = useAuthStore.getState();
  let persisted: Awaited<ReturnType<typeof readPersistedSession>> = null;
  try {
    persisted = await readPersistedSession();
    if (persisted) useAuthStore.setState({ tokens: persisted.tokens, user: persisted.user });
  } finally {
    // Requests made while the app started may go out now (with the tokens, if any).
    markSessionLoaded();
  }
  if (!persisted) {
    store.markSignedOut();
    return;
  }
  if (persisted.user) useAuthStore.setState({ status: 'signedIn' });
  try {
    const me = await auth.me();
    await useAuthStore.getState().setUser(me);
    useAuthStore.setState({ status: 'signedIn' });
  } catch (error) {
    // Offline with a cached profile: stay signed in. Otherwise start over.
    const rejected = error instanceof ApiError && (error.status === 401 || error.status === 403);
    log.warn(LOG_EVENT.SESSION_REFRESH_FAILED, { ...errorFields(error), signedOut: rejected || !useAuthStore.getState().user });
    if (rejected || !useAuthStore.getState().user) await useAuthStore.getState().clear();
  }
}

export async function completeSignIn(session: AuthSession): Promise<void> {
  await useAuthStore.getState().setSession(
    { accessToken: session.accessToken, refreshToken: session.refreshToken },
    session.user,
  );
  useOtpFlow.getState().reset();
}

export async function signOut(): Promise<void> {
  try {
    await auth.logout();
  } catch (error) {
    // Best effort: the local session is removed either way.
    log.debug(LOG_EVENT.SIGN_OUT_REQUEST_FAILED, errorFields(error));
  }
  await useAuthStore.getState().clear();
}

/** Mount once (root layout): keeps the socket and cache in step with auth. */
export function useSessionEffects(): void {
  const status = useAuthStore((s) => s.status);
  const wasSignedIn = useRef(false);
  useEffect(() => {
    if (status === 'signedIn') {
      wasSignedIn.current = true;
      connectSocket();
    }
    if (status === 'signedOut') {
      disconnectSocket();
      // Only after a real sign-out: clearing at the first signed-out render
      // orphans queries public pages (/i/<token>, /g/<token>) just started.
      if (wasSignedIn.current) queryClient.clear();
      wasSignedIn.current = false;
    }
  }, [status]);
}
