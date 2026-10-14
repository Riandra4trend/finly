import { readFileSync } from 'node:fs';

const ROOT_PACKAGE_JSON = new URL('../../../../package.json', import.meta.url);
const VERSION_KEY = 'version';

export const UNKNOWN_VERSION = '0.0.0';

export const readPackageVersion = (location: URL): string => {
  const manifest: unknown = JSON.parse(readFileSync(location, 'utf8'));
  const version = typeof manifest === 'object' && manifest !== null ? (manifest as Record<string, unknown>)[VERSION_KEY] : undefined;
  return typeof version === 'string' && version.length > 0 ? version : UNKNOWN_VERSION;
};

export const APP_VERSION: string = readPackageVersion(ROOT_PACKAGE_JSON);
