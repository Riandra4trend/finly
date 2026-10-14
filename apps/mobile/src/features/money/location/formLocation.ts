import { LOCATION_SOURCE, type TTransactionLocation, type TTransactionLocationInput } from '@finly/validation';

import { formatCoordinates, parseCoordinates, STORED_DECIMALS } from './geo';

export type TFormLocation = {
  name: string;
  address: string;
  coordinates: string;
  fromDevice: boolean;
};

export const EMPTY_LOCATION: TFormLocation = { name: '', address: '', coordinates: '', fromDevice: false };

export const formLocationOf = (location: TTransactionLocation | null): TFormLocation | null => {
  if (!location) return null;
  const hasCoordinates = location.latitude !== null && location.longitude !== null;
  return {
    name: location.name ?? '',
    address: location.address ?? '',
    coordinates: hasCoordinates ? formatCoordinates({ latitude: location.latitude ?? 0, longitude: location.longitude ?? 0 }, STORED_DECIMALS) : '',
    fromDevice: location.source === LOCATION_SOURCE.DEVICE,
  };
};

/** Coordinates were typed but cannot be read. */
export const coordinatesInvalid = (form: TFormLocation | null): boolean => Boolean(form && form.coordinates.trim() && !parseCoordinates(form.coordinates));

/** The request body's location, or null when nothing usable was entered. */
export const locationInputOf = (form: TFormLocation | null): TTransactionLocationInput | null => {
  if (!form) return null;
  const coordinates = parseCoordinates(form.coordinates);
  const name = form.name.trim();
  const address = form.address.trim();
  if (!coordinates && !name) return null;
  return {
    latitude: coordinates?.latitude ?? null,
    longitude: coordinates?.longitude ?? null,
    name: name || null,
    address: address || null,
    source: coordinates && form.fromDevice ? LOCATION_SOURCE.DEVICE : LOCATION_SOURCE.MANUAL,
  };
};

export const sameLocation = (a: TFormLocation | null, b: TFormLocation | null): boolean => JSON.stringify(locationInputOf(a)) === JSON.stringify(locationInputOf(b));
