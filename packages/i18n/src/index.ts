// Finly copy: Bahasa Indonesia (default) and English, one namespace file per
// feature under src/locales/<locale>/<namespace>.json. Messages use i18next
// syntax: nested keys, `{{name}}` interpolation and `_one`/`_other` plurals.
import i18next, { type i18n as I18nInstance, type Resource } from 'i18next';

export const SUPPORTED_LOCALES = ['id', 'en'] as const;
export type Locale = (typeof SUPPORTED_LOCALES)[number];
export const DEFAULT_LOCALE: Locale = 'id';
export const DEFAULT_NAMESPACE = 'common';

export type { Resource, I18nInstance };
export type { TFunction } from 'i18next';

export function isLocale(value: unknown): value is Locale {
  return typeof value === 'string' && (SUPPORTED_LOCALES as readonly string[]).includes(value);
}

/** Picks a supported locale from a BCP 47 tag such as "en-US"; Indonesian otherwise. */
export function resolveLocale(tag: string | null | undefined): Locale {
  const base = (tag ?? '').toLowerCase().split(/[-_]/)[0];
  return isLocale(base) ? base : DEFAULT_LOCALE;
}

/**
 * Builds the resource map from (path, messages) pairs whose path ends in
 * `<locale>/<namespace>.json`. Both loaders (Metro and Node) call this.
 */
export function buildResources(entries: Iterable<readonly [string, unknown]>): Resource {
  const resources: Resource = {};
  for (const [path, messages] of entries) {
    const match = /([a-z]{2})[\\/]([\w-]+)\.json$/.exec(path);
    if (!match) continue;
    const [, locale, namespace] = match;
    if (!locale || !namespace || !isLocale(locale)) continue;
    const bucket = (resources[locale] ??= {});
    bucket[namespace] = messages as Record<string, unknown>;
  }
  return resources;
}

/** Creates an initialised, synchronous i18next instance. */
export function createI18n(resources: Resource, locale: Locale = DEFAULT_LOCALE): I18nInstance {
  const instance = i18next.createInstance();
  void instance.init({
    resources,
    lng: locale,
    fallbackLng: DEFAULT_LOCALE,
    supportedLngs: [...SUPPORTED_LOCALES],
    defaultNS: DEFAULT_NAMESPACE,
    fallbackNS: DEFAULT_NAMESPACE,
    ns: Object.keys(resources[DEFAULT_LOCALE] ?? {}),
    initAsync: false,
    interpolation: { escapeValue: false },
    returnNull: false,
  });
  return instance;
}
