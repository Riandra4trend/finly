// UI preferences shared across screens. Persisted per device; never put
// financial data in this store (ADR-022).
import { DEFAULT_LOCALE, type Locale, isLocale } from '@finly/i18n';
import { create } from 'zustand';

import { storage } from '@/lib/storage';

export type ThemePreference = 'system' | 'light' | 'dark';

/** The redesign is dark first; Preferensi still offers Terang and Ikuti sistem. */
export const DEFAULT_THEME: ThemePreference = 'dark';

interface UiPrefs {
  privacyMode: boolean;
  themePreference: ThemePreference;
  /** Set once the user picks a theme; earlier saves stored "system" without a choice. */
  themeChosen?: boolean;
  locale: Locale;
}

interface UiState extends UiPrefs {
  hydrated: boolean;
  setPrivacyMode(on: boolean): void;
  togglePrivacyMode(): void;
  setThemePreference(pref: ThemePreference): void;
  setLocale(locale: Locale): void;
  hydrate(deviceLocale: Locale): Promise<void>;
}

const KEY = 'ui.prefs';

const themeFrom = (saved: Partial<UiPrefs> | null): ThemePreference => {
  if (saved?.themePreference === 'light' || saved?.themePreference === 'dark') return saved.themePreference;
  return saved?.themePreference === 'system' && saved.themeChosen === true ? 'system' : DEFAULT_THEME;
};

export const useUiStore = create<UiState>()((set, get) => {
  const persist = () => {
    const { privacyMode, themePreference, themeChosen, locale } = get();
    void storage.setJson(KEY, { privacyMode, themePreference, themeChosen, locale } satisfies UiPrefs);
  };
  return {
    hydrated: false,
    privacyMode: false,
    themePreference: DEFAULT_THEME,
    themeChosen: false,
    locale: DEFAULT_LOCALE,
    setPrivacyMode(on) {
      set({ privacyMode: on });
      persist();
    },
    togglePrivacyMode() {
      set({ privacyMode: !get().privacyMode });
      persist();
    },
    setThemePreference(themePreference) {
      set({ themePreference, themeChosen: true });
      persist();
    },
    setLocale(locale) {
      set({ locale });
      persist();
    },
    async hydrate(deviceLocale) {
      const saved = await storage.getJson<Partial<UiPrefs>>(KEY);
      set({
        hydrated: true,
        privacyMode: saved?.privacyMode === true,
        themePreference: themeFrom(saved),
        themeChosen: saved?.themeChosen === true || saved?.themePreference === 'light' || saved?.themePreference === 'dark',
        locale: isLocale(saved?.locale) ? saved.locale : deviceLocale,
      });
    },
  };
});
