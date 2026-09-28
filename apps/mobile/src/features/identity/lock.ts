// App lock hook point (F9). The root layout sends a signed-in user to /lock
// whenever `locked` is true, and back to where they were after unlock().
//
// FOUNDATION STUB: nothing locks the app yet. The identity stream implements
// auto-lock (lock() after the configured time in the background, and on cold
// start when a PIN exists) and the /lock screen (PIN or biometrics, then unlock()).
import { create } from 'zustand';

interface LockState {
  locked: boolean;
  lock(): void;
  unlock(): void;
}

export const useLockStore = create<LockState>()((set) => ({
  locked: false,
  lock: () => set({ locked: true }),
  unlock: () => set({ locked: false }),
}));

/** Mount once (root layout). Identity stream: watch AppState here and call lock(). */
export function useAutoLock(): void {
  // Stub: no auto-lock until the identity stream implements it.
}
