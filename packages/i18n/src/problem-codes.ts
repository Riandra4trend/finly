import type { Resource } from './index.ts';

const CATALOGUE_URL = new URL('../../validation/src/index.ts', import.meta.url);
const CATALOGUE_EXPORT = 'PROBLEM_CODE';
const ERRORS_SECTION = 'errors';
const MISSING_CATALOGUE = `@finly/validation does not export ${CATALOGUE_EXPORT}; the i18n check needs it to know every problem code`;

type TModule = Record<string, unknown>;

const isRecord = (value: unknown): value is Record<string, unknown> => value !== null && typeof value === 'object';

export const loadProblemCodes = async (): Promise<readonly string[]> => {
  const module = (await import(CATALOGUE_URL.href)) as TModule;
  const catalogue = module[CATALOGUE_EXPORT];
  if (!isRecord(catalogue)) throw new Error(MISSING_CATALOGUE);
  return Object.values(catalogue).filter((code): code is string => typeof code === 'string');
};

const translatedCodes = (namespaces: Record<string, unknown>): ReadonlySet<string> =>
  new Set(
    Object.values(namespaces).flatMap((namespace): string[] => {
      const section = isRecord(namespace) ? namespace[ERRORS_SECTION] : undefined;
      return isRecord(section) ? Object.keys(section).filter((code): boolean => typeof section[code] === 'string') : [];
    }),
  );

export const untranslatedCodes = (codes: readonly string[], resources: Resource, locale: string): readonly string[] => {
  const translated = translatedCodes(resources[locale] ?? {});
  return codes.filter((code): boolean => !translated.has(code));
};
