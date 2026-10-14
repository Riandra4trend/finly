import { useT } from '@finly/i18n/react';
import { router, type Href } from 'expo-router';
import type { FC, ReactElement } from 'react';
import { Platform, View } from 'react-native';

import { useReviewSummary } from '@/features/capture/api';
import { useCaptureRegistry } from '@/features/capture/pipeline';
import { ROUTES } from '@/features/shell/routes';
import { Button, Card, IconTile, Text, useTheme } from '@/ui';

type TConnectCaptureCardProps = {
  /** Called before navigating (the Catat sheet closes itself). */
  onNavigate?: () => void;
  testID?: string;
};

const notificationsRoute = (): Href => (Platform.OS === 'android' ? ROUTES.CAPTURE_ANDROID : ROUTES.CAPTURE_SETUP);

export const ConnectCaptureCard: FC<TConnectCaptureCardProps> = (props): ReactElement => {
  const { t } = useT('capture-setup');
  const { colors, spacing } = useTheme();
  const pending = useReviewSummary().data?.pendingCount ?? 0;
  const verifiedTemplates = useCaptureRegistry().data?.templates.some((template): boolean => !template.demo) ?? false;
  const go = (href: Href): (() => void) => (): void => {
    props.onNavigate?.();
    router.push(href);
  };
  return (
    <Card testID={props.testID ?? 'connect-capture'}>
      <View style={{ flexDirection: 'row', gap: spacing.md, alignItems: 'flex-start' }}>
        <IconTile icon="flash-outline" background={colors.primarySoft} color={colors.primary} size={40} />
        <View style={{ flex: 1, minWidth: 0, gap: spacing.xxs }}>
          <Text variant="bodyStrong">{t('connect.title')}</Text>
          <Text variant="caption" color="textMuted">
            {verifiedTemplates ? t('connect.body') : t('connect.bodyUnverified')}
          </Text>
        </View>
      </View>
      <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: spacing.sm }}>
        <Button label={t('connect.notifications')} icon="notifications-outline" size="sm" variant="secondary" onPress={go(notificationsRoute())} testID="connect-notifications" />
        <Button label={t('connect.email')} icon="mail-outline" size="sm" variant="secondary" onPress={go(ROUTES.CAPTURE_EMAIL)} testID="connect-email" />
      </View>
      {pending > 0 ? (
        <Button label={t('connect.reviewPending', { count: pending })} icon="file-tray-full-outline" size="sm" variant="ghost" onPress={go(ROUTES.REVIEW)} testID="connect-review" />
      ) : null}
    </Card>
  );
};
