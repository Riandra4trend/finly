// Blocks screenshots and screen recording while a sensitive screen is shown
// (F9): only the PIN pad and full account numbers, so users can still
// screenshot bills to share them. Android FLAG_SECURE / iOS capture
// protection through expo-screen-capture; a no-op on the web.
//
//   useSecureScreen();          // in a component that shows a PIN pad or a full account number
import * as ScreenCapture from 'expo-screen-capture';
import { useEffect } from 'react';
import { Platform } from 'react-native';

let counter = 0;

export function useSecureScreen(active = true): void {
  useEffect(() => {
    if (!active || Platform.OS === 'web') return undefined;
    counter += 1;
    const key = `finly-secure-${counter}`;
    void ScreenCapture.preventScreenCaptureAsync(key).catch(() => undefined);
    return () => {
      void ScreenCapture.allowScreenCaptureAsync(key).catch(() => undefined);
    };
  }, [active]);
}

/** Hides app content in the iOS app switcher (F9). Call once at start-up. */
export async function protectAppSwitcher(): Promise<void> {
  if (Platform.OS !== 'ios') return;
  await ScreenCapture.enableAppSwitcherProtectionAsync(0.6).catch(() => undefined);
}
