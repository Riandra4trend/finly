// Coordinates are stored rounded to 6 decimals (about 10 cm).
import { z } from 'zod';

export const LOCATION_SOURCE = {
  DEVICE: 'device',
  MANUAL: 'manual',
} as const;

export const LocationSource = z.enum([LOCATION_SOURCE.DEVICE, LOCATION_SOURCE.MANUAL]);
export type TLocationSource = z.infer<typeof LocationSource>;

export const LOCATION_LIMITS = {
  NAME: 80,
  ADDRESS: 160,
  DECIMALS: 6,
} as const;

export const LOCATION_ISSUE = {
  COORDINATES_INCOMPLETE: 'location_coordinates_incomplete',
  EMPTY: 'location_empty',
  DEVICE_NEEDS_COORDINATES: 'location_device_needs_coordinates',
} as const;

const Latitude = z.number().min(-90).max(90);
const Longitude = z.number().min(-180).max(180);

/** As the API returns it: a place typed by hand may have no coordinates. */
export const TransactionLocation = z.object({
  latitude: Latitude.nullable(),
  longitude: Longitude.nullable(),
  name: z.string().nullable(),
  address: z.string().nullable(),
  source: LocationSource,
});
export type TTransactionLocation = z.infer<typeof TransactionLocation>;

/** On create and edit (null on edit removes it): coordinates come in pairs, and a place needs a name or coordinates. */
export const TransactionLocationInput = z
  .object({
    latitude: Latitude.nullish(),
    longitude: Longitude.nullish(),
    name: z.string().trim().max(LOCATION_LIMITS.NAME).nullish(),
    address: z.string().trim().max(LOCATION_LIMITS.ADDRESS).nullish(),
    source: LocationSource,
  })
  .refine((v) => (v.latitude == null) === (v.longitude == null), { message: LOCATION_ISSUE.COORDINATES_INCOMPLETE, path: ['longitude'] })
  .refine((v) => v.latitude != null || Boolean(v.name), { message: LOCATION_ISSUE.EMPTY, path: ['name'] })
  .refine((v) => v.source !== LOCATION_SOURCE.DEVICE || v.latitude != null, { message: LOCATION_ISSUE.DEVICE_NEEDS_COORDINATES, path: ['latitude'] });
export type TTransactionLocationInput = z.input<typeof TransactionLocationInput>;

const SCALE = 10 ** LOCATION_LIMITS.DECIMALS;

export const roundCoordinate = (value: number): number => Math.round(value * SCALE) / SCALE;
