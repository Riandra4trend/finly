export type TCoordinates = { latitude: number; longitude: number };

const SHOWN_DECIMALS = 4;
export const STORED_DECIMALS = 6;
const MAP_ZOOM = 17;
const OSM_BASE = 'https://www.openstreetmap.org/';
const PAIR = /^\s*(-?\d{1,3}(?:[.,]\d+)?)\s*[,;\s]\s*(-?\d{1,3}(?:[.,]\d+)?)\s*$/;

const round = (value: number, decimals: number): number => Number(value.toFixed(decimals));

const toNumber = (text: string): number => Number(text.replace(',', '.'));

/** "-6.1950, 106.8227" (or with a semicolon or a space) to coordinates; null when invalid or off the globe. */
export const parseCoordinates = (text: string): TCoordinates | null => {
  const match = PAIR.exec(text);
  if (!match?.[1] || !match[2]) return null;
  const latitude = toNumber(match[1]);
  const longitude = toNumber(match[2]);
  if (!Number.isFinite(latitude) || !Number.isFinite(longitude) || Math.abs(latitude) > 90 || Math.abs(longitude) > 180) return null;
  return { latitude: round(latitude, STORED_DECIMALS), longitude: round(longitude, STORED_DECIMALS) };
};

/** 4 decimals to read (about 10 m); the form passes 6 to keep what was stored. */
export const formatCoordinates = (c: TCoordinates, decimals: number = SHOWN_DECIMALS): string => `${c.latitude.toFixed(decimals)}, ${c.longitude.toFixed(decimals)}`;

export const mapsUrl = (c: TCoordinates): string => {
  const lat = c.latitude.toFixed(STORED_DECIMALS);
  const lng = c.longitude.toFixed(STORED_DECIMALS);
  return `${OSM_BASE}?mlat=${lat}&mlon=${lng}#map=${MAP_ZOOM}/${lat}/${lng}`;
};

/** A number from the coordinates, so one place always draws the same preview. */
export const mapSeed = (c: TCoordinates): number => Math.abs(Math.round(c.latitude * 1e4) * 31 + Math.round(c.longitude * 1e4)) % 2_147_483_647;

/** A small deterministic generator (Park-Miller) for the preview's streets and blocks. */
export const seededRandom = (seed: number): (() => number) => {
  let state = seed % 2_147_483_647 || 1;
  return (): number => {
    state = (state * 16_807) % 2_147_483_647;
    return state / 2_147_483_647;
  };
};
