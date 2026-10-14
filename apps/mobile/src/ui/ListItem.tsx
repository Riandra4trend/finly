import { router, type Href } from 'expo-router';
import type { ReactNode } from 'react';
import { Pressable, StyleSheet, View } from 'react-native';

import { Icon, type IconName } from './Icon';
import { isHovered } from './layout';
import { Text } from './Text';
import { useTheme } from './theme';

export interface ListItemProps {
  title: string;
  subtitle?: string;
  /** An icon name, or any node such as <Avatar />. */
  left?: IconName | ReactNode;
  /** Any node, such as <Amount /> or <Badge />. */
  right?: ReactNode;
  onPress?: () => void;
  /** Navigate on press (full href, for example "/bills/123"). */
  href?: Href;
  chevron?: boolean;
  destructive?: boolean;
  disabled?: boolean;
  accessibilityLabel?: string;
  accessibilityHint?: string;
  testID?: string;
}

export function ListItem({
  title,
  subtitle,
  left,
  right,
  onPress,
  href,
  chevron,
  destructive,
  disabled,
  accessibilityLabel,
  accessibilityHint,
  testID,
}: ListItemProps) {
  const { colors, spacing } = useTheme();
  const handlePress = onPress ?? (href ? () => router.push(href) : undefined);
  const showChevron = chevron ?? Boolean(href);
  const leftNode =
    typeof left === 'string' ? (
      <View style={[styles.iconBox, { backgroundColor: destructive ? colors.negativeSoft : colors.primarySoft }]}>
        <Icon name={left as IconName} size={20} color={destructive ? 'negative' : 'primary'} />
      </View>
    ) : (
      left
    );
  const content = (
    <>
      {leftNode}
      <View style={styles.body}>
        <Text variant="body" color={destructive ? 'negative' : 'text'} numberOfLines={1}>
          {title}
        </Text>
        {subtitle ? (
          <Text variant="caption" color="textMuted" numberOfLines={2}>
            {subtitle}
          </Text>
        ) : null}
      </View>
      {right}
      {showChevron ? <Icon name="chevron-forward" size={18} color="textSubtle" /> : null}
    </>
  );
  const rowStyle = [styles.row, { paddingHorizontal: spacing.lg, paddingVertical: spacing.md, gap: spacing.md }];
  if (!handlePress) {
    return (
      <View style={rowStyle} testID={testID} accessibilityLabel={accessibilityLabel}>
        {content}
      </View>
    );
  }
  return (
    <Pressable
      accessibilityRole={href ? 'link' : 'button'}
      accessibilityLabel={accessibilityLabel ?? (subtitle ? `${title}, ${subtitle}` : title)}
      accessibilityHint={accessibilityHint}
      accessibilityState={{ disabled: Boolean(disabled) }}
      disabled={disabled}
      onPress={handlePress}
      testID={testID}
      style={(state) => [...rowStyle, { backgroundColor: state.pressed || (isHovered(state) && !disabled) ? colors.surfaceAlt : 'transparent', opacity: disabled ? 0.5 : 1 }]}
    >
      {content}
    </Pressable>
  );
}

const styles = StyleSheet.create({
  row: {
    flexDirection: 'row',
    alignItems: 'center',
    minHeight: 56,
  },
  body: {
    flex: 1,
    gap: 2,
  },
  iconBox: {
    width: 36,
    height: 36,
    borderRadius: 10,
    alignItems: 'center',
    justifyContent: 'center',
  },
});
