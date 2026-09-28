// UI preferences shared across screens. Persisted per device; never put
// financial data in this store (ADR-022).
import { DEFAULT_LOCALE, type Locale, isLocale } from '@finly/i18n';
import { create } from 'zustand';

import { storage } from '@/lib/storage';

export type ThemePreference = 'system' | 'light' | 'dark';

interface UiPrefs {
  privacyMode: boolean;
  themePreference: ThemePreference;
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

export const useUiStore = create<UiState>()((set, get) => {
  const persist = () => {
    const { privacyMode, themePreference, locale } = get();
    void storage.setJson(KEY, { privacyMode, themePreference, locale } satisfies UiPrefs);
  };
  return {
    hydrated: false,
    privacyMode: false,
    themePreference: 'system',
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
      set({ themePreference });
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
        themePreference:
          saved?.themePreference === 'light' || saved?.themePreference === 'dark' ? saved.themePreference : 'system',
        locale: isLocale(saved?.locale) ? saved.locale : deviceLocale,
      });
    },
  };
});
