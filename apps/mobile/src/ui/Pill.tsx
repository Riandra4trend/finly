import type { FC, ReactElement } from 'react';
import { Pressable, StyleSheet, View, type StyleProp, type ViewStyle } from 'react-native';

import { Icon, type IconName } from './Icon';
import { isHovered } from './layout';
import { Text } from './Text';
import { useTheme } from './theme';

type TPillProps = {
  label: string;
  onPress?: () => void;
  /** Leading icon. */
  icon?: IconName;
  /** Trailing chevron: "down" opens a choice, "forward" goes somewhere. */
  chevron?: 'down' | 'forward';
  accessibilityLabel?: string;
  testID?: string;
};

const CHEVRON: Readonly<Record<NonNullable<TPillProps['chevron']>, IconName>> = { down: 'chevron-down', forward: 'chevron-forward' };

/** A rounded pill button such as "Oktober 2026 ⌄", "Detail ›" or "Semua ⌄". */
export const Pill: FC<TPillProps> = (props): ReactElement => {
  const { colors, radius, spacing } = useTheme();
  const content = (
    <>
      {props.icon ? <Icon name={props.icon} size={16} color="textMuted" /> : null}
      <Text variant="label" weight="500" numberOfLines={1}>
        {props.label}
      </Text>
      {props.chevron ? <Icon name={CHEVRON[props.chevron]} size={16} color="textMuted" /> : null}
    </>
  );
  const base = [styles.pill, { borderRadius: radius.pill, paddingHorizontal: spacing.md + spacing.xxs, gap: spacing.xs, borderColor: colors.border }];
  if (!props.onPress) return <View style={[...base, { backgroundColor: colors.surfaceAlt }]}>{content}</View>;
  return (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel={props.accessibilityLabel ?? props.label}
      onPress={props.onPress}
      testID={props.testID}
      style={(state): StyleProp<ViewStyle> => [...base, { backgroundColor: state.pressed || isHovered(state) ? colors.surfaceAlt : colors.surface }]}
    >
      {content}
    </Pressable>
  );
};

const styles = StyleSheet.create({
  pill: { minHeight: 40, flexDirection: 'row', alignItems: 'center', borderWidth: StyleSheet.hairlineWidth, alignSelf: 'flex-start' },
});
