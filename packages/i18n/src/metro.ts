// Loads every src/locales/<locale>/<namespace>.json in a Metro bundle (Expo app,
// native and web). Adding a namespace file needs no registration: Metro's
// require.context picks it up.
import { buildResources, type Resource } from './index.ts';

interface RequireContext {
  keys(): string[];
  (id: string): unknown;
}
declare const require: {
  context(directory: string, recursive: boolean, filter: RegExp): RequireContext;
};

export function loadResources(): Resource {
  const context = require.context('./locales', true, /\.json$/);
  return buildResources(context.keys().map((key) => [key, context(key)] as const));
}
