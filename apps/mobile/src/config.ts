import Constants from 'expo-constants';
import { Platform } from 'react-native';

import { checkApiUrl } from '@/lib/apiUrl';
import { NOT_SET } from '@/lib/format';
import { LOG_LEVEL, parseLogLevel } from '@/lib/logRecord';

const ENV_NAME = { DEVELOPMENT: 'development', PRODUCTION: 'production' } as const;
const APP_VERSION_EXTRA = 'appVersion';

const appVersion = (): string => {
  const version: unknown = Constants.expoConfig?.extra?.[APP_VERSION_EXTRA];
  return typeof version === 'string' && version !== '' ? version : (Constants.expoConfig?.version ?? NOT_SET);
};

const apiUrl = checkApiUrl(process.env.EXPO_PUBLIC_API_URL, !__DEV__);

/** Finly API origin from EXPO_PUBLIC_API_URL (http://localhost:4000 in development); empty when API_URL_ISSUE is set. */
export const API_URL = apiUrl.url;

/** Why a release build has no usable API URL (unset, invalid or plain http to a remote host), or null. */
export const API_URL_ISSUE = apiUrl.issue;

export const IS_WEB = Platform.OS === 'web';

export const IS_DEV = __DEV__;

export const APP_ENV = __DEV__ ? ENV_NAME.DEVELOPMENT : ENV_NAME.PRODUCTION;

/** The workspace version (root package.json), passed in by app.config.js. */
export const APP_VERSION = appVersion();

/** EXPO_PUBLIC_LOG_LEVEL, else debug in development and info in release builds. */
export const LOG_THRESHOLD = parseLogLevel(process.env.EXPO_PUBLIC_LOG_LEVEL, __DEV__ ? LOG_LEVEL.DEBUG : LOG_LEVEL.INFO);
