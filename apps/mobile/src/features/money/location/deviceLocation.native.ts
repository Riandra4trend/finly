import { Accuracy, getCurrentPositionAsync, getLastKnownPositionAsync, PermissionStatus, requestForegroundPermissionsAsync, type LocationObject } from 'expo-location';

import { log } from '@/lib/log';
import { LOG_EVENT } from '@/lib/logEvent';
import { errorFields } from '@/lib/logRecord';

import { LOCATION_RESULT, type TLocationResult } from './locationResult';

export { LOCATION_RESULT, type TLocationResult } from './locationResult';

export const DEVICE_LOCATION_SUPPORTED = true;

const TIMEOUT_MS = 10_000;
const MAX_AGE_MS = 60_000;

const withinTimeout = <T>(reading: Promise<T>): Promise<T | null> =>
  new Promise((resolve, reject): void => {
    const timer = setTimeout((): void => resolve(null), TIMEOUT_MS);
    reading.then(
      (value): void => {
        clearTimeout(timer);
        resolve(value);
      },
      (error: unknown): void => {
        clearTimeout(timer);
        reject(error);
      },
    );
  });

export const getDeviceLocation = async (): Promise<TLocationResult> => {
  try {
    const permission = await requestForegroundPermissionsAsync();
    if (permission.status !== PermissionStatus.GRANTED) return { status: LOCATION_RESULT.DENIED };
    const position: LocationObject | null =
      (await withinTimeout(getCurrentPositionAsync({ accuracy: Accuracy.Balanced }))) ?? (await getLastKnownPositionAsync({ maxAge: MAX_AGE_MS }));
    if (!position) return { status: LOCATION_RESULT.UNAVAILABLE };
    return { status: LOCATION_RESULT.OK, coordinates: { latitude: position.coords.latitude, longitude: position.coords.longitude } };
  } catch (error) {
    log.warn(LOG_EVENT.DEVICE_LOCATION_FAILED, errorFields(error));
    return { status: LOCATION_RESULT.UNAVAILABLE };
  }
};
