import { describe, expect, it } from 'vitest';

import { coordinatesInvalid, EMPTY_LOCATION, formLocationOf, locationInputOf, sameLocation } from './formLocation';

describe('payment location in the form', () => {
  it('sends nothing for an empty or unusable place', (): void => {
    expect(locationInputOf(null)).toBeNull();
    expect(locationInputOf(EMPTY_LOCATION)).toBeNull();
    expect(locationInputOf({ ...EMPTY_LOCATION, address: 'Jl. Contoh' })).toBeNull();
  });

  it('sends a typed place and keeps device coordinates as "device" until they are edited', (): void => {
    expect(locationInputOf({ ...EMPTY_LOCATION, name: ' Kopi Senja ', address: ' Jl. Contoh ' })).toEqual({ latitude: null, longitude: null, name: 'Kopi Senja', address: 'Jl. Contoh', source: 'manual' });
    expect(locationInputOf({ ...EMPTY_LOCATION, coordinates: '-6.195012, 106.8227', fromDevice: true })).toEqual({ latitude: -6.195012, longitude: 106.8227, name: null, address: null, source: 'device' });
    expect(locationInputOf({ ...EMPTY_LOCATION, coordinates: '-6.2, 106.8', fromDevice: false })?.source).toBe('manual');
  });

  it('flags coordinates it cannot read', (): void => {
    expect(coordinatesInvalid({ ...EMPTY_LOCATION, coordinates: 'Jakarta' })).toBe(true);
    expect(coordinatesInvalid({ ...EMPTY_LOCATION, coordinates: '-6.2, 106.8' })).toBe(false);
    expect(coordinatesInvalid(EMPTY_LOCATION)).toBe(false);
  });

  it('round-trips a stored location without losing precision', (): void => {
    const stored = { latitude: -6.195012, longitude: 106.822701, name: 'Kantor DEMO', address: null, source: 'device' as const };
    const form = formLocationOf(stored);
    expect(form?.coordinates).toBe('-6.195012, 106.822701');
    expect(locationInputOf(form)).toEqual({ ...stored });
    expect(sameLocation(form, formLocationOf(stored))).toBe(true);
    expect(sameLocation(form, { ...EMPTY_LOCATION, name: 'Lain' })).toBe(false);
  });
});
