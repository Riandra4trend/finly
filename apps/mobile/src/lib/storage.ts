// Small key-value storage for tokens and preferences.
// Native: expo-secure-store (Keychain / Keystore-encrypted, this device only).
// Web (MVP): localStorage. A browser has no secure enclave; an XSS bug could
// read these tokens. Documented trade-off in docs/MVP-app.md.
// Never store financial data here (ADR-022).
import * as SecureStore from 'expo-secure-store';
import { Platform } from 'react-native';

import { log } from './log';
import { LOG_EVENT } from './logEvent';
import { errorFields } from './logRecord';

const PREFIX = 'finly.';

let unavailableReported = false;

function webStorage(): Storage | null {
  try {
    return typeof window !== 'undefined' ? window.localStorage : null;
  } catch (error) {
    // Blocked storage (privacy settings) fails on every access: say so once.
    if (!unavailableReported) log.warn(LOG_EVENT.STORAGE_UNAVAILABLE, errorFields(error));
    unavailableReported = true;
    return null;
  }
}

export const storage = {
  async get(key: string): Promise<string | null> {
    if (Platform.OS === 'web') return webStorage()?.getItem(PREFIX + key) ?? null;
    try {
      return await SecureStore.getItemAsync(PREFIX + key);
    } catch (error) {
      log.warn(LOG_EVENT.STORAGE_READ_FAILED, { ...errorFields(error), storageKey: key });
      return null;
    }
  },

  async set(key: string, value: string): Promise<void> {
    if (Platform.OS === 'web') {
      try {
        webStorage()?.setItem(PREFIX + key, value);
      } catch (error) {
        // Quota or privacy mode: the value lives for this session only.
        log.debug(LOG_EVENT.STORAGE_WRITE_FAILED, { ...errorFields(error), storageKey: key });
      }
      return;
    }
    await SecureStore.setItemAsync(PREFIX + key, value, {
      keychainAccessible: SecureStore.WHEN_UNLOCKED_THIS_DEVICE_ONLY,
    });
  },

  async remove(key: string): Promise<void> {
    if (Platform.OS === 'web') {
      webStorage()?.removeItem(PREFIX + key);
      return;
    }
    await SecureStore.deleteItemAsync(PREFIX + key);
  },

  async getJson<T>(key: string): Promise<T | null> {
    const raw = await storage.get(key);
    if (!raw) return null;
    try {
      return JSON.parse(raw) as T;
    } catch (error) {
      log.warn(LOG_EVENT.STORAGE_READ_FAILED, { ...errorFields(error), storageKey: key });
      return null;
    }
  },

  setJson(key: string, value: unknown): Promise<void> {
    return storage.set(key, JSON.stringify(value));
  },
};
