// Small building blocks shared by the payment-method and settlement screens.
import type { PaymentMethodKind } from '@finly/validation';
import type { ReactNode } from 'react';
import { Pressable, StyleSheet, View } from 'react-native';

import { Icon, Text, useTheme, type IconName } from '@/ui';

export function methodTitle(m: { label: string | null; masked: string }): string {
  return m.label ?? m.masked;
}

export function kindIcon(kind: PaymentMethodKind): IconName {
  if (kind === 'ewallet') return 'wallet-outline';
  if (kind === 'qris_image') return 'qr-code-outline';
  return 'card-outline';
}

export interface ChipOption<T extends string> {
  value: T;
  label: string;
  testID?: string;
}

/** Single-choice chips that wrap (accessible as radio buttons). */
export function Chips<T extends string>({
  options,
  value,
  onChange,
  disabled,
  testIDPrefix,
}: {
  options: readonly ChipOption<T>[];
  value: T | null;
  onChange: (value: T) => void;
  disabled?: boolean;
  testIDPrefix?: string;
}) {
  const { colors, spacing, radius } = useTheme();
  return (
    <View style={[styles.wrap, { gap: spacing.sm }]} accessibilityRole="radiogroup">
      {options.map((o) => {
        const selected = o.value === value;
        return (
          <Pressable
            key={o.value}
            accessibilityRole="radio"
            accessibilityState={{ selected, disabled: Boolean(disabled) }}
            accessibilityLabel={o.label}
            disabled={disabled}
            onPress={() => onChange(o.value)}
            testID={o.testID ?? (testIDPrefix ? `${testIDPrefix}-${o.value}` : undefined)}
            style={[
              styles.chip,
              {
                borderRadius: radius.pill,
                paddingHorizontal: spacing.md,
                backgroundColor: selected ? colors.primarySoft : colors.surface,
                borderColor: selected ? colors.primary : colors.border,
                opacity: disabled ? 0.5 : 1,
              },
            ]}
          >
            <Text variant="label" color={selected ? 'primary' : 'text'}>
              {o.label}
            </Text>
          </Pressable>
        );
      })}
    </View>
  );
}

/** A labelled value row (label on the left, value on the right). */
export function InfoRow({ label, value, testID }: { label: string; value: ReactNode; testID?: string }) {
  const { spacing } = useTheme();
  return (
    <View style={[styles.row, { gap: spacing.md }]} testID={testID}>
      <Text variant="caption" color="textMuted" style={styles.flex}>
        {label}
      </Text>
      {typeof value === 'string' ? <Text variant="bodyStrong">{value}</Text> : value}
    </View>
  );
}

/** Highlighted notice box (warning or info). */
export function Notice({ tone, icon, title, body, children, testID }: { tone: 'warning' | 'info' | 'positive' | 'negative'; icon?: IconName; title?: string; body?: string; children?: ReactNode; testID?: string }) {
  const { colors, spacing, radius } = useTheme();
  const bg = { warning: colors.warningSoft, info: colors.infoSoft, positive: colors.positiveSoft, negative: colors.negativeSoft }[tone];
  const fg = tone;
  return (
    <View style={{ backgroundColor: bg, borderRadius: radius.lg, padding: spacing.lg, gap: spacing.sm }} testID={testID} accessibilityRole={tone === 'warning' || tone === 'negative' ? 'alert' : undefined}>
      <View style={[styles.row, { gap: spacing.sm }]}>
        {icon ? <Icon name={icon} color={fg} size={20} /> : null}
        {title ? (
          <Text variant="bodyStrong" color={fg} style={styles.flex}>
            {title}
          </Text>
        ) : null}
      </View>
      {body ? <Text variant="caption">{body}</Text> : null}
      {children}
    </View>
  );
}

const styles = StyleSheet.create({
  wrap: { flexDirection: 'row', flexWrap: 'wrap' },
  chip: { minHeight: 44, borderWidth: 1, alignItems: 'center', justifyContent: 'center' },
  row: { flexDirection: 'row', alignItems: 'center' },
  flex: { flex: 1 },
});
