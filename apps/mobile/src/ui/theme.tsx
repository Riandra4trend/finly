import {
  cardGradients,
  chartColors,
  colors as tokenColors,
  mapColors,
  monogramColors,
  onDataColors,
  radius,
  spacing,
  typography,
  type ColorName,
  type ColorScheme,
} from '@finly/design-tokens';
import { DarkTheme, DefaultTheme, ThemeProvider as NavigationThemeProvider } from 'expo-router';
import { createContext, useContext, useMemo, type ReactNode } from 'react';
import { useColorScheme } from 'react-native';

import { useUiStore } from '@/stores/ui';

export interface Theme {
  scheme: 'light' | 'dark';
  colors: ColorScheme;
  spacing: typeof spacing;
  radius: typeof radius;
  typography: typeof typography;
  /** Data colours: chart series, account card gradients and monogram fills. */
  data: { chart: readonly string[]; cards: typeof cardGradients; monograms: readonly string[]; on: typeof onDataColors; map: (typeof mapColors)['dark' | 'light'] };
}

function makeTheme(scheme: 'light' | 'dark'): Theme {
  return { scheme, colors: tokenColors[scheme], spacing, radius, typography, data: { chart: chartColors, cards: cardGradients, monograms: monogramColors, on: onDataColors, map: mapColors[scheme] } };
}

const ThemeContext = createContext<Theme>(makeTheme('dark'));

/** Light or dark from the user's preference (Akun → Tema), else the system. */
export function ThemeProvider({ children }: { children: ReactNode }) {
  const system = useColorScheme();
  const preference = useUiStore((s) => s.themePreference);
  const scheme = preference === 'system' ? (system === 'dark' ? 'dark' : 'light') : preference;
  const theme = useMemo(() => makeTheme(scheme), [scheme]);
  const navigationTheme = useMemo(() => {
    const base = scheme === 'dark' ? DarkTheme : DefaultTheme;
    return {
      ...base,
      colors: {
        ...base.colors,
        primary: theme.colors.primary,
        background: theme.colors.background,
        card: theme.colors.surface,
        text: theme.colors.text,
        border: theme.colors.border,
        notification: theme.colors.negative,
      },
    };
  }, [scheme, theme]);
  return (
    <ThemeContext.Provider value={theme}>
      <NavigationThemeProvider value={navigationTheme}>{children}</NavigationThemeProvider>
    </ThemeContext.Provider>
  );
}

export function useTheme(): Theme {
  return useContext(ThemeContext);
}

export type { ColorName };
