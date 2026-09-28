// Web (and fallback): no push in the MVP web build (Web Push needs VAPID keys);
// notifications arrive in-app through the socket. Android and iOS use push.native.ts.
export type PushState = 'granted' | 'undetermined' | 'denied' | 'unavailable' | 'unsupported';

export const PUSH_SUPPORTED: boolean = false;

export async function pushState(): Promise<PushState> {
  return 'unsupported';
}

export async function enablePush(_ask: boolean): Promise<PushState> {
  return 'unsupported';
}

export function usePushNotifications(): void {}
