// Transaction detail (F10) as a sheet over the screen it came from (bottom
// sheet on phones, dialog on tablets, side panel on desktop): type, signed
// amount and title; category (tap to change, then the rule offer), account,
// time, fee, payment location with a map preview, and where it came from
// ("Tercatat otomatis dari notifikasi"); note, tags, photo, links, Split,
// Refund, refunds and history; Ubah and Hapus (5-second undo).
import { useT } from '@finly/i18n/react';
import type { TransactionDetail } from '@finly/validation';
import { router, useIsFocused, useLocalSearchParams } from 'expo-router';
import { useEffect, type FC, type ReactElement } from 'react';

import { useTransaction } from '@/features/money/api';
import { CategoryPicker } from '@/features/money/components/Pickers';
import { RuleOfferSheet } from '@/features/money/components/RuleOfferSheet';
import { DetailActions } from '@/features/money/detail/DetailActions';
import { DetailExtras } from '@/features/money/detail/DetailExtras';
import { DetailHero } from '@/features/money/detail/DetailHero';
import { DetailInfo } from '@/features/money/detail/DetailInfo';
import { RefundSheet } from '@/features/money/detail/RefundSheet';
import { SheetFrame } from '@/features/money/detail/SheetFrame';
import { closeDetail, useDetailController } from '@/features/money/detail/useDetailController';
import { transactionRoute } from '@/features/shell/routes';
import { ErrorState, LoadingState } from '@/ui';

const Detail: FC<{ tx: TransactionDetail }> = (props): ReactElement => {
  const { t } = useT('money');
  const tx = props.tx;
  const c = useDetailController(tx);
  const kind = tx.type === 'expense' ? 'expense' : tx.type === 'income' ? 'income' : null;
  return (
    <SheetFrame title={t('sheet.title')} onClose={c.close} testID="tx-detail-screen" footer={<DetailActions tx={tx} onDelete={c.remove} />}>
      <DetailHero tx={tx} />
      <DetailInfo tx={tx} onPickCategory={(): void => c.setPicking(true)} />
      <DetailExtras tx={tx} onRefund={(): void => c.setRefunding(true)} />
      {kind ? <CategoryPicker visible={c.picking} onClose={(): void => c.setPicking(false)} kind={kind} selectedId={tx.category?.id} onSelect={(category): void => void c.changeCategory(category)} /> : null}
      <RuleOfferSheet entryId={tx.id} />
      <RefundSheet tx={tx} controller={c} />
    </SheetFrame>
  );
};

const TransactionDetailScreen: FC = (): ReactElement => {
  const { id } = useLocalSearchParams<{ id: string }>();
  const { t } = useT('money');
  const query = useTransaction(id);
  const successor = query.data?.status === 'void' ? query.data.supersededById : null;
  const focused = useIsFocused();

  // A superseded version redirects to its successor, but only while this screen
  // is focused: router.replace acts on the focused route, so redirecting from
  // underneath the edit screen would replace the edit screen instead.
  useEffect((): void => {
    if (successor && focused) router.replace(transactionRoute(successor));
  }, [successor, focused]);

  if (query.data && !successor) return <Detail tx={query.data} />;
  return (
    <SheetFrame title={t('sheet.title')} onClose={closeDetail} testID="tx-detail-screen">
      {query.isLoading || successor ? <LoadingState /> : <ErrorState error={query.error} onRetry={(): void => void query.refetch()} />}
    </SheetFrame>
  );
};

export default TransactionDetailScreen;
