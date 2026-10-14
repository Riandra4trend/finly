import { minTouchTarget } from '@finly/design-tokens';
import { ActivityIndicator, Pressable, StyleSheet, View, type StyleProp, type ViewStyle } from 'react-native';

import { Icon, type IconName } from './Icon';
import { isHovered } from './layout';
import { Text } from './Text';
import { useTheme, type ColorName } from './theme';

export type ButtonVariant = 'primary' | 'secondary' | 'ghost' | 'danger';

export interface ButtonProps {
  label: string;
  onPress?: () => void;
  variant?: ButtonVariant;
  size?: 'md' | 'sm';
  icon?: IconName;
  loading?: boolean;
  disabled?: boolean;
  fullWidth?: boolean;
  /** Defaults to the label. */
  accessibilityLabel?: string;
  accessibilityHint?: string;
  testID?: string;
  style?: StyleProp<ViewStyle>;
}

export function Button({
  label,
  onPress,
  variant = 'primary',
  size = 'md',
  icon,
  loading = false,
  disabled = false,
  fullWidth = false,
  accessibilityLabel,
  accessibilityHint,
  testID,
  style,
}: ButtonProps) {
  const { colors, radius, spacing } = useTheme();
  const inactive = disabled || loading;
  const palette: Record<ButtonVariant, { bg: string; pressed: string; fg: ColorName; border?: string }> = {
    primary: { bg: colors.primary, pressed: colors.primaryPressed, fg: 'onPrimary' },
    secondary: { bg: colors.surface, pressed: colors.surfaceAlt, fg: 'text', border: colors.border },
    ghost: { bg: 'transparent', pressed: colors.surfaceAlt, fg: 'primary' },
    danger: { bg: colors.danger, pressed: colors.danger, fg: 'onDanger' },
  };
  const p = palette[variant];
  const height = size === 'md' ? 48 : minTouchTarget;
  return (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel={accessibilityLabel ?? label}
      accessibilityHint={accessibilityHint}
      accessibilityState={{ disabled: inactive, busy: loading }}
      disabled={inactive}
      onPress={onPress}
      testID={testID}
      style={(state) => [
        styles.base,
        {
          minHeight: height,
          paddingHorizontal: size === 'md' ? spacing.xl : spacing.lg,
          borderRadius: radius.md,
          backgroundColor: !inactive && (state.pressed || isHovered(state)) ? p.pressed : p.bg,
          borderColor: p.border ?? 'transparent',
          opacity: inactive && !loading ? 0.5 : 1,
          alignSelf: fullWidth ? 'stretch' : 'auto',
        },
        style,
      ]}
    >
      <View style={styles.content}>
        {loading ? (
          <ActivityIndicator color={colors[p.fg]} size="small" />
        ) : icon ? (
          <Icon name={icon} size={18} color={p.fg} />
        ) : null}
        <Text variant="label" color={p.fg} weight="600" numberOfLines={1}>
          {label}
        </Text>
      </View>
    </Pressable>
  );
}

export interface IconButtonProps {
  icon: IconName;
  accessibilityLabel: string;
  onPress?: () => void;
  color?: ColorName;
  size?: number;
  disabled?: boolean;
  testID?: string;
}

/** A 44 pt round icon button; the label is required because there is no text. */
export function IconButton({ icon, accessibilityLabel, onPress, color = 'text', size = 22, disabled, testID }: IconButtonProps) {
  const { colors } = useTheme();
  return (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel={accessibilityLabel}
      accessibilityState={{ disabled: Boolean(disabled) }}
      disabled={disabled}
      onPress={onPress}
      testID={testID}
      hitSlop={4}
      style={(state) => [
        styles.iconButton,
        { backgroundColor: state.pressed || isHovered(state) ? colors.surfaceAlt : 'transparent', opacity: disabled ? 0.4 : 1 },
      ]}
    >
      <Icon name={icon} size={size} color={color} />
    </Pressable>
  );
}

const styles = StyleSheet.create({
  base: {
    borderWidth: 1,
    alignItems: 'center',
    justifyContent: 'center',
  },
  content: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
  },
  iconButton: {
    width: minTouchTarget,
    height: minTouchTarget,
    borderRadius: minTouchTarget / 2,
    alignItems: 'center',
    justifyContent: 'center',
  },
});
