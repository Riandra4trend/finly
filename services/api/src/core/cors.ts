export const ANY_ORIGIN = '*';

export type TCorsOrigins = true | string[];

const ORIGIN_SEPARATOR = ',';

export const parseCorsOrigins = (value: string): TCorsOrigins =>
  value.trim() === ANY_ORIGIN
    ? true
    : value
        .split(ORIGIN_SEPARATOR)
        .map((origin) => origin.trim())
        .filter((origin) => origin.length > 0);

const isOrigin = (value: string): boolean => {
  try {
    return new URL(value).origin === value;
  } catch {
    return false;
  }
};

export const invalidCorsOrigins = (origins: readonly string[]): string[] => origins.filter((origin) => !isOrigin(origin));
