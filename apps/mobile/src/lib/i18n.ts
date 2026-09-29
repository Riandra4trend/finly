import { createI18n, DEFAULT_LOCALE } from '@finly/i18n';
import { loadResources } from '@finly/i18n/metro';

/** The app's i18next instance: every packages/i18n/src/locales/<locale>/<ns>.json. */
export const i18n = createI18n(loadResources(), DEFAULT_LOCALE);

/** Translate outside React (toasts from non-component code, notifications). */
export const t = i18n.t.bind(i18n);
