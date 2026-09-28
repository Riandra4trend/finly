import type { ReactNode } from 'react';
import { Pressable, StyleSheet, Switch, View } from 'react-native';

import { Icon, type IconName } from './Icon';
import { Text } from './Text';
import { useTheme } from './theme';

export interface SegmentedControlProps<T extends string> {
  options: readonly { value: T; label: string; testID?: string }[];
  value: T;
  onChange: (value: T) => void;
  accessibilityLabel?: string;
}

/** Tabs such as Pengeluaran / Pemasukan / Transfer. */
export function SegmentedControl<T extends string>({ options, value, onChange, accessibilityLabel }: SegmentedControlProps<T>) {
  const { colors, radius } = useTheme();
  return (
    <View
      accessibilityRole="tablist"
      accessibilityLabel={accessibilityLabel}
      style={[styles.segmented, { backgroundColor: colors.surfaceAlt, borderRadius: radius.md }]}
    >
      {options.map((option) => {
        const selected = option.value === value;
        return (
          <Pressable
            key={option.value}
            accessibilityRole="tab"
            accessibilityState={{ selected }}
            onPress={() => onChange(option.value)}
            testID={option.testID}
            style={[
              styles.segment,
              { borderRadius: radius.sm, backgroundColor: selected ? colors.surface : 'transparent' },
              selected ? styles.segmentSelected : null,
            ]}
          >
            <Text variant="label" color={selected ? 'text' : 'textMuted'} weight={selected ? '600' : '500'} numberOfLines={1}>
              {option.label}
            </Text>
          </Pressable>
        );
      })}
    </View>
  );
}

export interface SwitchRowProps {
  label: string;
  hint?: string;
  icon?: IconName;
  value: boolean;
  onValueChange: (value: boolean) => void;
  disabled?: boolean;
  testID?: string;
}

/** A settings row with a switch; the whole row toggles. */
export function SwitchRow({ label, hint, icon, value, onValueChange, disabled, testID }: SwitchRowProps) {
  const { colors, spacing } = useTheme();
  return (
    <Pressable
      accessibilityRole="switch"
      accessibilityLabel={label}
      accessibilityHint={hint}
      accessibilityState={{ checked: value, disabled: Boolean(disabled) }}
      onPress={() => onValueChange(!value)}
      disabled={disabled}
      testID={testID}
      style={({ pressed }) => [
        styles.row,
        { paddingHorizontal: spacing.lg, gap: spacing.md, backgroundColor: pressed ? colors.surfaceAlt : 'transparent' },
      ]}
    >
      {icon ? (
        <View style={[styles.iconBox, { backgroundColor: colors.primarySoft }]}>
          <Icon name={icon} size={20} color="primary" />
        </View>
      ) : null}
      <View style={{ flex: 1 }}>
        <Text variant="body">{label}</Text>
        {hint ? (
          <Text variant="caption" color="textMuted">
            {hint}
          </Text>
        ) : null}
      </View>
      <Switch
        value={value}
        onValueChange={onValueChange}
        disabled={disabled}
        trackColor={{ true: colors.primary, false: colors.border }}
        thumbColor={colors.surface}
        accessibilityElementsHidden
        importantForAccessibility="no-hide-descendants"
      />
    </Pressable>
  );
}

export function Divider({ inset = 0 }: { inset?: number }) {
  const { colors } = useTheme();
  return <View style={{ height: StyleSheet.hairlineWidth, backgroundColor: colors.border, marginLeft: inset }} />;
}

export function SectionHeader({ title, action }: { title: string; action?: ReactNode }) {
  const { spacing } = useTheme();
  return (
    <View style={[styles.sectionHeader, { paddingHorizontal: spacing.xs, marginTop: spacing.sm }]}>
      <Text variant="label" color="textMuted" accessibilityRole="header">
        {title.toUpperCase()}
      </Text>
      {action}
    </View>
  );
}

const styles = StyleSheet.create({
  segmented: { flexDirection: 'row', padding: 3, gap: 3 },
  segment: { flex: 1, minHeight: 40, alignItems: 'center', justifyContent: 'center', paddingHorizontal: 8 },
  segmentSelected: {
    shadowColor: '#000',
    shadowOpacity: 0.08,
    shadowRadius: 4,
    shadowOffset: { width: 0, height: 1 },
    elevation: 1,
  },
  row: { minHeight: 56, flexDirection: 'row', alignItems: 'center', paddingVertical: 8 },
  iconBox: { width: 36, height: 36, borderRadius: 10, alignItems: 'center', justifyContent: 'center' },
  sectionHeader: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between' },
});
