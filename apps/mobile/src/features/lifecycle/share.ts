// The OS share sheet with a clipboard fallback (web without navigator.share,
// or when the sheet cannot open). "Bagikan info rekening" builds its message
// on the device from the caller's own details (provisional, docs/MVP-lifecycle.md).
import { useT } from '@finly/i18n/react';
import * as Clipboard from 'expo-clipboard';
import { useState } from 'react';
import { Platform, Share } from 'react-native';

import { StepUpCancelled, useStepUp } from '@/features/identity/useStepUp';
import { errorMessage } from '@/lib/errors';
import { useAuthStore } from '@/stores/auth';
import { toast } from '@/ui';

import { lifecycleApi } from './api';

export async function shareText(message: string): Promise<'shared' | 'copied'> {
  try {
    if (Platform.OS === 'web' && !(typeof navigator !== 'undefined' && 'share' in navigator)) throw new Error('no web share');
    await Share.share({ message });
    return 'shared';
  } catch {
    await Clipboard.setStringAsync(message);
    return 'copied';
  }
}

/** "Bagikan info rekening": PIN, then the caller's own full details go to the share sheet. */
export function useSharePaymentInfo() {
  const { t } = useT('lifecycle');
  const { withStepUp } = useStepUp();
  const name = useAuthStore((s) => s.user?.displayName ?? '');
  const [busy, setBusy] = useState(false);

  const share = async (title: string) => {
    setBusy(true);
    try {
      const info = await withStepUp((stepUpToken) => lifecycleApi.sharePaymentInfo(stepUpToken));
      if (info.items.length === 0) {
        toast.error(t('share.noMethods'));
        return;
      }
      const lines = [
        t('share.intro', { name, title }),
        ...info.items.map((i) => t('share.line', { provider: i.providerName ?? i.label ?? '', number: i.accountNumber ?? '', holder: i.holderName ?? name })),
        t('share.footer'),
      ];
      if ((await shareText(lines.join('\n'))) === 'copied') toast.success(t('share.copied'));
    } catch (error) {
      if (!(error instanceof StepUpCancelled)) toast.error(errorMessage(error, t));
    } finally {
      setBusy(false);
    }
  };
  return { share, busy };
}
