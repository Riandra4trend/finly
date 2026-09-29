// A circle invite opened while signed out. The token survives sign-in and
// onboarding (kept in storage for up to a day), so the invite landing can join
// automatically afterwards; the Beranda widget offers it again if the user
// ended up elsewhere.
import { create } from 'zustand';

import { storage } from '@/lib/storage';

const KEY = 'social.pendingInvite';
const MAX_AGE_MS = 24 * 60 * 60 * 1000;

interface PendingInviteState {
  token: string | null;
  hydrated: boolean;
  hydrate(): Promise<void>;
  set(token: string): Promise<void>;
  clear(): Promise<void>;
}

export const usePendingInvite = create<PendingInviteState>()((set, get) => ({
  token: null,
  hydrated: false,
  async hydrate() {
    if (get().hydrated) return;
    const saved = await storage.getJson<{ token: string; at: number }>(KEY);
    const fresh = saved && typeof saved.token === 'string' && Date.now() - saved.at < MAX_AGE_MS ? saved.token : null;
    set({ token: fresh, hydrated: true });
    if (saved && !fresh) await storage.remove(KEY).catch(() => undefined);
  },
  async set(token) {
    set({ token, hydrated: true });
    await storage.setJson(KEY, { token, at: Date.now() }).catch(() => undefined);
  },
  async clear() {
    set({ token: null });
    await storage.remove(KEY).catch(() => undefined);
  },
}));
