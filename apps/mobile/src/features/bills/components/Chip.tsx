import { minTouchTarget } from '@finly/design-tokens';
import type { ReactNode } from 'react';
import { Pressable, View } from 'react-native';

import { Icon, Text, useTheme, type IconName } from '@/ui';

export interface ChipProps {
  label: string;
  selected?: boolean;
  onPress?: () => void;
  icon?: IconName;
  left?: ReactNode;
  accessibilityLabel?: string;
  disabled?: boolean;
  testID?: string;
}

/** A selectable pill (circle, account, rounding unit, due date…). */
export function Chip({ label, selected = false, onPress, icon, left, accessibilityLabel, disabled, testID }: ChipProps) {
  const { colors, radius, spacing } = useTheme();
  return (
    <Pressable
      accessibilityRole="button"
      accessibilityState={{ selected, disabled: Boolean(disabled) }}
      accessibilityLabel={accessibilityLabel ?? label}
      onPress={onPress}
      disabled={disabled}
      testID={testID}
      style={({ pressed }) => ({
        minHeight: minTouchTarget,
        flexDirection: 'row',
        alignItems: 'center',
        gap: spacing.xs,
        paddingHorizontal: spacing.md,
        borderRadius: radius.pill,
        borderWidth: 1,
        borderColor: selected ? colors.primary : colors.border,
        backgroundColor: selected ? colors.primarySoft : pressed ? colors.surfaceAlt : colors.surface,
        opacity: disabled ? 0.5 : 1,
      })}
    >
      {left}
      {icon ? <Icon name={icon} size={16} color={selected ? 'primary' : 'textMuted'} /> : null}
      <Text variant="label" color={selected ? 'primary' : 'text'} weight={selected ? '600' : '500'} numberOfLines={1}>
        {label}
      </Text>
    </Pressable>
  );
}

export function ChipRow({ children }: { children: ReactNode }) {
  const { spacing } = useTheme();
  return <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: spacing.sm }}>{children}</View>;
}

export function ProgressBar({ value, testID, accessibilityLabel }: { value: number; testID?: string; accessibilityLabel?: string }) {
  const { colors, radius } = useTheme();
  const pct = Math.max(0, Math.min(1, value));
  return (
    <View
      accessibilityRole="progressbar"
      accessibilityLabel={accessibilityLabel}
      accessibilityValue={{ min: 0, max: 100, now: Math.round(pct * 100) }}
      testID={testID}
      style={{ height: 8, borderRadius: radius.pill, backgroundColor: colors.surfaceAlt, overflow: 'hidden' }}
    >
      <View style={{ width: `${pct * 100}%`, height: '100%', backgroundColor: colors.positive, borderRadius: radius.pill }} />
    </View>
  );
}

/** A label-value row used in totals and breakdowns. */
export function Row({ label, children, strong, testID }: { label: string; children: ReactNode; strong?: boolean; testID?: string }) {
  const { spacing } = useTheme();
  return (
    <View style={{ flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', gap: spacing.md }} testID={testID}>
      <Text variant={strong ? 'bodyStrong' : 'body'} color={strong ? 'text' : 'textMuted'} style={{ flex: 1 }} numberOfLines={2}>
        {label}
      </Text>
      {children}
    </View>
  );
}
