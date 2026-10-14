import type { TCoordinates } from './geo';

export const LOCATION_RESULT = {
  OK: 'ok',
  DENIED: 'denied',
  UNAVAILABLE: 'unavailable',
} as const;

export type TLocationResult =
  | { status: typeof LOCATION_RESULT.OK; coordinates: TCoordinates }
  | { status: typeof LOCATION_RESULT.DENIED }
  | { status: typeof LOCATION_RESULT.UNAVAILABLE };
