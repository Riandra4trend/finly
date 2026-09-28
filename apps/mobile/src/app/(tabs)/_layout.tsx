import { useT } from '@finly/i18n/react';
import { Tabs } from 'expo-router';

import { Icon, type IconName, useTheme } from '@/ui';

const TABS: { name: string; icon: IconName; iconActive: IconName }[] = [
  { name: 'beranda', icon: 'home-outline', iconActive: 'home' },
  { name: 'transaksi', icon: 'swap-vertical-outline', iconActive: 'swap-vertical' },
  { name: 'patungan', icon: 'receipt-outline', iconActive: 'receipt' },
  { name: 'circle', icon: 'people-outline', iconActive: 'people' },
  { name: 'akun', icon: 'person-circle-outline', iconActive: 'person-circle' },
];

export default function TabsLayout() {
  const { t } = useT('shell');
  const { colors } = useTheme();
  return (
    <Tabs
      screenOptions={{
        headerShown: false,
        tabBarActiveTintColor: colors.primary,
        tabBarInactiveTintColor: colors.textSubtle,
        tabBarStyle: { backgroundColor: colors.surface, borderTopColor: colors.border },
        tabBarLabelStyle: { fontSize: 11, fontWeight: '600' },
      }}
    >
      {TABS.map(({ name, icon, iconActive }) => (
        <Tabs.Screen
          key={name}
          name={name}
          options={{
            title: t(`tabs.${name}`),
            tabBarLabel: t(`tabs.${name}`),
            tabBarButtonTestID: `tab-${name}`,
            tabBarIcon: ({ focused }) => <Icon name={focused ? iconActive : icon} size={24} color={focused ? 'primary' : 'textSubtle'} />,
          }}
        />
      ))}
    </Tabs>
  );
}
