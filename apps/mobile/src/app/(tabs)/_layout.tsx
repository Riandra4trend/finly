import { useT } from '@finly/i18n/react';
import { Tabs } from 'expo-router';
import type { FC, ReactElement } from 'react';

import { HIDDEN_TABS, MAIN_TABS } from '@/features/shell/navigation';
import { TabBar, type TTabBarProps } from '@/features/shell/TabBar';
import { useLayout } from '@/ui';

const TabsLayout: FC = (): ReactElement => {
  const { t } = useT('shell');
  const { compact } = useLayout();
  return (
    <Tabs
      backBehavior="history"
      tabBar={(props: TTabBarProps): ReactElement | null => (compact ? <TabBar {...props} /> : null)}
      screenOptions={{ headerShown: false }}
    >
      {MAIN_TABS.map(
        (tab): ReactElement => (
          <Tabs.Screen key={tab.name} name={tab.name} options={{ title: t(`tabs.${tab.name}`) }} />
        ),
      )}
      {HIDDEN_TABS.map(
        (name): ReactElement => (
          <Tabs.Screen key={name} name={name} options={{ title: t(`tabs.${name}`) }} />
        ),
      )}
    </Tabs>
  );
};

export default TabsLayout;
