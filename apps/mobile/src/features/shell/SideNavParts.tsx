import { useT } from '@finly/i18n/react';
import type { FC, ReactElement } from 'react';
import { Pressable, StyleSheet, View, type PressableStateCallbackType, type StyleProp, type ViewStyle } from 'react-native';

import { Icon, isHovered, Text, useTheme, type IconName } from '@/ui';

const MAX_COUNT = 99;

const countLabel = (count: number): string => (count > MAX_COUNT ? `${MAX_COUNT}+` : String(count));

const busy = (state: PressableStateCallbackType): boolean => isHovered(state) || state.pressed;

type TNavItemProps = {
  label: string;
  icon: IconName;
  iconActive: IconName;
  active: boolean;
  rail: boolean;
  count?: number;
  accessibilityLabel?: string;
  onPress: () => void;
  testID?: string;
};

export const NavItem: FC<TNavItemProps> = (props): ReactElement => {
  const { colors, radius, spacing } = useTheme();
  const count = props.count ?? 0;
  const icon = props.active ? props.iconActive : props.icon;
  const badge =
    count > 0 ? (
      <View style={[props.rail ? styles.railBadge : styles.badge, { backgroundColor: colors.negative, borderColor: colors.surface }]}>
        <Text variant="small" weight="700" style={[styles.badgeText, { color: colors.onPrimary }]}>
          {countLabel(count)}
        </Text>
      </View>
    ) : null;
  return (
    <Pressable
      accessibilityRole="link"
      accessibilityLabel={props.accessibilityLabel ?? props.label}
      accessibilityState={{ selected: props.active }}
      onPress={props.onPress}
      testID={props.testID}
      style={(state): StyleProp<ViewStyle> => [
        props.rail ? styles.railItem : [styles.item, { borderRadius: radius.md, paddingHorizontal: spacing.md, gap: spacing.md }],
        !props.rail && (props.active || busy(state)) ? { backgroundColor: props.active ? colors.primarySoft : colors.surfaceAlt } : null,
      ]}
    >
      {(state): ReactElement =>
        props.rail ? (
          <>
            <View style={[styles.railPill, { borderRadius: radius.pill, backgroundColor: props.active ? colors.primarySoft : busy(state) ? colors.surfaceAlt : 'transparent' }]}>
              <Icon name={icon} size={22} color={props.active ? 'primary' : 'textMuted'} />
              {badge}
            </View>
            <Text variant="small" weight={props.active ? '700' : '500'} color={props.active ? 'primary' : 'textMuted'} numberOfLines={1} align="center">
              {props.label}
            </Text>
          </>
        ) : (
          <>
            <Icon name={icon} size={22} color={props.active ? 'primary' : 'textMuted'} />
            <Text variant="body" weight={props.active ? '600' : '500'} color={props.active ? 'primary' : 'text'} numberOfLines={1} style={styles.grow}>
              {props.label}
            </Text>
            {badge}
          </>
        )
      }
    </Pressable>
  );
};

type TActionButtonProps = { label: string; icon: IconName; primary?: boolean; rail: boolean; onPress: () => void; testID?: string };

export const ActionButton: FC<TActionButtonProps> = (props): ReactElement => {
  const { colors, radius, spacing } = useTheme();
  const fill = (state: PressableStateCallbackType): string => {
    if (props.primary) return busy(state) ? colors.primaryPressed : colors.primary;
    return busy(state) ? colors.surfaceAlt : colors.surface;
  };
  return (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel={props.label}
      onPress={props.onPress}
      testID={props.testID}
      style={(state): StyleProp<ViewStyle> => [
        props.rail ? [styles.railAction, { borderRadius: radius.lg }] : [styles.action, { borderRadius: radius.md, gap: spacing.sm, paddingHorizontal: spacing.lg }],
        { backgroundColor: fill(state), borderColor: props.primary ? 'transparent' : colors.border },
      ]}
    >
      <Icon name={props.icon} size={props.rail ? 24 : 20} color={props.primary ? 'onPrimary' : 'text'} />
      {props.rail ? null : (
        <Text variant="label" weight="600" color={props.primary ? 'onPrimary' : 'text'} numberOfLines={1}>
          {props.label}
        </Text>
      )}
    </Pressable>
  );
};

export const Brand: FC<{ rail: boolean }> = (props): ReactElement => {
  const { t } = useT('shell');
  const { colors, spacing } = useTheme();
  const logo = (
    <View style={[styles.logo, { backgroundColor: colors.primary }]}>
      <Icon name="wallet" size={22} color="onPrimary" />
    </View>
  );
  if (props.rail) return <View style={styles.center}>{logo}</View>;
  return (
    <View style={[styles.brand, { gap: spacing.md, paddingHorizontal: spacing.xs }]}>
      {logo}
      <View style={styles.grow}>
        <Text variant="subheading" weight="700" numberOfLines={1}>
          Finly
        </Text>
        <Text variant="small" color="textMuted" numberOfLines={1}>
          {t('nav.tagline')}
        </Text>
      </View>
    </View>
  );
};

const styles = StyleSheet.create({
  logo: { width: 40, height: 40, borderRadius: 12, alignItems: 'center', justifyContent: 'center' },
  center: { alignItems: 'center' },
  brand: { flexDirection: 'row', alignItems: 'center' },
  grow: { flex: 1, minWidth: 0 },
  item: { minHeight: 44, flexDirection: 'row', alignItems: 'center' },
  railItem: { alignItems: 'center', gap: 4, minHeight: 56, justifyContent: 'center' },
  railPill: { width: 56, height: 32, alignItems: 'center', justifyContent: 'center' },
  action: { minHeight: 44, flexDirection: 'row', alignItems: 'center', justifyContent: 'center', borderWidth: 1 },
  railAction: { width: 56, height: 56, alignSelf: 'center', alignItems: 'center', justifyContent: 'center', borderWidth: 1 },
  badge: { minWidth: 22, height: 22, borderRadius: 11, paddingHorizontal: 6, alignItems: 'center', justifyContent: 'center' },
  badgeText: { lineHeight: 14 },
  railBadge: { position: 'absolute', top: -2, right: 6, minWidth: 18, height: 18, borderRadius: 9, paddingHorizontal: 4, borderWidth: 2, alignItems: 'center', justifyContent: 'center' },
});
