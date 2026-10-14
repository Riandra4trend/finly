import type { ReactNode } from 'react';
import { Pressable, View, type StyleProp, type ViewStyle } from 'react-native';

import { isHovered } from './layout';
import { Text } from './Text';
import { useTheme } from './theme';

export interface CardProps {
  children?: ReactNode;
  title?: string;
  /** Right side of the title row, such as a "Lihat semua" link. */
  action?: ReactNode;
  onPress?: () => void;
  accessibilityLabel?: string;
  /** Default true; false for cards whose children are full-width list rows. */
  padded?: boolean;
  style?: StyleProp<ViewStyle>;
  testID?: string;
}

export function Card({ children, title, action, onPress, accessibilityLabel, padded = true, style, testID }: CardProps) {
  const { colors, radius, spacing } = useTheme();
  const cardStyle: StyleProp<ViewStyle> = [
    {
      backgroundColor: colors.surface,
      borderRadius: radius.lg,
      borderWidth: 1,
      borderColor: colors.border,
      padding: padded ? spacing.lg : 0,
      gap: spacing.md,
      overflow: 'hidden',
    },
    style,
  ];
  const header =
    title || action ? (
      <View
        style={{
          flexDirection: 'row',
          alignItems: 'center',
          justifyContent: 'space-between',
          paddingHorizontal: padded ? 0 : spacing.lg,
          paddingTop: padded ? 0 : spacing.lg,
        }}
      >
        {title ? (
          <Text variant="subheading" accessibilityRole="header">
            {title}
          </Text>
        ) : (
          <View />
        )}
        {action}
      </View>
    ) : null;
  if (onPress) {
    return (
      <Pressable
        accessibilityRole="button"
        accessibilityLabel={accessibilityLabel ?? title}
        onPress={onPress}
        testID={testID}
        style={(state) => [cardStyle, state.pressed ? { opacity: 0.85 } : isHovered(state) ? { borderColor: colors.primary } : null]}
      >
        {header}
        {children}
      </Pressable>
    );
  }
  return (
    <View style={cardStyle} testID={testID}>
      {header}
      {children}
    </View>
  );
}
