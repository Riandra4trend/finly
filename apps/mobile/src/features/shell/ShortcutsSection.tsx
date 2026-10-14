import { useT } from '@finly/i18n/react';
import type { FC, ReactElement } from 'react';

import { useReviewSummary } from '@/features/capture/api';
import { Badge, Card, ListItem, SectionHeader } from '@/ui';

import { ROUTES } from './routes';

const ShortcutsSection: FC = (): ReactElement => {
  const { t } = useT('shell');
  const pending = useReviewSummary().data?.pendingCount ?? 0;
  return (
    <>
      <SectionHeader title={t('shortcuts.title')} />
      <Card padded={false}>
        <ListItem left="receipt-outline" title={t('shortcuts.patungan')} subtitle={t('shortcuts.patunganHint')} href={ROUTES.PATUNGAN} testID="akun-shortcut-patungan" />
        <ListItem left="people-outline" title={t('shortcuts.circle')} subtitle={t('shortcuts.circleHint')} href={ROUTES.CIRCLE} testID="akun-shortcut-circle" />
        <ListItem
          left="file-tray-outline"
          title={t('shortcuts.review')}
          subtitle={t('shortcuts.reviewHint')}
          right={pending > 0 ? <Badge label={String(pending)} tone="warning" /> : undefined}
          href={ROUTES.REVIEW}
          testID="akun-shortcut-review"
        />
        <ListItem left="list-outline" title={t('shortcuts.transactions')} subtitle={t('shortcuts.transactionsHint')} href={ROUTES.TRANSAKSI} testID="akun-shortcut-transactions" />
      </Card>
    </>
  );
};

export default ShortcutsSection;
