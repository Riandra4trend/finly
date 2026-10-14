// Patungan tab: my split bills (F3, F4). Beranda's Piutang/Utang cards open
// this screen filtered with ?view=owed_to_me or ?view=i_owe.
import { useT } from '@finly/i18n/react';
import type { BillListView } from '@finly/validation';
import { useQueryClient } from '@tanstack/react-query';
import { router, useLocalSearchParams } from 'expo-router';
import { useState } from 'react';

import { billKeys, useBillsRealtime } from '@/features/bills/api';
import { BillListSection } from '@/features/bills/components/BillList';
import { Chip, ChipRow } from '@/features/bills/components/Chip';
import { Button, IconButton, Screen, SegmentedControl } from '@/ui';

const TABS: BillListView[] = ['active', 'draft', 'done'];
const FILTERS: BillListView[] = ['owed_to_me', 'i_owe'];

export default function PatunganScreen() {
  const { t } = useT('bills');
  const queryClient = useQueryClient();
  const params = useLocalSearchParams<{ view?: string }>();
  const initial = [...TABS, ...FILTERS].includes(params.view as BillListView) ? (params.view as BillListView) : 'active';
  const [view, setView] = useState<BillListView>(initial);
  const [seenParam, setSeenParam] = useState(params.view);
  if (seenParam !== params.view) {
    setSeenParam(params.view);
    if ([...TABS, ...FILTERS].includes(params.view as BillListView)) setView(params.view as BillListView);
  }
  useBillsRealtime();
  const create = () => router.push('/bills/new');
  const isFilter = FILTERS.includes(view);

  return (
    <Screen
      title={t('list.title')}
      edges={['top']}
      width="content"
      testID="patungan-screen"
      onRefresh={() => queryClient.invalidateQueries({ queryKey: billKeys.all })}
      headerRight={<IconButton icon="add" accessibilityLabel={t('list.new')} onPress={create} testID="patungan-new-icon" />}
    >
      <Button label={t('list.new')} icon="add" onPress={create} testID="patungan-new" />
      <SegmentedControl
        value={isFilter ? 'active' : view}
        onChange={setView}
        options={TABS.map((v) => ({ value: v, label: t(`list.views.${v}`), testID: `patungan-view-${v}` }))}
      />
      <ChipRow>
        {FILTERS.map((f) => (
          <Chip
            key={f}
            label={t(`list.views.${f}`)}
            selected={view === f}
            onPress={() => setView(view === f ? 'active' : f)}
            testID={`patungan-filter-${f}`}
          />
        ))}
      </ChipRow>
      <BillListSection
        key={view}
        view={view}
        emptyText={t(`list.empty.${view}`)}
        {...(view === 'active' ? { onCreate: create } : {})}
        testID={`patungan-list-${view}`}
      />
    </Screen>
  );
}
