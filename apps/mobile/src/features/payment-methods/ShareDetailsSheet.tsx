// "Bagikan info rekening": the owner sends their own bank or e-wallet details
// (after PIN) through the system share sheet, for guests and bills outside a
// circle, where no circle share can show them. Web without navigator.share
// copies the text instead.
import { useT } from '@finly/i18n/react';
import * as Clipboard from 'expo-clipboard';
import { useState } from 'react';
import { Share, View } from 'react-native';

import { StepUpCancelled, useStepUp } from '@/features/identity/useStepUp';
import { errorMessage } from '@/lib/errors';
import { Button, Sheet, Text, toast, useTheme } from '@/ui';

import { pmApi, usePaymentMethods } from './api';
import { Chips, methodTitle } from './components';

export function ShareDetailsSheet({ visible, onClose, intro, context }: { visible: boolean; onClose: () => void; intro?: string; context?: string }) {
  const { t } = useT('settlement');
  const { spacing } = useTheme();
  const { withStepUp } = useStepUp();
  const methods = usePaymentMethods();
  const shareable = (methods.data?.items ?? []).filter((m) => m.kind !== 'qris_image');
  const [picked, setPicked] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const selected = picked ?? shareable[0]?.id ?? null;

  const share = async () => {
    if (!selected) return;
    setBusy(true);
    try {
      const r = await withStepUp((token) => pmApi.reveal(selected, token, context ?? 'share'));
      const line = t('share.message', { provider: r.providerName ?? '', number: r.accountNumber ?? '', holder: r.holderName ?? '' });
      const message = intro ? `${intro}\n${line}` : line;
      try {
        await Share.share({ message });
      } catch {
        await Clipboard.setStringAsync(message);
        toast.success(t('share.copied'));
      }
      onClose();
    } catch (e) {
      if (!(e instanceof StepUpCancelled)) toast.error(errorMessage(e, t));
    } finally {
      setBusy(false);
    }
  };

  return (
    <Sheet
      visible={visible}
      onClose={onClose}
      title={t('share.title')}
      testID="share-details-sheet"
      footer={<Button label={t('share.submit')} icon="share-outline" onPress={() => void share()} loading={busy} disabled={!selected} fullWidth testID="share-details-submit" />}
    >
      <View style={{ gap: spacing.md }}>
        <Text variant="caption" color="textMuted">
          {t('share.hint')}
        </Text>
        {shareable.length > 0 ? (
          <Chips options={shareable.map((m) => ({ value: m.id, label: methodTitle(m) }))} value={selected} onChange={setPicked} testIDPrefix="share-details-method" />
        ) : (
          <Text variant="caption">{t('share.empty')}</Text>
        )}
      </View>
    </Sheet>
  );
}
