import { DEFAULT_LOCALE, type Locale } from '@finly/i18n';
import { I18nProvider } from '@finly/i18n/react';
import { QueryClientProvider } from '@tanstack/react-query';
import { Stack, useSegments } from 'expo-router';
import * as SplashScreen from 'expo-splash-screen';
import { StatusBar } from 'expo-status-bar';
import { useEffect, type FC, type ReactElement } from 'react';
import { ActivityIndicator, StyleSheet, View } from 'react-native';
import { GestureHandlerRootView } from 'react-native-gesture-handler';
import { SafeAreaProvider } from 'react-native-safe-area-context';

import { useAuthGate } from '@/features/auth/AuthGate';
import { bootstrapSession, useSessionEffects } from '@/features/auth/session';
import { useAutoLock, useLockStore } from '@/features/identity/lock';
import { StepUpHost } from '@/features/identity/StepUpHost';
import { RecordSheet } from '@/features/record/RecordSheet';
import { showsAppNavigation } from '@/features/shell/navigation';
import { SideNav } from '@/features/shell/SideNav';
import { useApiStatusMonitor } from '@/features/shell/useApiStatusMonitor';
import { i18n } from '@/lib/i18n';
import { log, reportError } from '@/lib/log';
import { LOG_EVENT } from '@/lib/logEvent';
import { errorFields } from '@/lib/logRecord';
import { queryClient } from '@/lib/queryClient';
import { markSessionLoaded, useAuthStore, type AuthStatus } from '@/stores/auth';
import { useUiStore } from '@/stores/ui';
import { DialogHost, ThemeProvider, ToastHost, useLayout, useTheme } from '@/ui';

export { AppErrorBoundary as ErrorBoundary } from '@/features/shell/AppErrorBoundary';

const splashFailed = (error: unknown): void => log.debug(LOG_EVENT.SPLASH_SCREEN_FAILED, errorFields(error));

void SplashScreen.preventAutoHideAsync().catch(splashFailed);

const TRANSACTION_SHEET = { presentation: 'transparentModal', animation: 'fade', contentStyle: { backgroundColor: 'transparent' } } as const;

const startApp = async (): Promise<void> => {
  try {
    await useUiStore.getState().hydrate(DEFAULT_LOCALE);
    await bootstrapSession();
  } catch (error) {
    reportError(LOG_EVENT.APP_START_FAILED, error);
    markSessionLoaded();
    if (useAuthStore.getState().status === 'loading') useAuthStore.getState().markSignedOut();
  } finally {
    await SplashScreen.hideAsync().catch(splashFailed);
  }
};

const Shell: FC = (): ReactElement => {
  const { colors, scheme } = useTheme();
  const { compact } = useLayout();
  const segments = useSegments() as string[];
  const status = useAuthStore((s): AuthStatus => s.status);
  const onboarded = useAuthStore((s): boolean => s.user?.onboardingCompleted === true);
  const locked = useLockStore((s): boolean => s.locked);
  useAuthGate();
  useSessionEffects();
  useAutoLock();
  useApiStatusMonitor();
  const sideNav = !compact && status === 'signedIn' && onboarded && !locked && showsAppNavigation(segments);
  return (
    <View style={[styles.flex, { backgroundColor: colors.background }]}>
      <StatusBar style={scheme === 'dark' ? 'light' : 'dark'} />
      <View style={[styles.flex, styles.row]}>
        {sideNav ? <SideNav /> : null}
        <View style={styles.flex}>
          <Stack screenOptions={{ headerShown: false, contentStyle: { backgroundColor: colors.background } }}>
            <Stack.Screen name="transactions/[id]/index" options={TRANSACTION_SHEET} />
          </Stack>
        </View>
      </View>
      {status === 'loading' ? (
        <View style={[StyleSheet.absoluteFill, styles.center, { backgroundColor: colors.background }]}>
          <ActivityIndicator color={colors.primary} />
        </View>
      ) : null}
      <StepUpHost />
      <RecordSheet />
      <DialogHost />
      <ToastHost />
    </View>
  );
};

const RootLayout: FC = (): ReactElement => {
  const locale = useUiStore((s): Locale => s.locale);

  useEffect((): void => {
    void startApp();
  }, []);

  useEffect((): void => {
    if (i18n.language !== locale) void i18n.changeLanguage(locale);
  }, [locale]);

  return (
    <GestureHandlerRootView style={styles.flex}>
      <SafeAreaProvider>
        <I18nProvider i18n={i18n}>
          <QueryClientProvider client={queryClient}>
            <ThemeProvider>
              <Shell />
            </ThemeProvider>
          </QueryClientProvider>
        </I18nProvider>
      </SafeAreaProvider>
    </GestureHandlerRootView>
  );
};

export default RootLayout;

const styles = StyleSheet.create({
  flex: { flex: 1 },
  row: { flexDirection: 'row' },
  center: { alignItems: 'center', justifyContent: 'center' },
});
