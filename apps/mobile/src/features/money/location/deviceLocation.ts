import { LOCATION_RESULT, type TLocationResult } from './locationResult';

export { LOCATION_RESULT, type TLocationResult } from './locationResult';

const TIMEOUT_MS = 10_000;
const MAX_AGE_MS = 60_000;
const PERMISSION_DENIED = 1;

export const DEVICE_LOCATION_SUPPORTED: boolean = typeof navigator !== 'undefined' && 'geolocation' in navigator;

export const getDeviceLocation = (): Promise<TLocationResult> =>
  new Promise((resolve): void => {
    if (!DEVICE_LOCATION_SUPPORTED) {
      resolve({ status: LOCATION_RESULT.UNAVAILABLE });
      return;
    }
    navigator.geolocation.getCurrentPosition(
      (position): void => resolve({ status: LOCATION_RESULT.OK, coordinates: { latitude: position.coords.latitude, longitude: position.coords.longitude } }),
      (error): void => resolve({ status: error.code === PERMISSION_DENIED ? LOCATION_RESULT.DENIED : LOCATION_RESULT.UNAVAILABLE }),
      { enableHighAccuracy: false, timeout: TIMEOUT_MS, maximumAge: MAX_AGE_MS },
    );
  });
