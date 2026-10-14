import type { ErrorBoundaryProps } from 'expo-router';
import { useEffect, type FC, type ReactElement } from 'react';
import { StyleSheet, View } from 'react-native';

import { IS_WEB } from '@/config';
import { errorReference } from '@/lib/errors';
import { t } from '@/lib/i18n';
import { reportError } from '@/lib/log';
import { LOG_EVENT } from '@/lib/logEvent';
import { Button, Icon, Text, useTheme } from '@/ui';

const COPY = {
  TITLE: 'crash.title',
  BODY: 'crash.body',
  RETRY: 'actions.retry',
  RELOAD: 'crash.reload',
  REFERENCE: 'failure.reference',
} as const;

const TEST_ID = {
  ROOT: 'app-crash',
  RETRY: 'app-crash-retry',
  RELOAD: 'app-crash-reload',
  REFERENCE: 'app-crash-reference',
} as const;

const reloadPage = (): void => {
  if (typeof window !== 'undefined') window.location.reload();
};

export const AppErrorBoundary: FC<ErrorBoundaryProps> = (props): ReactElement => {
  const { colors, spacing } = useTheme();
  const reference = errorReference(props.error);

  useEffect((): void => {
    reportError(LOG_EVENT.APP_CRASHED, props.error);
  }, [props.error]);

  return (
    <View style={[styles.root, { backgroundColor: colors.background, padding: spacing.xl, gap: spacing.md }]} testID={TEST_ID.ROOT}>
      <Icon name="alert-circle-outline" size={40} color="negative" />
      <Text variant="heading" align="center" accessibilityRole="header">
        {t(COPY.TITLE)}
      </Text>
      <Text variant="body" color="textMuted" align="center" style={styles.body}>
        {t(COPY.BODY)}
      </Text>
      {reference ? (
        <Text variant="caption" color="textSubtle" align="center" selectable testID={TEST_ID.REFERENCE}>
          {t(COPY.REFERENCE, { id: reference })}
        </Text>
      ) : null}
      <Button label={t(COPY.RETRY)} onPress={(): void => void props.retry()} testID={TEST_ID.RETRY} />
      {IS_WEB ? <Button label={t(COPY.RELOAD)} variant="ghost" onPress={reloadPage} testID={TEST_ID.RELOAD} /> : null}
    </View>
  );
};

const styles = StyleSheet.create({
  root: { flex: 1, alignItems: 'center', justifyContent: 'center' },
  body: { maxWidth: 360 },
});
