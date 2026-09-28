// Local draft state with autosave (debounced PUT /v1/bills/:id/draft with
// expectedVersion). A 409 version_conflict (for example members claiming
// items in self-claim mode) refetches, rebases the local edits and retries.
// Newer server versions (realtime) replace the draft when nothing is pending.
import { isApiError } from '@finly/api-client';
import { BillDetail } from '@finly/validation';
import { useQueryClient } from '@tanstack/react-query';
import { useCallback, useEffect, useRef, useState } from 'react';

import { api } from '@/lib/api';

import { billKeys, fetchBill } from './api';
import { fromDetail, rebase, toInput, type Draft } from './draft';

export type SaveState = 'idle' | 'saving' | 'saved' | 'error';

const DEBOUNCE_MS = 700;

export function useDraftEditor(bill: BillDetail) {
  const queryClient = useQueryClient();
  const [draft, setDraftState] = useState<Draft>(() => fromDetail(bill));
  const [saveState, setSaveState] = useState<SaveState>('idle');
  const [saveError, setSaveError] = useState<unknown>(null);
  const draftRef = useRef(draft);
  const versionRef = useRef(bill.version);
  /** Increments on every local edit; a save is clean when no edit happened since it started. */
  const editRef = useRef(0);
  const savedEditRef = useRef(0);
  const timer = useRef<ReturnType<typeof setTimeout> | null>(null);
  const inFlight = useRef<Promise<void> | null>(null);

  const setDraft = useCallback((next: Draft) => {
    draftRef.current = next;
    setDraftState(next);
  }, []);

  const saveNow = useCallback(async (): Promise<void> => {
    if (timer.current) {
      clearTimeout(timer.current);
      timer.current = null;
    }
    if (inFlight.current) await inFlight.current;
    if (savedEditRef.current === editRef.current) return;
    const run = (async () => {
      setSaveState('saving');
      for (let attempt = 0; attempt < 3; attempt++) {
        const editAtStart = editRef.current;
        try {
          const raw = await api.put<unknown>(`/v1/bills/${bill.id}/draft`, toInput(draftRef.current, versionRef.current));
          const saved = BillDetail.parse(raw);
          savedEditRef.current = editAtStart;
          // A claim may have landed after this save and been fetched already: never go back.
          if (saved.version >= versionRef.current) {
            versionRef.current = saved.version;
            queryClient.setQueryData(billKeys.detail(bill.id), saved);
          }
          setSaveError(null);
          setSaveState(editRef.current === editAtStart ? 'saved' : 'idle');
          return;
        } catch (error) {
          if (isApiError(error) && error.code === 'version_conflict' && attempt < 2) {
            const fresh = await fetchBill(bill.id);
            versionRef.current = fresh.version;
            setDraft(rebase(draftRef.current, fresh));
            queryClient.setQueryData(billKeys.detail(bill.id), fresh);
            continue;
          }
          setSaveError(error);
          setSaveState('error');
          return;
        }
      }
    })();
    inFlight.current = run;
    try {
      await run;
    } finally {
      inFlight.current = null;
    }
  }, [bill.id, queryClient, setDraft]);

  const update = useCallback(
    (fn: (d: Draft) => Draft) => {
      const next = fn(draftRef.current);
      if (next === draftRef.current) return;
      editRef.current += 1;
      setDraft(next);
      setSaveState('idle');
      if (timer.current) clearTimeout(timer.current);
      timer.current = setTimeout(() => void saveNow(), DEBOUNCE_MS);
    },
    [saveNow, setDraft],
  );

  // A newer version from the server (claims, another device, a receipt scan).
  useEffect(() => {
    if (bill.version <= versionRef.current) return;
    versionRef.current = bill.version;
    const pending = savedEditRef.current !== editRef.current || inFlight.current !== null;
    setDraft(pending ? rebase(draftRef.current, bill) : fromDetail(bill));
  }, [bill, setDraft]);

  // Flush on unmount so leaving the screen never loses an edit.
  useEffect(
    () => () => {
      if (timer.current) {
        clearTimeout(timer.current);
        timer.current = null;
        void saveNow();
      }
    },
    [saveNow],
  );

  return {
    draft,
    update,
    saveNow,
    saveState,
    saveError,
    /** The version the next save or publish is based on. */
    version: () => versionRef.current,
    /** True when every local edit reached the server. */
    isSaved: () => savedEditRef.current === editRef.current,
    /** Apply an optimistic change that the server already has (self-claim toggles). */
    applyLocal: (fn: (d: Draft) => Draft) => setDraft(fn(draftRef.current)),
  };
}
