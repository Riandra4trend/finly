// "Kenapa segini?": one person's share as items, their part of discounts,
// service and taxes, and the rounding adjustment. Every row comes from the
// split engine, so the rows add up exactly to the share.
import { useT } from '@finly/i18n/react';
import type { ShareView } from '@finly/validation';
import { View } from 'react-native';

import { Amount, Divider, Sheet, Text, useTheme } from '@/ui';

import { Row } from './Chip';

export function ShareBreakdown({ share, testID }: { share: ShareView; testID?: string }) {
  const { t } = useT('bills');
  const { spacing } = useTheme();
  return (
    <View style={{ gap: spacing.sm }} testID={testID}>
      {share.items.map((item) => (
        <Row key={item.itemId} label={item.totalWeight > 1 ? `${item.name} (${t('summary.shared', { weight: item.weight, total: item.totalWeight })})` : item.name}>
          <Amount value={item.amountMinor} variant="body" alwaysVisible />
        </Row>
      ))}
      {share.discountMinor !== 0 ? (
        <Row label={t('summary.discount')}>
          <Amount value={-share.discountMinor} variant="body" alwaysVisible />
        </Row>
      ) : null}
      {share.charges
        .filter((c) => c.amountMinor !== 0)
        .map((c) => (
          <Row key={c.chargeId} label={c.label || t(`charge.kinds.${c.kind}`)}>
            <Amount value={c.amountMinor} variant="body" alwaysVisible />
          </Row>
        ))}
      {share.roundingMinor !== 0 ? (
        <Row label={t('summary.roundingAdjustment')}>
          <Amount value={share.roundingMinor} variant="body" sign="always" alwaysVisible />
        </Row>
      ) : null}
      <Divider />
      <Row label={t('summary.total')} strong>
        <Amount value={share.totalMinor} variant="bodyStrong" alwaysVisible testID={testID ? `${testID}-total` : undefined} />
      </Row>
    </View>
  );
}

export function ShareBreakdownSheet({ share, name, onClose }: { share: ShareView | null; name: string; onClose: () => void }) {
  const { t } = useT('bills');
  return (
    <Sheet visible={share !== null} onClose={onClose} title={t('summary.whyTitle', { name })} testID="bill-why-sheet">
      {share ? (
        <>
          <Text variant="caption" color="textMuted">
            {t('summary.why')}
          </Text>
          <ShareBreakdown share={share} testID="bill-why" />
        </>
      ) : null}
    </Sheet>
  );
}
