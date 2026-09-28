// JS side of the Finly notification-capture module (Android only). The native
// module is OPTIONAL: on iOS, on web, in Expo Go and in builds without the
// module, `NotificationCapture` is null and the app offers email forwarding,
// screenshots and statement import instead.
import { requireOptionalNativeModule } from 'expo';
import { Platform } from 'react-native';

export interface NativeCaptureStatus {
  /** Low-RAM device on Android 10 or lower: listeners are never bound (use email forwarding). */
  lowRamUnsupported: boolean;
  /** Notification Access granted to Finly in system settings. */
  accessGranted: boolean;
  /** The system has the listener bound right now. */
  listenerConnected: boolean;
  /** The user agreed to the disclosure and capture is on. */
  enabled: boolean;
  sdkInt: number;
  manufacturer: string;
  brand: string;
  /** Epoch milliseconds, or null. */
  lastConnectedAt: number | null;
  lastDisconnectedAt: number | null;
  lastNotificationAt: number | null;
  lastSelfTestAt: number | null;
  queueSize: number;
  allowlistSize: number;
}

/** An allowlisted notification waiting to be parsed and uploaded. */
export interface QueuedNotification {
  id: string;
  packageName: string;
  title: string | null;
  text: string | null;
  /** Epoch milliseconds. */
  postedAt: number;
  selfTest: boolean;
}

export interface Subscription {
  remove(): void;
}

export interface NotificationCaptureModule {
  getStatus(): Promise<NativeCaptureStatus>;
  setEnabled(enabled: boolean): Promise<void>;
  setAllowlist(packages: string[]): Promise<void>;
  openAccessSettings(): Promise<void>;
  openBatterySettings(): Promise<void>;
  openAppSettings(): Promise<void>;
  requestRebind(): Promise<boolean>;
  /** False when notifications are not allowed. */
  postSelfTest(channelName: string, title: string, text: string): Promise<boolean>;
  peekQueue(): Promise<QueuedNotification[]>;
  ackQueue(ids: string[]): Promise<void>;
  addListener(event: 'onCapture', listener: (event: { id: string; selfTest: boolean }) => void): Subscription;
  addListener(event: 'onListenerState', listener: (event: { connected: boolean }) => void): Subscription;
}

export const NotificationCapture: NotificationCaptureModule | null =
  Platform.OS === 'android' ? requireOptionalNativeModule<NotificationCaptureModule>('FinlyNotificationCapture') : null;
