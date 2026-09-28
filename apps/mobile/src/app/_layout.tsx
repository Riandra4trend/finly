import { DEFAULT_LOCALE } from '@finly/i18n';
import { I18nProvider } from '@finly/i18n/react';
import { QueryClientProvider } from '@tanstack/react-query';
import { Stack } from 'expo-router';
import * as SplashScreen from 'expo-splash-screen';
import { StatusBar } from 'expo-status-bar';
import { useEffect } from 'react';
import { ActivityIndicator, StyleSheet, View } from 'react-native';
import { GestureHandlerRootView } from 'react-native-gesture-handler';
import { SafeAreaProvider } from 'react-native-safe-area-context';

import { useAuthGate } from '@/features/auth/AuthGate';
import { bootstrapSession, useSessionEffects } from '@/features/auth/session';
import { useAutoLock } from '@/features/identity/lock';
import { StepUpHost } from '@/features/identity/StepUpHost';
import { i18n } from '@/lib/i18n';
import { queryClient } from '@/lib/queryClient';
import { useAuthStore } from '@/stores/auth';
import { useUiStore } from '@/stores/ui';
import { DialogHost, ThemeProvider, ToastHost, useTheme } from '@/ui';

void SplashScreen.preventAutoHideAsync().catch(() => undefined);

function Shell() {
  const { colors, scheme } = useTheme();
  const status = useAuthStore((s) => s.status);
  useAuthGate();
  useSessionEffects();
  useAutoLock();
  return (
    <View style={[styles.flex, { backgroundColor: colors.background }]}>
      <StatusBar style={scheme === 'dark' ? 'light' : 'dark'} />
      <Stack screenOptions={{ headerShown: false, contentStyle: { backgroundColor: colors.background } }} />
      {status === 'loading' ? (
        <View style={[StyleSheet.absoluteFill, styles.center, { backgroundColor: colors.background }]}>
          <ActivityIndicator color={colors.primary} />
        </View>
      ) : null}
      <StepUpHost />
      <DialogHost />
      <ToastHost />
    </View>
  );
}

export default function RootLayout() {
  const locale = useUiStore((s) => s.locale);

  useEffect(() => {
    void (async () => {
      await useUiStore.getState().hydrate(DEFAULT_LOCALE);
      await bootstrapSession();
      await SplashScreen.hideAsync().catch(() => undefined);
    })();
  }, []);

  useEffect(() => {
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
}

const styles = StyleSheet.create({
  flex: { flex: 1 },
  center: { alignItems: 'center', justifyContent: 'center' },
});
