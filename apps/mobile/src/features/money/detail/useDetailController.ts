import { useT } from '@finly/i18n/react';
import type { CategoryView, TransactionDetail } from '@finly/validation';
import { router } from 'expo-router';
import { useState } from 'react';

import { ROUTES } from '@/features/shell/routes';
import { newIdempotencyKey } from '@/lib/api';
import { toast } from '@/ui';

import { invalidateMoney, moneyApi } from '../api';
import { useRuleOffer } from '../components/RuleOfferSheet';
import { deleteWithUndo } from '../deletion';
import { moneyErrorMessage } from '../errors';

export type TDetailController = {
  busy: boolean;
  picking: boolean;
  setPicking: (open: boolean) => void;
  refunding: boolean;
  setRefunding: (open: boolean) => void;
  refundAmount: number | null;
  setRefundAmount: (amount: number | null) => void;
  refundAccountId: string | null;
  setRefundAccountId: (id: string | null) => void;
  changeCategory: (category: CategoryView) => Promise<void>;
  saveRefund: () => Promise<void>;
  remove: () => void;
  close: () => void;
};

export const closeDetail = (): void => {
  if (router.canGoBack()) router.back();
  else router.replace(ROUTES.AKTIVITAS);
};

export const useDetailController = (tx: TransactionDetail): TDetailController => {
  const { t } = useT('money');
  const [busy, setBusy] = useState(false);
  const [picking, setPicking] = useState(false);
  const [refunding, setRefunding] = useState(false);
  const [refundAmount, setRefundAmount] = useState<number | null>(null);
  const [refundAccountId, setRefundAccountId] = useState<string | null>(null);

  const changeCategory = async (category: CategoryView): Promise<void> => {
    if (category.id === tx.category?.id) return;
    setBusy(true);
    try {
      const updated = await moneyApi.editTransaction(tx.id, { categoryId: category.id });
      await invalidateMoney();
      if (tx.merchant) useRuleOffer.setState({ offer: { entryId: updated.id, merchant: tx.merchant, categoryId: category.id } });
      toast.success(t('form.updated'));
    } catch (error) {
      toast.error(moneyErrorMessage(error));
    } finally {
      setBusy(false);
    }
  };

  const saveRefund = async (): Promise<void> => {
    if (!refundAmount) return;
    setBusy(true);
    try {
      await moneyApi.refund(tx.id, { id: newIdempotencyKey(), amountMinor: refundAmount, ...(refundAccountId ? { accountId: refundAccountId } : {}) });
      await invalidateMoney();
      toast.success(t('detail.refundSaved'));
      setRefunding(false);
      setRefundAmount(null);
    } catch (error) {
      toast.error(moneyErrorMessage(error));
    } finally {
      setBusy(false);
    }
  };

  const remove = (): void => {
    deleteWithUndo(tx.id);
    closeDetail();
  };

  return {
    busy,
    picking,
    setPicking,
    refunding,
    setRefunding,
    refundAmount,
    setRefundAmount,
    refundAccountId,
    setRefundAccountId,
    changeCategory,
    saveRefund,
    remove,
    close: closeDetail,
  };
};
