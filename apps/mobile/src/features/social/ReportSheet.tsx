// Report a user or a circle (F2), optionally blocking the user too.
import type { ReportReason } from '@finly/validation';
import { useT } from '@finly/i18n/react';
import { useState } from 'react';
import { View } from 'react-native';

import { errorMessage } from '@/lib/errors';
import { Button, Sheet, SwitchRow, Text, TextField, toast, useTheme } from '@/ui';

import { socialApi } from './api';
import { ChoiceChips } from './components';

const REASONS: ReportReason[] = ['spam', 'harassment', 'fraud', 'impersonation', 'other'];

export function ReportSheet({
  visible,
  onClose,
  target,
  onReported,
}: {
  visible: boolean;
  onClose: () => void;
  target: { type: 'user' | 'circle'; id: string; name: string };
  onReported?: (blocked: boolean) => void;
}) {
  const { t } = useT('social');
  const { spacing } = useTheme();
  const [reason, setReason] = useState<ReportReason>('spam');
  const [detail, setDetail] = useState('');
  const [alsoBlock, setAlsoBlock] = useState(false);
  const [sending, setSending] = useState(false);

  const submit = async () => {
    setSending(true);
    try {
      const block = target.type === 'user' && alsoBlock;
      await socialApi.report({ targetType: target.type, targetId: target.id, reason, ...(detail.trim() ? { detail: detail.trim() } : {}), block });
      toast.success(t('profile.reported'));
      onReported?.(block);
      onClose();
      setDetail('');
    } catch (e) {
      toast.error(errorMessage(e, t));
    } finally {
      setSending(false);
    }
  };

  return (
    <Sheet
      visible={visible}
      onClose={onClose}
      title={t('profile.reportTitle', { name: target.name })}
      testID="report-sheet"
      footer={<Button label={t('profile.reportSubmit')} variant="danger" loading={sending} onPress={() => void submit()} fullWidth testID="report-submit" />}
    >
      <View style={{ gap: spacing.md }}>
        <Text variant="label" color="textMuted">
          {t('profile.reportReason')}
        </Text>
        <ChoiceChips options={REASONS.map((r) => ({ value: r, label: t(`profile.reasons.${r}`) }))} value={reason} onChange={setReason} testIDPrefix="report-reason" />
        <TextField label={t('profile.reportDetail')} value={detail} onChangeText={setDetail} multiline maxLength={1000} />
        {target.type === 'user' ? <SwitchRow label={t('profile.reportAlsoBlock')} value={alsoBlock} onValueChange={setAlsoBlock} testID="report-block" /> : null}
      </View>
    </Sheet>
  );
}
