import { useT } from '@finly/i18n/react';
import { useState } from 'react';
import { Platform, Pressable, StyleSheet, TextInput, View } from 'react-native';

import { formatMoney, parseMoneyInput, toMajorDigits } from '@/lib/money';

import { Icon } from './Icon';
import { useLayout } from './layout';
import { Text } from './Text';
import { useTheme } from './theme';

export interface AmountInputProps {
  /** Integer minor units (IDR: sen) or null when empty or unparseable. */
  value: number | null;
  onChange: (minor: number | null) => void;
  currency?: string;
  label?: string;
  /** Show the on-screen keypad (1–9, 000, rb, jt, comma). Default true. */
  keypad?: boolean;
  autoFocus?: boolean;
  error?: string | null;
  testID?: string;
}

const KEYS = [
  ['1', '2', '3', 'back'],
  ['4', '5', '6', 'rb'],
  ['7', '8', '9', 'jt'],
  [',', '0', '000', 'clear'],
] as const;
type Key = (typeof KEYS)[number][number];

const SUFFIX = /(rb|jt)$/;
const MAX_LENGTH = 16;

function group(digits: string) {
  return digits.replace(/\B(?=(\d{3})+(?!\d))/g, '.');
}

/** What the field shows: grouped digits ("1.250.000") or the shorthand as typed ("1,2jt"). */
function display(raw: string) {
  return /^\d+$/.test(raw) ? group(raw) : raw;
}

export function applyKey(raw: string, key: Key): string {
  const hasSuffix = SUFFIX.test(raw);
  switch (key) {
    case 'back':
      return hasSuffix ? raw.slice(0, -2) : raw.slice(0, -1);
    case 'clear':
      return '';
    case 'rb':
    case 'jt':
      return /\d$/.test(raw) && !hasSuffix ? raw + key : raw;
    case ',':
      return /^\d+$/.test(raw) ? raw + ',' : raw;
    case '000':
      return raw && /\d$/.test(raw) && !hasSuffix && raw !== '0' ? raw + '000' : raw;
    default:
      if (hasSuffix) return raw;
      if (raw === '0') return key;
      return raw + key;
  }
}

/**
 * Amount-first entry (F10): type "50rb", "1,2jt" or digits, or use the keypad.
 * Emits minor units; whole rupiah only.
 */
export function AmountInput({
  value,
  onChange,
  currency = 'IDR',
  label,
  keypad = true,
  autoFocus,
  error,
  testID,
}: AmountInputProps) {
  const { t } = useT();
  const { colors, radius, scheme, spacing, typography } = useTheme();
  const { compact } = useLayout();
  const [raw, setRaw] = useState(() => (value ? toMajorDigits(value, currency) : ''));

  // Follow outside changes (reset, preset amount) without fighting the typist:
  // adjust state during render when the prop changes (React's recommended pattern).
  const [seen, setSeen] = useState({ value, currency });
  if (seen.value !== value || seen.currency !== currency) {
    setSeen({ value, currency });
    if ((raw ? parseMoneyInput(raw, currency) : null) !== value) setRaw(value ? toMajorDigits(value, currency) : '');
  }

  const update = (next: string) => {
    const trimmed = next.slice(0, MAX_LENGTH);
    setRaw(trimmed);
    onChange(trimmed ? parseMoneyInput(trimmed, currency) : null);
  };

  const parsed = raw ? parseMoneyInput(raw, currency) : null;
  const isShorthand = /[a-z,]/i.test(raw);
  const fieldLabel = label ?? t('amount.label');

  return (
    <View style={{ gap: spacing.sm }} testID={testID}>
      <Text variant="label" color="textMuted">
        {fieldLabel}
      </Text>
      <View
        style={[
          styles.field,
          { borderColor: error ? colors.negative : colors.border, borderRadius: radius.lg, backgroundColor: colors.surface },
        ]}
      >
        <Text variant="heading" color="textMuted">
          {currency === 'IDR' ? 'Rp' : currency}
        </Text>
        <TextInput
          value={display(raw)}
          onChangeText={(text) => update(/^[\d.]*$/.test(text) ? text.replace(/\./g, '') : text.replace(/\s/g, ''))}
          placeholder={t('amount.placeholder')}
          placeholderTextColor={colors.textSubtle}
          keyboardAppearance={scheme}
          accessibilityLabel={fieldLabel}
          accessibilityHint={t('amount.hint')}
          autoFocus={autoFocus}
          inputMode={keypad ? 'none' : 'text'}
          showSoftInputOnFocus={!keypad || Platform.OS === 'web'}
          autoCorrect={false}
          autoCapitalize="none"
          style={[styles.input, typography.title, { color: colors.text }]}
          testID={testID ? `${testID}-field` : undefined}
        />
      </View>
      {error ? (
        <Text variant="small" color="negative" accessibilityRole="alert">
          {error}
        </Text>
      ) : isShorthand && parsed !== null ? (
        <Text variant="caption" color="textMuted" accessibilityLiveRegion="polite">
          = {formatMoney(parsed, currency)}
        </Text>
      ) : (
        <Text variant="small" color="textSubtle">
          {t('amount.hint')}
        </Text>
      )}
      {keypad ? (
        <View accessibilityLabel={t('amount.keypad')} style={[{ gap: spacing.sm }, compact ? null : styles.keypadWide]}>
          {KEYS.map((row, i) => (
            <View key={i} style={[styles.row, { gap: spacing.sm }]}>
              {row.map((key) => (
                <Pressable
                  key={key}
                  accessibilityRole="button"
                  accessibilityLabel={
                    key === 'back' ? t('amount.backspace') : key === 'clear' ? t('amount.clear') : key === '000' ? t('amount.thousand') : key
                  }
                  onPress={() => update(applyKey(raw, key))}
                  style={({ pressed }) => [
                    styles.key,
                    { borderRadius: radius.md, backgroundColor: pressed ? colors.border : colors.surfaceAlt },
                  ]}
                  testID={testID ? `${testID}-key-${key}` : undefined}
                >
                  {key === 'back' ? (
                    <Icon name="backspace-outline" />
                  ) : key === 'clear' ? (
                    <Text variant="bodyStrong" color="textMuted">
                      C
                    </Text>
                  ) : (
                    <Text variant="subheading">{key}</Text>
                  )}
                </Pressable>
              ))}
            </View>
          ))}
        </View>
      ) : null}
    </View>
  );
}

const styles = StyleSheet.create({
  field: {
    borderWidth: 1,
    flexDirection: 'row',
    alignItems: 'center',
    paddingHorizontal: 16,
    gap: 8,
    minHeight: 64,
  },
  input: {
    flex: 1,
    // Web: let the <input> shrink below its intrinsic width; at the title size
    // it was wider than a phone and pulled the whole screen sideways.
    minWidth: 0,
    minHeight: 60,
    outlineStyle: 'none',
  } as object,
  row: {
    flexDirection: 'row',
  },
  // Tablets and desktop: a phone-sized keypad instead of keys stretched across the column.
  keypadWide: {
    width: '100%',
    maxWidth: 420,
  },
  key: {
    flex: 1,
    height: 52,
    alignItems: 'center',
    justifyContent: 'center',
  },
});
