// React bindings. Wrap the app in <I18nProvider i18n={instance}> and call
// useT('<namespace>') in components.
import { useTranslation } from 'react-i18next';
import { DEFAULT_LOCALE, DEFAULT_NAMESPACE, isLocale, type Locale } from './index.ts';

export { I18nextProvider as I18nProvider, Trans } from 'react-i18next';

/**
 * The t() hook. `useT('bills')` returns a translator that reads keys from the
 * "bills" namespace and falls back to "common": `t('publish.title')`,
 * `t('common:actions.save')`, `t('items', { count: 3 })`.
 */
export function useT(namespace: string = DEFAULT_NAMESPACE) {
  const { t, i18n } = useTranslation(namespace, { useSuspense: false });
  const locale: Locale = isLocale(i18n.language) ? i18n.language : DEFAULT_LOCALE;
  return { t, locale, i18n };
}
