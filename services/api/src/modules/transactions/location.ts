import type { journalEntries } from '@finly/db';
import { roundCoordinate, type TransactionLocationInput, type TTransactionLocation } from '@finly/validation';
import type { z } from 'zod';

type TEntryRow = typeof journalEntries.$inferSelect;

export type TLocationColumns = Pick<TEntryRow, 'locationLat' | 'locationLng' | 'locationName' | 'locationAddress' | 'locationSource'>;

export type TParsedLocation = z.output<typeof TransactionLocationInput>;

export const NO_LOCATION: TLocationColumns = {
  locationLat: null,
  locationLng: null,
  locationName: null,
  locationAddress: null,
  locationSource: null,
};

/** The columns for a location from a request (null or missing clears them). */
export const locationColumns = (input: TParsedLocation | null | undefined): TLocationColumns => {
  if (!input) return NO_LOCATION;
  const hasCoordinates = input.latitude != null && input.longitude != null;
  return {
    locationLat: hasCoordinates ? roundCoordinate(input.latitude ?? 0) : null,
    locationLng: hasCoordinates ? roundCoordinate(input.longitude ?? 0) : null,
    locationName: input.name || null,
    locationAddress: input.address || null,
    locationSource: input.source,
  };
};

/** The location columns of an existing entry, to carry them to a new version. */
export const locationColumnsOf = (row: TLocationColumns): TLocationColumns => ({
  locationLat: row.locationLat,
  locationLng: row.locationLng,
  locationName: row.locationName,
  locationAddress: row.locationAddress,
  locationSource: row.locationSource,
});

/** The location as the API returns it, or null when the transaction has none. */
export const locationOf = (row: TLocationColumns): TTransactionLocation | null => {
  if (!row.locationSource) return null;
  return {
    latitude: row.locationLat,
    longitude: row.locationLng,
    name: row.locationName,
    address: row.locationAddress,
    source: row.locationSource,
  };
};
