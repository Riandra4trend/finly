// Review Inbox actions shared by the list and the detail screen: confirm (asks
// for a missing account once, then the server remembers it), ignore, undo,
// suggestion links (bill payment, existing entry, settlement), and the
// follow-ups a confirm can return (auto-confirm rule offer, balance check).
import { useT } from '@finly/i18n/react';
import type { AccountView, CandidateConfirmInput, CandidateConfirmResult, CandidateView } from '@finly/validation';
import { useState, type ReactNode } from 'react';

import { moneyApi } from '@/features/money/api';
import { AccountPicker } from '@/features/money/components/Pickers';
import { api } from '@/lib/api';
import { errorMessage } from '@/lib/errors';
import { formatMoney } from '@/lib/money';
import { confirm as confirmDialog, toast } from '@/ui';

import { captureApi, invalidateCapture } from './api';

interface Picking {
  candidate: CandidateView;
  field: 'account' | 'transferAccount';
  input: CandidateConfirmInput;
  onDone?: () => void;
}

export function useReviewActions() {
  const { t } = useT('capture');
  const [busy, setBusy] = useState<string | null>(null);
  const [picking, setPicking] = useState<Picking | null>(null);

  const fail = (error: unknown) => toast.error(errorMessage(error, t));

  const undo = async (c: Pick<CandidateView, 'id'>) => {
    try {
      await captureApi.undo(c.id);
      await invalidateCapture();
      toast.show(t('card.undone'));
    } catch (error) {
      fail(error);
    }
  };

  const followUp = async (c: CandidateView, result: CandidateConfirmResult) => {
    toast.success(t('card.confirmed'), { action: { label: t('card.undo'), onPress: () => void undo(c) } });
    if (result.categoryRuleCreated && (result.candidate.merchant ?? c.title)) {
      toast.show(t('card.categoryLearned', { merchant: result.candidate.merchant ?? c.title }));
    }
    const offer = result.ruleOffer;
    if (offer) {
      const accepted = await confirmDialog({
        title: t('offer.ruleTitle'),
        body: t('offer.ruleBody', { source: offer.sourceName, amount: formatMoney(offer.maxAmountMinor) }),
        confirmLabel: t('offer.ruleAccept'),
      });
      if (accepted) {
        try {
          await captureApi.createRule({ sourceCode: offer.sourceCode, direction: offer.direction, maxAmountMinor: offer.maxAmountMinor });
          toast.success(t('offer.ruleCreated'));
          await invalidateCapture();
        } catch (error) {
          fail(error);
        }
      }
    }
    const check = result.balanceCheck;
    if (check && check.capturedBalanceMinor % 100 === 0 && check.capturedBalanceMinor >= 0) {
      const accepted = await confirmDialog({
        title: t('offer.balanceTitle'),
        body: t('offer.balanceBody', { account: check.accountName, captured: formatMoney(check.capturedBalanceMinor), book: formatMoney(check.bookBalanceMinor) }),
        confirmLabel: t('offer.balanceAccept'),
      });
      if (accepted) {
        try {
          await moneyApi.adjustBalance(check.accountId, check.capturedBalanceMinor);
          toast.success(t('offer.balanceDone'));
          await invalidateCapture();
        } catch (error) {
          fail(error);
        }
      }
    }
  };

  /** Confirms; opens the account picker first when an account is still missing. */
  const confirm = async (c: CandidateView, input: CandidateConfirmInput = {}, onDone?: () => void): Promise<boolean> => {
    const merged = { ...input };
    const txType = merged.txType ?? c.txType;
    const hasAccount = Boolean(merged.accountId ?? c.account);
    const hasCounter = merged.transferAccountId !== undefined ? Boolean(merged.transferAccountId) : Boolean(c.transferAccount);
    if (!hasAccount) {
      setPicking({ candidate: c, field: 'account', input: merged, onDone });
      return false;
    }
    if (txType === 'transfer' && !hasCounter) {
      setPicking({ candidate: c, field: 'transferAccount', input: merged, onDone });
      return false;
    }
    setBusy(c.id);
    try {
      const result = await captureApi.confirm(c.id, merged);
      await invalidateCapture();
      onDone?.();
      void followUp(c, result);
      return true;
    } catch (error) {
      fail(error);
      return false;
    } finally {
      setBusy(null);
    }
  };

  const ignore = async (c: CandidateView) => {
    setBusy(c.id);
    try {
      await captureApi.ignore(c.id);
      await invalidateCapture();
      toast.show(t('card.ignored'), { action: { label: t('card.undo'), onPress: () => void undo(c) } });
    } catch (error) {
      fail(error);
    } finally {
      setBusy(null);
    }
  };

  const link = async (c: CandidateView, input: CandidateConfirmInput) => {
    setBusy(c.id);
    try {
      await captureApi.confirm(c.id, input);
      await invalidateCapture();
      toast.success(t('card.linked'), { action: { label: t('card.undo'), onPress: () => void undo(c) } });
    } catch (error) {
      fail(error);
    } finally {
      setBusy(null);
    }
  };

  /** "Tandai diterima": the settlement flow confirms the obligation and links this capture. */
  const markReceived = async (c: CandidateView) => {
    const obligationId = c.suggestion?.obligationId;
    if (!obligationId) return;
    setBusy(c.id);
    try {
      await api.post(`/v1/obligations/${obligationId}/confirm`, { captureCandidateId: c.id, ...(c.account ? { receivingAccountId: c.account.id } : {}) }, { idempotencyKey: true });
      await invalidateCapture();
      toast.success(t('card.linked'));
    } catch (error) {
      fail(error);
    } finally {
      setBusy(null);
    }
  };

  const onPick = (account: AccountView) => {
    const p = picking;
    setPicking(null);
    if (!p) return;
    const input = p.field === 'account' ? { ...p.input, accountId: account.id } : { ...p.input, transferAccountId: account.id };
    void confirm(p.candidate, input, p.onDone);
  };

  const pickerTitle = picking
    ? picking.field === 'account'
      ? t('card.chooseAccountTitle')
      : picking.candidate.direction === 'out'
        ? t('card.chooseTransferTo')
        : t('card.chooseTransferFrom')
    : undefined;
  const excludeId = picking?.field === 'transferAccount' ? (picking.input.accountId ?? picking.candidate.account?.id ?? null) : null;

  const element: ReactNode = (
    <AccountPicker visible={Boolean(picking)} onClose={() => setPicking(null)} onSelect={onPick} title={pickerTitle} excludeId={excludeId} />
  );

  return { busy, confirm, ignore, undo, link, markReceived, element };
}
