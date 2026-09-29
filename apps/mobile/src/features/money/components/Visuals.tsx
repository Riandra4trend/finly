// Small visual building blocks: category and account icons, selectable chips.
import Ionicons from '@expo/vector-icons/Ionicons';
import type { AccountSubtype } from '@finly/validation';
import type { ReactNode } from 'react';
import { Pressable, View } from 'react-native';

import { Avatar, Icon, type IconName, Text, useTheme } from '@/ui';

import { ACCOUNT_ICONS, categoryIcon } from '../format';

export function CategoryIcon({ icon, color, size = 36 }: { icon: string | null | undefined; color?: string | null; size?: number }) {
  const { colors } = useTheme();
  const tint = color ?? colors.textMuted;
  return (
    <View
      style={{
        width: size,
        height: size,
        borderRadius: size / 2,
        backgroundColor: `${tint}22`,
        alignItems: 'center',
        justifyContent: 'center',
      }}
    >
      <IconTinted name={categoryIcon(icon)} size={size * 0.55} tint={tint} />
    </View>
  );
}

/** Ionicons with an arbitrary data colour (category colours come from the server). */
function IconTinted({ name, size, tint }: { name: IconName; size: number; tint: string }) {
  return <Ionicons name={name} size={size} color={tint} accessible={false} importantForAccessibility="no-hide-descendants" />;
}

export function AccountIcon({ subtype, providerName, size = 36 }: { subtype: string; providerName?: string | null; size?: number }) {
  const { colors } = useTheme();
  if (providerName) return <Avatar name={providerName} size={size} />;
  return (
    <View style={{ width: size, height: size, borderRadius: size / 2, backgroundColor: colors.primarySoft, alignItems: 'center', justifyContent: 'center' }}>
      <Icon name={ACCOUNT_ICONS[subtype as AccountSubtype] ?? 'wallet-outline'} size={size * 0.55} color="primary" />
    </View>
  );
}

export function Chip({
  label,
  selected,
  onPress,
  icon,
  left,
  testID,
  accessibilityLabel,
}: {
  label: string;
  selected?: boolean;
  onPress?: () => void;
  icon?: IconName;
  left?: ReactNode;
  testID?: string;
  accessibilityLabel?: string;
}) {
  const { colors, radius, spacing } = useTheme();
  return (
    <Pressable
      accessibilityRole="button"
      accessibilityState={{ selected: Boolean(selected) }}
      accessibilityLabel={accessibilityLabel ?? label}
      onPress={onPress}
      testID={testID}
      style={({ pressed }) => ({
        flexDirection: 'row',
        alignItems: 'center',
        gap: spacing.xs,
        minHeight: 40,
        paddingHorizontal: spacing.md,
        borderRadius: radius.pill,
        borderWidth: 1,
        borderColor: selected ? colors.primary : colors.border,
        backgroundColor: selected ? colors.primarySoft : pressed ? colors.surfaceAlt : colors.surface,
      })}
    >
      {left}
      {icon ? <Icon name={icon} size={16} color={selected ? 'primary' : 'textMuted'} /> : null}
      <Text variant="label" color={selected ? 'primary' : 'text'} numberOfLines={1}>
        {label}
      </Text>
    </Pressable>
  );
}

/** A tappable form row: label on top, value below, chevron on the right. */
export function PickerRow({ label, value, left, onPress, testID }: { label: string; value: string; left?: ReactNode; onPress: () => void; testID?: string }) {
  const { colors, radius, spacing } = useTheme();
  return (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel={`${label}: ${value}`}
      onPress={onPress}
      testID={testID}
      style={({ pressed }) => ({
        flexDirection: 'row',
        alignItems: 'center',
        gap: spacing.md,
        minHeight: 56,
        paddingHorizontal: spacing.md,
        borderRadius: radius.md,
        borderWidth: 1,
        borderColor: colors.border,
        backgroundColor: pressed ? colors.surfaceAlt : colors.surface,
      })}
    >
      {left}
      <View style={{ flex: 1 }}>
        <Text variant="small" color="textMuted">
          {label}
        </Text>
        <Text variant="body" numberOfLines={1}>
          {value}
        </Text>
      </View>
      <Icon name="chevron-forward" size={18} color="textSubtle" />
    </Pressable>
  );
}
