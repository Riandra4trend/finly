// Push notifications on Android and iOS (expo-notifications): permission,
// Expo push token registration for this device, and opening the notification's
// route when tapped. The API sends through Expo only with EXPO_PUSH_ENABLED.
// Native verification deferred (no Android SDK or Xcode on the build machine);
// getExpoPushTokenAsync needs an EAS projectId in app config for real devices.
import Constants from 'expo-constants';
import * as Notifications from 'expo-notifications';
import { router } from 'expo-router';
import { useEffect } from 'react';
import { Platform } from 'react-native';

import { useAuthStore } from '@/stores/auth';

import { socialApi } from './api';
import { notificationRoute } from './NotificationBell';

export type PushState = 'granted' | 'undetermined' | 'denied' | 'unavailable' | 'unsupported';

export const PUSH_SUPPORTED = true;

let handledLaunchResponse = false;

Notifications.setNotificationHandler({
  handleNotification: async () => ({ shouldShowBanner: true, shouldShowList: true, shouldPlaySound: false, shouldSetBadge: true }),
});

export async function pushState(): Promise<PushState> {
  const p = await Notifications.getPermissionsAsync();
  if (p.granted) return 'granted';
  return p.canAskAgain ? 'undetermined' : 'denied';
}

/** Asks for permission when `ask`, then registers this device's Expo push token. */
export async function enablePush(ask: boolean): Promise<PushState> {
  let permission = await Notifications.getPermissionsAsync();
  if (!permission.granted && ask && permission.canAskAgain) permission = await Notifications.requestPermissionsAsync();
  if (!permission.granted) return permission.canAskAgain ? 'undetermined' : 'denied';
  if (Platform.OS === 'android') {
    await Notifications.setNotificationChannelAsync('default', { name: 'Finly', importance: Notifications.AndroidImportance.DEFAULT });
  }
  const extra = Constants.expoConfig?.extra as { eas?: { projectId?: string } } | undefined;
  const projectId = extra?.eas?.projectId ?? Constants.easConfig?.projectId;
  try {
    const token = await Notifications.getExpoPushTokenAsync(projectId ? { projectId } : undefined);
    await socialApi.registerPushToken(token.data);
    return 'granted';
  } catch {
    return 'unavailable';
  }
}

let mounts = 0;
let subscription: { remove(): void } | null = null;

function openNotification(data: unknown): void {
  const route = data && typeof data === 'object' ? notificationRoute(data as Record<string, unknown>) : null;
  if (route) router.push(route as '/notifications');
}

/**
 * Silent token refresh and routing of tapped notifications while signed in.
 * Safe to mount from several screens: one listener is shared.
 */
export function usePushNotifications(): void {
  const signedIn = useAuthStore((s) => s.status === 'signedIn');
  useEffect(() => {
    if (!signedIn) return undefined;
    mounts += 1;
    if (mounts === 1) {
      void enablePush(false).catch(() => undefined);
      // A tap that launched the app: handled once per app run.
      const last = handledLaunchResponse ? null : Notifications.getLastNotificationResponse();
      handledLaunchResponse = true;
      if (last) openNotification(last.notification.request.content.data);
      subscription = Notifications.addNotificationResponseReceivedListener((response) => openNotification(response.notification.request.content.data));
    }
    return () => {
      mounts -= 1;
      if (mounts === 0) {
        subscription?.remove();
        subscription = null;
      }
    };
  }, [signedIn]);
}
