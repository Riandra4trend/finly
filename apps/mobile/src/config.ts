import { Platform } from 'react-native';

/** Finly API origin. Set EXPO_PUBLIC_API_URL; defaults to the local API. */
export const API_URL = (process.env.EXPO_PUBLIC_API_URL ?? 'http://localhost:4000').replace(/\/+$/, '');

export const IS_WEB = Platform.OS === 'web';

export const APP_VERSION = '0.1.0';
