// Review (F3 step 3): the zoomable receipt image with a box over every line
// the parser read, linked to an editable list (items, charges, discounts,
// printed total). Tapping a row highlights its region; tapping a box selects
// its row; tapping a grey (unrecognized) box adds that line as an item. The
// reconciliation badge says "Cocok dengan total struk" or "Selisih Rp 1.200".
// Edits autosave to the scan; "Pakai untuk tagihan" writes the list to the
// bill draft (PUT /v1/bills/:id/draft).
import { useT } from '@finly/i18n/react';
import { receiptDraftTotals, type BillChargeInput, type BillDiscountInput, type BillItemInput, type ReceiptDraft, type ReceiptScan } from '@finly/validation';
import { useQueryClient } from '@tanstack/react-query';
import { router } from 'expo-router';
import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { Pressable, ScrollView, View } from 'react-native';

import { billKeys, fetchBill } from '@/features/bills/api';
import { ChargeSheet, DiscountSheet, newCharge, newDiscount } from '@/features/bills/components/ChargeSheet';
import { ItemSheet } from '@/features/bills/components/ItemSheet';
import { emptyItem } from '@/features/bills/draft';
import { errorMessage } from '@/lib/errors';
import { formatMoney } from '@/lib/money';
import { Amount, AmountInput, Badge, Button, Card, confirm, IconButton, Screen, SectionHeader, SwitchRow, Text, TextField, toast, useLayout, useTheme } from '@/ui';

import { applyToBill, receiptKeys, receiptsApi } from './api';
import { ReceiptImage, type Overlay } from './ReceiptImage';
import { itemFromLine, mergeItemWithNext, removeById, setTaxInclusive, splitItem, upsertById } from './review';

const SAVE_DEBOUNCE_MS = 800;

type Section = 'items' | 'charges' | 'total';

type SaveState = 'idle' | 'saving' | 'saved' | 'error';

function useReviewDraft(scan: ReceiptScan) {
  const [draft, setDraftState] = useState<ReceiptDraft>(
    () => scan.draft ?? { merchant: null, occurredAt: null, printedTotalMinor: null, items: [], charges: [], discounts: [] },
  );
  const draftRef = useRef(draft);
  const [saveState, setSaveState] = useState<SaveState>('idle');
  const timer = useRef<ReturnType<typeof setTimeout> | null>(null);
  const dirty = useRef(false);

  const saveNow = useCallback(async () => {
    if (timer.current) {
      clearTimeout(timer.current);
      timer.current = null;
    }
    if (!dirty.current) return;
    dirty.current = false;
    setSaveState('saving');
    try {
      await receiptsApi.saveDraft(scan.id, draftRef.current);
      setSaveState(dirty.current ? 'idle' : 'saved');
    } catch {
      dirty.current = true;
      setSaveState('error');
    }
  }, [scan.id]);

  const update = useCallback(
    (fn: (d: ReceiptDraft) => ReceiptDraft) => {
      const next = fn(draftRef.current);
      if (next === draftRef.current) return;
      draftRef.current = next;
      dirty.current = true;
      setDraftState(next);
      setSaveState('idle');
      if (timer.current) clearTimeout(timer.current);
      timer.current = setTimeout(() => void saveNow(), SAVE_DEBOUNCE_MS);
    },
    [saveNow],
  );

  // Leaving the screen never loses an edit.
  useEffect(
    () => () => {
      if (timer.current) void saveNow();
    },
    [saveNow],
  );

  return { draft, draftRef, update, saveNow, saveState };
}

export function ReceiptReview({ scan }: { scan: ReceiptScan }) {
  const { t, locale } = useT('receipts');
  const { t: tb } = useT('bills');
  const { colors, spacing, radius } = useTheme();
  const { height: windowHeight, width: windowWidth, sideNavWidth } = useLayout();
  // Desktop and large tablets: the photo and the list side by side.
  const twoPane = windowWidth - sideNavWidth >= 900;
  const queryClient = useQueryClient();
  const { draft, draftRef, update, saveNow, saveState } = useReviewDraft(scan);
  const [selectedId, setSelectedId] = useState<string | null>(null);
  const [editingItem, setEditingItem] = useState<{ item: BillItemInput; isNew: boolean } | null>(null);
  const [editingCharge, setEditingCharge] = useState<{ charge: BillChargeInput; isNew: boolean } | null>(null);
  const [editingDiscount, setEditingDiscount] = useState<{ discount: BillDiscountInput; isNew: boolean } | null>(null);
  const [applying, setApplying] = useState(false);
  const listRef = useRef<ScrollView>(null);
  // Row positions for "tap a box → scroll to its row": a row's y is relative to its section card.
  const rowY = useRef(new Map<string, { section: Section; y: number }>());
  const sectionY = useRef<Record<Section, number>>({ items: 0, charges: 0, total: 0 });

  const totals = useMemo(() => receiptDraftTotals(draft), [draft]);
  const low = useMemo(() => new Set(scan.lowConfidenceIds), [scan.lowConfidenceIds]);

  const overlays = useMemo<Overlay[]>(() => {
    const out: Overlay[] = [];
    for (const item of draft.items) {
      const box = item.bbox ?? scan.regions[item.id];
      if (box) out.push({ id: item.id, bbox: box, kind: 'item', label: item.name, low: low.has(item.id) });
    }
    for (const c of draft.charges) {
      const box = scan.regions[c.id];
      if (box) out.push({ id: c.id, bbox: box, kind: 'charge', label: c.label || tb(`charge.kinds.${c.kind}`), low: low.has(c.id) });
    }
    for (const d of draft.discounts) {
      const box = scan.regions[d.id];
      if (box) out.push({ id: d.id, bbox: box, kind: 'discount', label: d.label || t('review.discount') });
    }
    const total = scan.regions.total;
    if (total) out.push({ id: 'total', bbox: total, kind: 'charge', label: t('review.printedTotal') });
    const used = new Set(out.map((o) => `${o.bbox.x}:${o.bbox.y}`));
    scan.lines.forEach((line, index) => {
      if (!line.used && !used.has(`${line.bbox.x}:${line.bbox.y}`) && /\d{3}/.test(line.text)) {
        out.push({ id: `line:${index}`, bbox: line.bbox, kind: 'line', label: line.text });
      }
    });
    return out;
  }, [draft, scan.regions, scan.lines, low, t, tb]);

  const unusedCount = overlays.filter((o) => o.kind === 'line').length;
  const itemIndex = editingItem ? draft.items.findIndex((i) => i.id === editingItem.item.id) : -1;

  const scrollListTo = (id: string) => {
    const row = rowY.current.get(id);
    if (row) listRef.current?.scrollTo({ y: Math.max(0, sectionY.current[row.section] + row.y - spacing.lg), animated: true });
  };

  const onOverlay = async (overlay: Overlay) => {
    if (overlay.kind !== 'line') {
      setSelectedId(overlay.id);
      scrollListTo(overlay.id);
      return;
    }
    setSelectedId(overlay.id);
    const add = await confirm({ title: t('review.addLineTitle'), body: overlay.label, confirmLabel: t('review.addLine') });
    if (add) setEditingItem({ item: itemFromLine(overlay.label, overlay.bbox), isNew: true });
  };

  const apply = async () => {
    if (!scan.billId) return;
    if (draft.items.length === 0 && !(await confirm({ title: t('review.noItemsTitle'), body: t('review.noItemsBody'), confirmLabel: t('review.applyAnyway') }))) return;
    if (
      totals.matches === false &&
      !(await confirm({
        title: t('review.mismatchTitle'),
        body: t('review.mismatchBody', { amount: formatMoney(Math.abs(totals.differenceMinor)) }),
        confirmLabel: t('review.applyAnyway'),
        cancelLabel: t('review.keepChecking'),
      }))
    ) {
      return;
    }
    setApplying(true);
    try {
      await saveNow();
      const bill = await fetchBill(scan.billId);
      if (bill.items.length > 0 && !(await confirm({ title: t('review.replaceTitle'), body: t('review.replaceBody', { count: bill.items.length }), confirmLabel: t('review.replace') }))) {
        return;
      }
      const updated = await applyToBill(scan, draftRef.current, bill.me.participantId ?? undefined);
      queryClient.setQueryData(billKeys.detail(updated.id), updated);
      await receiptsApi.saveDraft(scan.id, draftRef.current, true).catch(() => undefined);
      void queryClient.invalidateQueries({ queryKey: receiptKeys.list });
      toast.success(t('review.applied'));
      router.replace(`/bills/${updated.id}`);
    } catch (error) {
      toast.error(errorMessage(error, t));
    } finally {
      setApplying(false);
    }
  };

  const badge =
    totals.matches === true ? (
      <Badge label={tb('editor.match')} tone="positive" testID="receipt-reconcile" />
    ) : totals.matches === false ? (
      <Badge label={t('review.difference', { amount: formatMoney(Math.abs(totals.differenceMinor)) })} tone="warning" testID="receipt-reconcile" />
    ) : (
      <Badge label={t('review.noPrintedTotal')} tone="neutral" testID="receipt-reconcile" />
    );

  const allTaxInclusive = draft.items.length > 0 && draft.items.every((i) => i.taxInclusive);
  const occurred = draft.occurredAt ? new Date(draft.occurredAt) : null;

  const rowStyle = (id: string) => ({
    flexDirection: 'row' as const,
    alignItems: 'center' as const,
    gap: spacing.sm,
    paddingVertical: spacing.sm,
    paddingHorizontal: spacing.md,
    minHeight: 52,
    borderRadius: radius.md,
    backgroundColor: selectedId === id ? colors.primarySoft : 'transparent',
  });
  // The row's select area; its edit button sits beside it (a button inside a button is invalid HTML on the web).
  const rowTap = { flex: 1, minWidth: 0, flexDirection: 'row' as const, alignItems: 'center' as const, gap: spacing.sm, alignSelf: 'stretch' as const };

  return (
    <Screen
      back={scan.billId ? `/bills/${scan.billId}` : '/patungan'}
      title={t('review.title')}
      subtitle={saveState === 'saving' ? t('review.saving') : saveState === 'saved' ? t('review.saved') : saveState === 'error' ? t('review.saveFailed') : undefined}
      scroll={false}
      width={twoPane ? 'wide' : 'form'}
      testID="receipt-review"
      footer={
        <Button
          label={t('review.apply')}
          icon="checkmark-circle-outline"
          onPress={() => void apply()}
          loading={applying}
          disabled={!scan.billId}
          fullWidth
          testID="receipt-apply"
        />
      }
    >
      <View style={twoPane ? { flex: 1, flexDirection: 'row', gap: spacing.xl } : { flex: 1, gap: spacing.lg }}>
        <View style={twoPane ? { flex: 1, minWidth: 0 } : { height: Math.max(220, Math.round(windowHeight * 0.36)) }}>
          {scan.image ? (
            <ReceiptImage uri={scan.image.url} width={scan.image.width} height={scan.image.height} overlays={overlays} selectedId={selectedId} onSelect={(o) => void onOverlay(o)} />
          ) : null}
        </View>

        <ScrollView ref={listRef} style={{ flex: 1, minWidth: 0 }} contentContainerStyle={{ gap: spacing.md, paddingBottom: spacing.xl }} keyboardShouldPersistTaps="handled" testID="receipt-review-list">
          {scan.duplicates.length > 0 ? (
            <Card testID="receipt-review-duplicate">
              <Text variant="bodyStrong">{t('duplicate.title')}</Text>
              {scan.duplicates.map((d) => (
                <Text key={d.scanId} variant="caption" color="textMuted">
                  {t('duplicate.body', { title: d.billTitle ?? '' })}
                </Text>
              ))}
            </Card>
          ) : null}
          {!scan.billId ? (
            <Card>
              <Text variant="caption" color="warning" accessibilityRole="alert">
                {t('review.billGone')}
              </Text>
            </Card>
          ) : null}

          <Card>
            <View style={{ gap: spacing.sm }}>
              <View style={{ flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center', gap: spacing.sm, flexWrap: 'wrap' }}>
                {badge}
                {scan.source === 'llm' ? <Badge label={t('review.llm')} tone="info" /> : null}
                {scan.source === 'vision' ? <Badge label={t('review.vision')} tone="info" testID="receipt-source-vision" /> : null}
              </View>
              <TextField
                label={t('review.merchant')}
                value={draft.merchant ?? ''}
                onChangeText={(merchant) => update((d) => ({ ...d, merchant: merchant || null }))}
                maxLength={120}
                testID="receipt-merchant"
              />
              {occurred ? (
                <Text variant="caption" color="textMuted" testID="receipt-date">
                  {t('review.date', { date: occurred.toLocaleString(locale === 'en' ? 'en-GB' : 'id-ID', { dateStyle: 'medium', timeStyle: 'short' }) })}
                </Text>
              ) : null}
              {low.size > 0 ? (
                <Text variant="caption" color="warning">
                  {t('review.lowHint')}
                </Text>
              ) : null}
            </View>
          </Card>

          <SectionHeader title={t('review.items', { count: draft.items.length })} />
          <View onLayout={(e) => (sectionY.current.items = e.nativeEvent.layout.y)}>
            <Card padded={false} testID="receipt-items">
              {draft.items.length === 0 ? (
                <Text variant="caption" color="textMuted" style={{ padding: spacing.md }}>
                  {t('review.noItems')}
                </Text>
              ) : null}
              {draft.items.map((item, index) => (
                <View key={item.id} onLayout={(e) => rowY.current.set(item.id, { section: 'items', y: e.nativeEvent.layout.y })} style={rowStyle(item.id)}>
                  <Pressable
                    accessibilityRole="button"
                    accessibilityLabel={`${item.name}, ${formatMoney((item.lineTotalMinor ?? item.qty * item.unitPriceMinor) - (item.discountMinor ?? 0))}`}
                    accessibilityState={{ selected: selectedId === item.id }}
                    aria-selected={selectedId === item.id}
                    onPress={() => setSelectedId(item.id)}
                    onLongPress={() => setEditingItem({ item, isNew: false })}
                    style={rowTap}
                    testID={`receipt-item-${index}`}
                  >
                    <View style={{ flex: 1, minWidth: 0 }}>
                      <Text variant="bodyStrong" numberOfLines={2}>
                        {item.name}
                      </Text>
                      <Text variant="caption" color="textMuted">
                        {item.qty > 1 ? `${item.qty} × ${formatMoney(item.unitPriceMinor)}` : t('review.one')}
                        {item.discountMinor ? ` · ${t('review.lineDiscount', { amount: formatMoney(item.discountMinor) })}` : ''}
                      </Text>
                      {low.has(item.id) ? <Badge label={t('review.check')} tone="warning" /> : null}
                    </View>
                    <Amount value={(item.lineTotalMinor ?? item.qty * item.unitPriceMinor) - (item.discountMinor ?? 0)} />
                  </Pressable>
                  <IconButton icon="create-outline" accessibilityLabel={t('review.editItem', { name: item.name })} onPress={() => setEditingItem({ item, isNew: false })} testID={`receipt-item-edit-${index}`} />
                </View>
              ))}
            </Card>
          </View>
          <Button label={t('review.addItem')} icon="add" variant="secondary" onPress={() => setEditingItem({ item: emptyItem(), isNew: true })} testID="receipt-add-item" />
          {unusedCount > 0 ? (
            <Text variant="caption" color="textMuted">
              {t('review.unusedHint', { count: unusedCount })}
            </Text>
          ) : null}

          <SectionHeader title={t('review.charges')} />
          <View onLayout={(e) => (sectionY.current.charges = e.nativeEvent.layout.y)}>
            <Card padded={false} testID="receipt-charges">
              {draft.charges.map((c, index) => (
                <View key={c.id} onLayout={(e) => rowY.current.set(c.id, { section: 'charges', y: e.nativeEvent.layout.y })} style={rowStyle(c.id)}>
                  <Pressable accessibilityRole="button" accessibilityState={{ selected: selectedId === c.id }} aria-selected={selectedId === c.id} onPress={() => setSelectedId(c.id)} style={rowTap} testID={`receipt-charge-${index}`}>
                    <View style={{ flex: 1, minWidth: 0 }}>
                      <Text variant="body">
                        {c.label || tb(`charge.kinds.${c.kind}`)}
                        {c.rateBps != null ? ` (${(c.rateBps / 100).toLocaleString(locale === 'en' ? 'en-GB' : 'id-ID')}%)` : ''}
                      </Text>
                      {low.has(c.id) ? <Badge label={t('review.check')} tone="warning" /> : null}
                    </View>
                    <Amount value={totals.chargeAmounts[c.id] ?? c.amountMinor ?? 0} />
                  </Pressable>
                  <IconButton icon="create-outline" accessibilityLabel={t('review.editCharge')} onPress={() => setEditingCharge({ charge: c, isNew: false })} testID={`receipt-charge-edit-${index}`} />
                </View>
              ))}
              {draft.discounts.map((d, index) => (
                <View key={d.id} onLayout={(e) => rowY.current.set(d.id, { section: 'charges', y: e.nativeEvent.layout.y })} style={rowStyle(d.id)}>
                  <Pressable accessibilityRole="button" accessibilityState={{ selected: selectedId === d.id }} aria-selected={selectedId === d.id} onPress={() => setSelectedId(d.id)} style={rowTap} testID={`receipt-discount-${index}`}>
                    <Text variant="body" style={{ flex: 1 }}>
                      {d.label || t('review.discount')}
                    </Text>
                    <Text variant="body" color="positive">
                      {`- ${formatMoney(d.amountMinor ?? 0)}`}
                    </Text>
                  </Pressable>
                  <IconButton icon="create-outline" accessibilityLabel={t('review.editDiscount')} onPress={() => setEditingDiscount({ discount: d, isNew: false })} />
                </View>
              ))}
              <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: spacing.sm, padding: spacing.md }}>
                <Button label={t('review.addCharge')} size="sm" variant="ghost" icon="add" onPress={() => setEditingCharge({ charge: newCharge(), isNew: true })} testID="receipt-add-charge" />
                <Button label={t('review.addDiscount')} size="sm" variant="ghost" icon="pricetag-outline" onPress={() => setEditingDiscount({ discount: newDiscount(), isNew: true })} />
              </View>
            </Card>
          </View>
          <Card padded={false}>
            <SwitchRow
              label={t('review.taxInclusive')}
              hint={t('review.taxInclusiveHint')}
              value={allTaxInclusive}
              onValueChange={(v) => update((d) => setTaxInclusive(d, v))}
              disabled={draft.items.length === 0}
              testID="receipt-tax-inclusive"
            />
          </Card>

          <View
            onLayout={(e) => {
              sectionY.current.total = e.nativeEvent.layout.y;
              rowY.current.set('total', { section: 'total', y: 0 });
            }}
          >
            <Card>
              <View style={{ gap: spacing.sm }}>
                <AmountInput
                  label={t('review.printedTotal')}
                  value={draft.printedTotalMinor}
                  onChange={(v) => update((d) => ({ ...d, printedTotalMinor: v }))}
                  keypad={false}
                  testID="receipt-printed-total"
                />
                <TotalRow label={t('review.itemsSubtotal')} value={totals.itemsSubtotalMinor} />
                {totals.discountTotalMinor ? <TotalRow label={t('review.discounts')} value={-totals.discountTotalMinor} /> : null}
                {totals.chargesTotalMinor ? <TotalRow label={t('review.chargesTotal')} value={totals.chargesTotalMinor} /> : null}
                <TotalRow label={t('review.computedTotal')} value={totals.computedTotalMinor} strong testID="receipt-computed-total" />
                {badge}
              </View>
            </Card>
          </View>
        </ScrollView>
      </View>

      <ItemSheet
        item={editingItem?.item ?? null}
        isNew={editingItem?.isNew ?? false}
        canMerge={itemIndex >= 0 && itemIndex < draft.items.length - 1}
        onClose={() => setEditingItem(null)}
        onSave={(item) => {
          update((d) => ({ ...d, items: upsertById(d.items, item) }));
          setSelectedId(item.id);
          setEditingItem(null);
        }}
        onDelete={(id) => {
          update((d) => ({ ...d, items: removeById(d.items, id) }));
          setEditingItem(null);
        }}
        onMerge={(id) => {
          update((d) => mergeItemWithNext(d, id));
          setEditingItem(null);
        }}
        onSplit={(id) => {
          update((d) => splitItem(d, id));
          setEditingItem(null);
        }}
      />
      <ChargeSheet
        charge={editingCharge?.charge ?? null}
        isNew={editingCharge?.isNew ?? false}
        onClose={() => setEditingCharge(null)}
        onSave={(charge) => {
          update((d) => ({ ...d, charges: upsertById(d.charges, charge) }));
          setEditingCharge(null);
        }}
        onDelete={(id) => {
          update((d) => ({ ...d, charges: removeById(d.charges, id) }));
          setEditingCharge(null);
        }}
      />
      <DiscountSheet
        discount={editingDiscount?.discount ?? null}
        isNew={editingDiscount?.isNew ?? false}
        onClose={() => setEditingDiscount(null)}
        onSave={(discount) => {
          update((d) => ({ ...d, discounts: upsertById(d.discounts, discount) }));
          setEditingDiscount(null);
        }}
        onDelete={(id) => {
          update((d) => ({ ...d, discounts: removeById(d.discounts, id) }));
          setEditingDiscount(null);
        }}
      />
    </Screen>
  );
}

function TotalRow({ label, value, strong, testID }: { label: string; value: number; strong?: boolean; testID?: string }) {
  return (
    <View style={{ flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center' }}>
      <Text variant={strong ? 'bodyStrong' : 'caption'} color={strong ? 'text' : 'textMuted'}>
        {label}
      </Text>
      <Amount value={value} testID={testID} />
    </View>
  );
}
