import { useT } from '@finly/i18n/react';
import type { Tabs } from 'expo-router';
import type { ComponentProps, FC, ReactElement } from 'react';
import { Pressable, StyleSheet, View, type ViewStyle } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { withAlpha } from '@/features/money/visuals';
import { openRecordSheet } from '@/features/record/store';
import { Icon, Text, useTheme } from '@/ui';

import { activeMainTab, MAIN_TABS, type MainTab, type NavDestination } from './navigation';

export type TTabBarProps = Parameters<NonNullable<ComponentProps<typeof Tabs>['tabBar']>>[0];

const FAB_SIZE = 56;
const FAB_LIFT = 30;
const FAB_TOP = -(FAB_SIZE / 2 + 8);
const BAR_HEIGHT = 66;
const SPLIT = 2;

type TTabItemProps = { tab: NavDestination<MainTab>; active: boolean; onPress: () => void };

const TabItem: FC<TTabItemProps> = (props): ReactElement => {
  const { t } = useT('shell');
  const { colors, radius } = useTheme();
  const label = t(`tabs.${props.tab.name}`);
  return (
    <Pressable
      accessibilityRole="tab"
      accessibilityLabel={label}
      accessibilityState={{ selected: props.active }}
      aria-selected={props.active}
      onPress={props.onPress}
      testID={`tab-${props.tab.name}`}
      style={(state): ViewStyle => ({
        ...styles.item,
        borderRadius: radius.xl,
        backgroundColor: props.active ? colors.tabActive : 'transparent',
        opacity: state.pressed ? 0.8 : 1,
      })}
    >
      <Icon name={props.active ? props.tab.iconActive : props.tab.icon} size={22} color={props.active ? 'onTabActive' : 'textSubtle'} />
      <Text variant="small" weight={props.active ? '600' : '500'} color={props.active ? 'onTabActive' : 'textSubtle'} numberOfLines={1}>
        {label}
      </Text>
    </Pressable>
  );
};

const RecordButton: FC = (): ReactElement => {
  const { t } = useT('shell');
  const { colors } = useTheme();
  return (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel={t('nav.recordHint')}
      onPress={openRecordSheet}
      hitSlop={{ top: -FAB_TOP }}
      testID="tab-catat"
      style={styles.recordItem}
    >
      {(state): ReactElement => (
        <>
          <View style={[styles.fab, { backgroundColor: colors.fab, opacity: state.pressed ? 0.85 : 1, boxShadow: `0px 6px 18px ${withAlpha(colors.fab, 0.35)}` }]}>
            <Icon name="add" size={30} color="onFab" />
          </View>
          <Text variant="small" weight="500" color="textSubtle" numberOfLines={1}>
            {t('tabs.catat')}
          </Text>
        </>
      )}
    </Pressable>
  );
};

export const TabBar: FC<TTabBarProps> = (props): ReactElement => {
  const { colors, radius, spacing } = useTheme();
  const insets = useSafeAreaInsets();
  const current = props.state.routes[props.state.index]?.name ?? '';
  const active = activeMainTab(current);
  const open = (name: MainTab): void => {
    const route = props.state.routes.find((r): boolean => r.name === name);
    if (!route) return;
    const event = props.navigation.emit({ type: 'tabPress', target: route.key, canPreventDefault: true });
    if (!event.defaultPrevented) props.navigation.navigate(route.name, route.params);
  };
  const item = (tab: NavDestination<MainTab>): ReactElement => <TabItem key={tab.name} tab={tab} active={active === tab.name} onPress={(): void => open(tab.name)} />;
  return (
    <View style={{ paddingTop: FAB_LIFT, paddingHorizontal: spacing.md, paddingBottom: insets.bottom + spacing.sm, backgroundColor: colors.background }} testID="tab-bar">
      <View accessibilityRole="tablist" style={[styles.bar, { backgroundColor: colors.tabBar, borderColor: colors.border, borderRadius: radius.xxl }]}>
        {MAIN_TABS.slice(0, SPLIT).map(item)}
        <RecordButton />
        {MAIN_TABS.slice(SPLIT).map(item)}
      </View>
    </View>
  );
};

const styles = StyleSheet.create({
  bar: { height: BAR_HEIGHT, flexDirection: 'row', alignItems: 'center', paddingHorizontal: 6, borderWidth: StyleSheet.hairlineWidth, overflow: 'visible' },
  item: { flex: 1, minWidth: 0, height: BAR_HEIGHT - 12, alignItems: 'center', justifyContent: 'center', gap: 2, marginHorizontal: 2 },
  recordItem: { flex: 1, minWidth: 0, alignItems: 'center', justifyContent: 'flex-end', height: BAR_HEIGHT - 12, paddingBottom: 7 },
  fab: {
    width: FAB_SIZE,
    height: FAB_SIZE,
    borderRadius: FAB_SIZE / 2,
    position: 'absolute',
    top: FAB_TOP,
    alignItems: 'center',
    justifyContent: 'center',
  },
});
