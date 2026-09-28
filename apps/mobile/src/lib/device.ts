import type { DeviceInfo } from '@finly/api-client';
import { newIdempotencyKey } from '@finly/api-client';
import * as Crypto from 'expo-crypto';
import * as Device from 'expo-device';
import { Platform } from 'react-native';

import { storage } from './storage';

let cachedId: string | null = null;

/** A random id for this app installation, kept until the app is removed. */
export async function getInstallationId(): Promise<string> {
  if (cachedId) return cachedId;
  let id = await storage.get('installationId');
  if (!id) {
    id = Platform.OS === 'web' ? newIdempotencyKey() : Crypto.randomUUID();
    await storage.set('installationId', id);
  }
  cachedId = id;
  return id;
}

function deviceName(): string {
  if (Platform.OS === 'web') {
    const ua = typeof navigator !== 'undefined' ? navigator.userAgent : '';
    const browser = /Edg\//.test(ua) ? 'Edge' : /Chrome\//.test(ua) ? 'Chrome' : /Firefox\//.test(ua) ? 'Firefox' : /Safari\//.test(ua) ? 'Safari' : 'Browser';
    return `${browser} (web)`;
  }
  return Device.deviceName ?? Device.modelName ?? Platform.OS;
}

export async function getDeviceInfo(): Promise<DeviceInfo> {
  return {
    installationId: await getInstallationId(),
    platform: Platform.OS === 'ios' ? 'ios' : Platform.OS === 'android' ? 'android' : 'web',
    name: deviceName(),
  };
}
