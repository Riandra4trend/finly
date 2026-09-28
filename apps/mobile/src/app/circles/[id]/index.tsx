// Circle home: the tabs registered in registry/circleTabs.ts, with the
// circle:<id> realtime room joined while open. The circles stream may add
// nested routes in this folder (for example circles/[id]/settings.tsx).
import { useT } from '@finly/i18n/react';
import { useQuery } from '@tanstack/react-query';
import { useLocalSearchParams } from 'expo-router';
import { useState } from 'react';

import { api } from '@/lib/api';
import { useRoom } from '@/lib/socket';
import { circleTabs } from '@/registry/circleTabs';
import { RegistrySlot, sortByOrder } from '@/registry/Slot';
import { EmptyState, Screen, SegmentedControl } from '@/ui';

export default function CircleHome() {
  const { t } = useT('shell');
  const { id, tab } = useLocalSearchParams<{ id: string; tab?: string }>();
  const tabs = sortByOrder(circleTabs);
  const [active, setActive] = useState(tab && tabs.some((x) => x.id === tab) ? tab : tabs[0]?.id);
  useRoom('circle', id);

  // The circles stream owns GET /v1/circles/:id; only the name is used here.
  const circle = useQuery({
    queryKey: ['circles', id],
    queryFn: () => api.get<{ name?: string }>(`/v1/circles/${encodeURIComponent(id)}`),
    enabled: Boolean(id),
  });

  const current = tabs.find((x) => x.id === active);
  return (
    <Screen back="/circle" title={circle.data?.name ?? t('circleHome.title')} testID="circle-home">
      {tabs.length > 1 ? (
        <SegmentedControl
          value={active ?? ''}
          onChange={setActive}
          options={tabs.map((x) => ({ value: x.id, label: t(x.titleKey), testID: `circle-tab-${x.id}` }))}
        />
      ) : null}
      {current && id ? (
        <RegistrySlot key={current.id} entries={[current]} props={{ circleId: id }} />
      ) : (
        <EmptyState icon="people-outline" title={t('circleHome.noTabs')} />
      )}
    </Screen>
  );
}
