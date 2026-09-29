// After a recategorization (F11): "Selalu kategorikan [merchant] sebagai
// [kategori]?" and "Terapkan juga ke N transaksi serupa?".
import { useT } from '@finly/i18n/react';
import { useQuery } from '@tanstack/react-query';
import { useState } from 'react';
import { create } from 'zustand';

import { Button, Sheet, SwitchRow, Text, toast } from '@/ui';

import { invalidateMoney, moneyApi, useCategories } from '../api';
import { moneyErrorMessage } from '../errors';
import { categoryName } from '../format';

export interface RuleOffer {
  entryId: string;
  merchant: string;
  categoryId: string;
}

/** Set after a category change; the detail screen of `entryId` shows the offer. */
export const useRuleOffer = create<{ offer: RuleOffer | null }>()(() => ({ offer: null }));

export function RuleOfferSheet({ entryId }: { entryId: string }) {
  const { t, locale } = useT('money');
  const offer = useRuleOffer((s) => (s.offer?.entryId === entryId ? s.offer : null));
  const categories = useCategories();
  const [always, setAlways] = useState(true);
  const [applySimilar, setApplySimilar] = useState(true);
  const [saving, setSaving] = useState(false);
  const similar = useQuery({
    queryKey: ['transactions', entryId, 'similar'],
    queryFn: () => moneyApi.similar(entryId),
    enabled: Boolean(offer),
  });
  if (!offer) return null;
  const category = categories.data?.find((c) => c.id === offer.categoryId);
  const count = similar.data?.count ?? 0;
  const close = () => useRuleOffer.setState({ offer: null });

  const save = async () => {
    setSaving(true);
    try {
      if (always) {
        const res = await moneyApi.createRule({ merchant: offer.merchant, categoryId: offer.categoryId, applyToSimilar: applySimilar && count > 0 });
        toast.success(res.appliedCount > 0 ? `${t('rules.created')}. ${t('rules.applied', { count: res.appliedCount })}` : t('rules.created'));
      } else if (applySimilar && count > 0 && similar.data) {
        const res = await moneyApi.bulkEdit({ entryIds: similar.data.entryIds, categoryId: offer.categoryId });
        toast.success(t('rules.applied', { count: res.results.filter((r) => r.status === 'updated').length }));
      }
      await invalidateMoney();
      close();
    } catch (error) {
      toast.error(moneyErrorMessage(error));
    } finally {
      setSaving(false);
    }
  };

  return (
    <Sheet
      visible
      onClose={close}
      title={t('rules.offerTitle')}
      testID="rule-offer"
      footer={
        <>
          <Button label={t('common:actions.save')} onPress={() => void save()} loading={saving} disabled={!always && !(applySimilar && count > 0)} fullWidth testID="rule-offer-save" />
          <Button label={t('rules.no')} variant="ghost" onPress={close} fullWidth testID="rule-offer-no" />
        </>
      }
    >
      <SwitchRow label={t('rules.always', { merchant: offer.merchant, category: categoryName(category, locale) })} value={always} onValueChange={setAlways} testID="rule-offer-always" />
      {count > 0 ? (
        <SwitchRow label={t('rules.applySimilar', { count })} value={applySimilar} onValueChange={setApplySimilar} testID="rule-offer-similar" />
      ) : similar.isLoading ? (
        <Text variant="caption" color="textMuted">
          {t('common:states.loading')}
        </Text>
      ) : null}
    </Sheet>
  );
}
