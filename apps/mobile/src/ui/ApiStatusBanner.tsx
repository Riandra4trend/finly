import { useT } from '@finly/i18n/react';
import type { FC, ReactElement } from 'react';
import { StyleSheet, View } from 'react-native';

import { probeApi } from '@/lib/apiStatus';
import { API_STATUS, useApiStatusStore, type TApiStatus, type TDegradedApiStatus } from '@/stores/apiStatus';

import { Button } from './Button';
import { Icon, type IconName } from './Icon';
import { Text } from './Text';
import { useTheme } from './theme';

type TApiStatusBannerProps = {
  gutter: number;
};

type TBannerLook = {
  icon: IconName;
  message: string;
};

const BANNER: Readonly<Record<TDegradedApiStatus, TBannerLook>> = {
  [API_STATUS.OFFLINE]: { icon: 'cloud-offline-outline', message: 'apiStatus.offline' },
  [API_STATUS.UNREACHABLE]: { icon: 'server-outline', message: 'apiStatus.unreachable' },
  [API_STATUS.NETWORK]: { icon: 'cloud-offline-outline', message: 'apiStatus.network' },
  [API_STATUS.UNAVAILABLE]: { icon: 'construct-outline', message: 'apiStatus.unavailable' },
};

const RETRY = 'actions.retry';
const TEST_ID = 'api-status-banner';
const RETRY_TEST_ID = 'api-status-retry';

const retry = (): void => {
  void probeApi();
};

export const ApiStatusBanner: FC<TApiStatusBannerProps> = (props): ReactElement => {
  const { t } = useT();
  const { colors, radius, spacing } = useTheme();
  const status = useApiStatusStore((state): TApiStatus => state.status);
  const checking = useApiStatusStore((state): boolean => state.checking);
  if (status === API_STATUS.OK) return <></>;
  const look = BANNER[status];
  return (
    <View
      accessibilityRole="alert"
      accessibilityLiveRegion="polite"
      testID={TEST_ID}
      style={[
        styles.banner,
        { backgroundColor: colors.warningSoft, borderRadius: radius.md, marginHorizontal: props.gutter, paddingLeft: spacing.md, gap: spacing.sm },
      ]}
    >
      <Icon name={look.icon} size={20} color="warning" />
      <Text variant="caption" style={styles.message}>
        {t(look.message)}
      </Text>
      <Button label={t(RETRY)} variant="ghost" size="sm" loading={checking} onPress={retry} testID={RETRY_TEST_ID} />
    </View>
  );
};

const styles = StyleSheet.create({
  banner: { flexDirection: 'row', alignItems: 'center', marginBottom: 8 },
  message: { flex: 1 },
});
