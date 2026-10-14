import { useT } from '@finly/i18n/react';
import { router } from 'expo-router';
import type { FC, ReactElement } from 'react';
import { StyleSheet, View } from 'react-native';

import { ROUTES } from '@/features/shell/routes';
import { Button, Card, IconTile, Text, useTheme } from '@/ui';

import { useReviewSummary } from './api';

export const ReviewInboxCard: FC = (): ReactElement | null => {
  const { t } = useT('capture');
  const { colors, spacing } = useTheme();
  const pending = useReviewSummary().data?.pendingCount ?? 0;
  if (pending === 0) return null;
  return (
    <Card testID="notifications-review-inbox">
      <View style={[styles.row, { gap: spacing.md }]}>
        <IconTile icon="file-tray-full" background={colors.warningSoft} color={colors.warning} size={40} />
        <View style={styles.text}>
          <Text variant="bodyStrong">{t('inboxCard.title')}</Text>
          <Text variant="caption" color="textMuted">
            {t('inboxCard.body', { count: pending })}
          </Text>
        </View>
      </View>
      <Button label={t('inboxCard.open')} icon="checkmark-done" size="sm" onPress={(): void => router.push(ROUTES.REVIEW)} testID="notifications-review-open" />
    </Card>
  );
};

const styles = StyleSheet.create({
  row: { flexDirection: 'row', alignItems: 'center' },
  text: { flex: 1, minWidth: 0 },
});
