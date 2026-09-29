// Circle home "Tagihan" tab: the circle's bills with live status, and a
// button that starts a bill with the members preselected.
import { useT } from '@finly/i18n/react';
import type { BillListView } from '@finly/validation';
import { router } from 'expo-router';
import { useState } from 'react';
import { View } from 'react-native';

import type { CircleTabProps } from '@/registry/circleTabs';
import { Button, SegmentedControl, useTheme } from '@/ui';

import { useBillsRealtime } from './api';
import { BillListSection } from './components/BillList';

const VIEWS: BillListView[] = ['active', 'done', 'draft'];

export default function CircleBillsTab({ circleId }: CircleTabProps) {
  const { t } = useT('bills');
  const { spacing } = useTheme();
  const [view, setView] = useState<BillListView>('active');
  useBillsRealtime();
  const create = () => router.push(`/bills/new?circleId=${encodeURIComponent(circleId)}`);
  return (
    <View style={{ gap: spacing.md }} testID="circle-bills-tab">
      <Button label={t('list.new')} icon="add" onPress={create} testID="circle-bills-new" />
      <SegmentedControl
        value={view}
        onChange={setView}
        options={VIEWS.map((v) => ({ value: v, label: t(`list.views.${v}`), testID: `circle-bills-view-${v}` }))}
      />
      <BillListSection view={view} circleId={circleId} emptyText={t('list.circleEmpty')} />
    </View>
  );
}
