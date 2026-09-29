// One payment method (F6): masked details, reveal and copy with PIN, QRIS
// view, default per circle, who can see it, edit and archive (PIN).
import type { RevealedPaymentMethod } from '@finly/validation';
import { useT } from '@finly/i18n/react';
import { useQueryClient } from '@tanstack/react-query';
import * as Clipboard from 'expo-clipboard';
import { router, useLocalSearchParams } from 'expo-router';
import { useState } from 'react';
import { View } from 'react-native';

import { useSecureScreen } from '@/features/identity/useSecureScreen';
import { StepUpCancelled, useStepUp } from '@/features/identity/useStepUp';
import { invalidatePaymentMethods, pmApi, pmKeys, usePaymentMethod, useSettlementRealtime } from '@/features/payment-methods/api';
import { InfoRow, kindIcon, methodTitle } from '@/features/payment-methods/components';
import { QrisViewer } from '@/features/payment-methods/QrisViewer';
import { ShareDetailsSheet } from '@/features/payment-methods/ShareDetailsSheet';
import { errorMessage } from '@/lib/errors';
import { Badge, Button, Card, confirm, Divider, Icon, ListItem, QueryState, Screen, SectionHeader, SwitchRow, Text, toast, useTheme } from '@/ui';

export default function PaymentMethodDetailScreen() {
  const { t, locale } = useT('settlement');
  const { spacing } = useTheme();
  const queryClient = useQueryClient();
  const { withStepUp } = useStepUp();
  const { id } = useLocalSearchParams<{ id: string }>();
  const method = usePaymentMethod(id);
  const [revealed, setRevealed] = useState<RevealedPaymentMethod | null>(null);
  useSecureScreen(revealed !== null);
  const [qrisUrl, setQrisUrl] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const [shareOpen, setShareOpen] = useState(false);
  useSettlementRealtime();

  const reveal = async () => {
    if (!id) return;
    setBusy(true);
    try {
      const r = await withStepUp((token) => pmApi.reveal(id, token, 'owner'));
      setRevealed(r);
      if (r.qrisImageUrl) setQrisUrl(r.qrisImageUrl);
    } catch (e) {
      if (!(e instanceof StepUpCancelled)) toast.error(errorMessage(e, t));
    } finally {
      setBusy(false);
    }
  };

  const copy = async (value: string) => {
    await Clipboard.setStringAsync(value);
    toast.success(t('detail.numberCopied'));
  };

  const archive = async () => {
    if (!id) return;
    const ok = await confirm({ title: t('detail.archiveConfirm'), body: t('detail.archiveBody'), confirmLabel: t('detail.archive'), destructive: true });
    if (!ok) return;
    try {
      const shares = method.data?.shares.map((s) => s.circleId) ?? [];
      await withStepUp((token) => pmApi.archive(id, token));
      invalidatePaymentMethods(queryClient, shares);
      toast.success(t('detail.archivedToast'));
      router.replace('/payment-methods');
    } catch (e) {
      if (!(e instanceof StepUpCancelled)) toast.error(errorMessage(e, t));
    }
  };

  const setDefault = async (circleId: string, isDefault: boolean) => {
    if (!id) return;
    try {
      const next = await pmApi.setDefault(id, circleId, isDefault);
      queryClient.setQueryData(pmKeys.one(id), next);
      invalidatePaymentMethods(queryClient, [circleId]);
    } catch (e) {
      toast.error(errorMessage(e, t));
    }
  };

  return (
    <Screen back="/payment-methods" title={t('detail.title')} testID="payment-method-detail" onRefresh={() => method.refetch()}>
      <QueryState query={method}>
        {(m) => (
          <View style={{ gap: spacing.md }}>
            <Card>
              <View style={{ gap: spacing.md }}>
                <View style={{ flexDirection: 'row', alignItems: 'center', gap: spacing.md }}>
                  <Icon name={kindIcon(m.kind)} size={28} color="primary" />
                  <View style={{ flex: 1, gap: spacing.xs }}>
                    <Text variant="subheading" testID="payment-method-title">
                      {methodTitle(m)}
                    </Text>
                    <Text variant="caption" color="textMuted">
                      {t(`kinds.${m.kind}`)}
                      {m.providerName ? ` · ${m.providerName}` : ''}
                    </Text>
                  </View>
                  {m.archivedAt ? <Badge label={t('pm.archived')} /> : null}
                </View>
                <Divider />
                {m.kind !== 'qris_image' ? (
                  <InfoRow
                    label={m.kind === 'ewallet' ? t('form.ewalletId') : t('form.accountNumber')}
                    value={
                      <Text variant="bodyStrong" selectable testID="payment-method-number">
                        {revealed?.accountNumber ?? m.masked}
                      </Text>
                    }
                  />
                ) : m.qrisMerchantName ? (
                  <InfoRow label={t('kinds.qris_image')} value={m.qrisMerchantName} />
                ) : null}
                {m.holderName ? <InfoRow label={t('form.holderName')} value={m.holderName} /> : null}
                <InfoRow label={t('audience.title')} value={m.shares.length > 0 ? t('pm.sharedWith', { count: m.shares.length }) : t('pm.private')} />
                {m.detailsChangedAt ? (
                  <Text variant="small" color="textMuted">
                    {t('detail.version', { version: m.version })} · {t('detail.changedAt', { date: new Date(m.detailsChangedAt).toLocaleString(locale === 'en' ? 'en-GB' : 'id-ID') })}
                  </Text>
                ) : null}
                {!m.archivedAt ? (
                  m.kind === 'qris_image' ? (
                    <Button label={t('detail.viewQris')} icon="qr-code-outline" variant="secondary" loading={busy} onPress={() => void reveal()} testID="payment-method-view-qris" />
                  ) : revealed?.accountNumber ? (
                    <View style={{ flexDirection: 'row', gap: spacing.sm }}>
                      <Button label={t('detail.copyNumber')} icon="copy-outline" onPress={() => void copy(revealed.accountNumber ?? '')} testID="payment-method-copy" style={{ flex: 1 }} />
                      <Button label={t('detail.hide')} variant="secondary" onPress={() => setRevealed(null)} testID="payment-method-hide" />
                    </View>
                  ) : (
                    <Button label={t('detail.reveal')} icon="eye-outline" variant="secondary" loading={busy} onPress={() => void reveal()} testID="payment-method-reveal" />
                  )
                ) : null}
              </View>
            </Card>

            {!m.archivedAt ? (
              <>
                <Card padded={false}>
                  <ListItem title={t('detail.audience')} subtitle={m.shares.map((s) => s.circleName).join(', ') || t('pm.private')} left="eye-outline" href={`/payment-methods/${m.id}/audience`} testID="payment-method-audience" />
                </Card>
                {m.shares.length > 0 ? (
                  <>
                    <SectionHeader title={t('pm.default')} />
                    <Card padded={false}>
                      {m.shares.map((s, i) => (
                        <View key={s.circleId}>
                          {i > 0 ? <Divider inset={spacing.lg} /> : null}
                          <SwitchRow
                            label={t('detail.defaultIn', { circle: s.circleName })}
                            hint={t('detail.defaultHint')}
                            value={s.isDefault}
                            onValueChange={(v) => void setDefault(s.circleId, v)}
                            testID={`payment-method-default-${i}`}
                          />
                        </View>
                      ))}
                    </Card>
                  </>
                ) : null}
                {m.kind !== 'qris_image' ? (
                  <Button label={t('share.button')} icon="share-outline" variant="secondary" onPress={() => setShareOpen(true)} testID="payment-method-share" />
                ) : null}
                <Button label={t('detail.edit')} icon="create-outline" variant="secondary" onPress={() => router.push(`/payment-methods/${m.id}/edit`)} testID="payment-method-edit" />
                <Button label={t('detail.archive')} icon="archive-outline" variant="danger" onPress={() => void archive()} testID="payment-method-archive" />
              </>
            ) : null}
            <QrisViewer url={qrisUrl} title={methodTitle(m)} onClose={() => setQrisUrl(null)} />
            <ShareDetailsSheet visible={shareOpen} onClose={() => setShareOpen(false)} />
          </View>
        )}
      </QueryState>
    </Screen>
  );
}
