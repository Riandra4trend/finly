// Session state. Tokens live in memory here and in secure storage (see
// lib/storage.ts); orchestration (sign-in, sign-out, start-up) is in
// features/auth/session.ts.
import type { Me, Tokens } from '@finly/api-client';
import { create } from 'zustand';

import { storage } from '@/lib/storage';

export type AuthStatus = 'loading' | 'signedOut' | 'signedIn';

interface AuthState {
  status: AuthStatus;
  tokens: Tokens | null;
  user: Me | null;
  setSession(tokens: Tokens, user: Me): Promise<void>;
  setTokens(tokens: Tokens): Promise<void>;
  setUser(user: Me): Promise<void>;
  clear(): Promise<void>;
  markSignedOut(): void;
}

const TOKENS_KEY = 'auth.tokens';
const USER_KEY = 'auth.user';

export const useAuthStore = create<AuthState>()((set) => ({
  status: 'loading',
  tokens: null,
  user: null,

  async setSession(tokens, user) {
    set({ tokens, user, status: 'signedIn' });
    await Promise.all([storage.setJson(TOKENS_KEY, tokens), storage.setJson(USER_KEY, user)]);
  },

  async setTokens(tokens) {
    set({ tokens });
    await storage.setJson(TOKENS_KEY, tokens);
  },

  async setUser(user) {
    set({ user });
    await storage.setJson(USER_KEY, user);
  },

  async clear() {
    set({ tokens: null, user: null, status: 'signedOut' });
    await Promise.all([storage.remove(TOKENS_KEY), storage.remove(USER_KEY)]);
  },

  markSignedOut() {
    set({ status: 'signedOut' });
  },
}));

let markLoaded: () => void = () => undefined;

/**
 * Resolves once the saved session (or its absence) has been read at app
 * start. The API client waits for it, so a screen opened by a deep link or a
 * page reload never sends its first requests without the tokens.
 */
export const sessionLoaded = new Promise<void>((resolve) => {
  markLoaded = resolve;
});

export function markSessionLoaded(): void {
  markLoaded();
}

/** Reads the persisted session without contacting the server. */
export async function readPersistedSession(): Promise<{ tokens: Tokens; user: Me | null } | null> {
  const tokens = await storage.getJson<Tokens>(TOKENS_KEY);
  if (!tokens?.accessToken || !tokens.refreshToken) return null;
  return { tokens, user: await storage.getJson<Me>(USER_KEY) };
}

/** Current user id, or null when signed out. Handy outside React. */
export function currentUserId(): string | null {
  return useAuthStore.getState().user?.id ?? null;
}
