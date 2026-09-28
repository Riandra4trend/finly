// 6-digit PIN entry: dots plus a large keypad (touch targets ≥ 56 pt). On the
// web the physical keyboard works too. Blocks screenshots while shown (F9).
import { useT } from '@finly/i18n/react';
import { useEffect, useRef } from 'react';
import { Platform, Pressable, StyleSheet, View } from 'react-native';

import { Icon, Text, useTheme, type IconName } from '@/ui';

import { useSecureScreen } from './useSecureScreen';

export const PIN_LENGTH = 6;

export interface PinPadProps {
  value: string;
  onChange: (value: string) => void;
  /** Called once when the 6th digit is entered. */
  onComplete?: (pin: string) => void;
  disabled?: boolean;
  error?: string | null;
  /** Optional key in the bottom-left corner, for example biometrics. */
  extraKey?: { icon: IconName; label: string; onPress: () => void };
  /** testID prefix: `<prefix>-key-1`, `<prefix>-dots`, `<prefix>-error`. */
  testID?: string;
}

const ROWS = [
  ['1', '2', '3'],
  ['4', '5', '6'],
  ['7', '8', '9'],
  ['extra', '0', 'back'],
] as const;

export function PinPad({ value, onChange, onComplete, disabled = false, error, extraKey, testID = 'pin' }: PinPadProps) {
  const { t } = useT('identity');
  const { colors, spacing, radius } = useTheme();
  useSecureScreen();

  // Latest props for the keyboard listener without re-subscribing on every digit.
  const latest = useRef({ value, onChange, onComplete, disabled });
  useEffect(() => {
    latest.current = { value, onChange, onComplete, disabled };
  });

  const press = (key: string) => {
    const { value: current, onChange: change, onComplete: complete, disabled: off } = latest.current;
    if (off) return;
    if (key === 'back') {
      change(current.slice(0, -1));
      return;
    }
    if (current.length >= PIN_LENGTH) return;
    const next = current + key;
    change(next);
    if (next.length === PIN_LENGTH) complete?.(next);
  };

  useEffect(() => {
    if (Platform.OS !== 'web' || typeof window === 'undefined') return undefined;
    const onKey = (event: KeyboardEvent) => {
      const target = event.target as HTMLElement | null;
      if (target && (target.tagName === 'INPUT' || target.tagName === 'TEXTAREA')) return;
      if (/^\d$/.test(event.key)) press(event.key);
      else if (event.key === 'Backspace') press('back');
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, []);

  return (
    <View style={{ gap: spacing.xl, alignItems: 'center' }}>
      <View
        style={styles.dots}
        accessible
        accessibilityRole="text"
        accessibilityLabel={t('pinPad.entered', { count: value.length })}
        testID={`${testID}-dots`}
      >
        {Array.from({ length: PIN_LENGTH }, (_, i) => (
          <View
            key={i}
            style={[
              styles.dot,
              {
                borderColor: error ? colors.negative : colors.primary,
                backgroundColor: i < value.length ? (error ? colors.negative : colors.primary) : 'transparent',
              },
            ]}
          />
        ))}
      </View>
      {error ? (
        <Text variant="caption" color="negative" accessibilityRole="alert" style={styles.center} testID={`${testID}-error`}>
          {error}
        </Text>
      ) : null}
      <View style={{ gap: spacing.sm, width: '100%', maxWidth: 320 }}>
        {ROWS.map((row) => (
          <View key={row.join('')} style={{ flexDirection: 'row', gap: spacing.sm }}>
            {row.map((key) => {
              if (key === 'extra') {
                return extraKey ? (
                  <Pressable
                    key={key}
                    accessibilityRole="button"
                    accessibilityLabel={extraKey.label}
                    onPress={extraKey.onPress}
                    disabled={disabled}
                    testID={`${testID}-key-extra`}
                    style={({ pressed }) => [styles.key, { borderRadius: radius.lg, backgroundColor: pressed ? colors.surfaceAlt : 'transparent' }]}
                  >
                    <Icon name={extraKey.icon} size={28} color="primary" />
                  </Pressable>
                ) : (
                  <View key={key} style={styles.key} />
                );
              }
              const isBack = key === 'back';
              return (
                <Pressable
                  key={key}
                  accessibilityRole="button"
                  accessibilityLabel={isBack ? t('pinPad.backspace') : t('pinPad.digit', { digit: key })}
                  onPress={() => press(key)}
                  disabled={disabled}
                  testID={`${testID}-key-${key}`}
                  style={({ pressed }) => [
                    styles.key,
                    {
                      borderRadius: radius.lg,
                      backgroundColor: pressed ? colors.surfaceAlt : isBack ? 'transparent' : colors.surface,
                      borderColor: colors.border,
                      borderWidth: isBack ? 0 : StyleSheet.hairlineWidth,
                      opacity: disabled ? 0.5 : 1,
                    },
                  ]}
                >
                  {isBack ? <Icon name="backspace-outline" size={26} color="text" /> : <Text variant="heading">{key}</Text>}
                </Pressable>
              );
            })}
          </View>
        ))}
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  dots: { flexDirection: 'row', gap: 14, paddingVertical: 8 },
  dot: { width: 16, height: 16, borderRadius: 8, borderWidth: 2 },
  key: { flex: 1, height: 60, alignItems: 'center', justifyContent: 'center' },
  center: { textAlign: 'center' },
});
