// Delete with a 5-second undo (F10): the row disappears at once, a toast
// offers "Urungkan", and only after 5 seconds does the app call DELETE (which
// posts reversing entries on the server).
import { create } from 'zustand';

import { t } from '@/lib/i18n';
import { toast } from '@/ui';

import { invalidateMoney, moneyApi } from './api';
import { moneyErrorMessage } from './errors';

export const UNDO_MS = 5000;

export const usePendingDeletes = create<{ ids: string[] }>()(() => ({ ids: [] }));

function unhide(id: string): void {
  usePendingDeletes.setState((s) => ({ ids: s.ids.filter((x) => x !== id) }));
}

export function deleteWithUndo(id: string): void {
  usePendingDeletes.setState((s) => ({ ids: [...s.ids.filter((x) => x !== id), id] }));
  let undone = false;
  const timer = setTimeout(() => {
    if (undone) return;
    void (async () => {
      try {
        await moneyApi.deleteTransaction(id);
        await invalidateMoney();
      } catch (error) {
        toast.error(`${t('money:detail.deleteFailed')}: ${moneyErrorMessage(error)}`);
      } finally {
        unhide(id);
      }
    })();
  }, UNDO_MS);
  toast.show(t('money:detail.deleted'), {
    durationMs: UNDO_MS,
    action: {
      label: t('money:detail.undo'),
      onPress: () => {
        undone = true;
        clearTimeout(timer);
        unhide(id);
      },
    },
  });
}
