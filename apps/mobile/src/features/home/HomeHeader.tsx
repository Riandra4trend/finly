import type { Me } from '@finly/api-client';
import { useT } from '@finly/i18n/react';
import { router } from 'expo-router';
import type { FC, ReactElement } from 'react';
import { Pressable, StyleSheet, View, type ViewStyle } from 'react-native';

import { useReviewSummary } from '@/features/capture/api';
import { MonthSelect } from '@/features/money/components/MonthSelect';
import { ROUTES } from '@/features/shell/routes';
import { useUnreadCount } from '@/features/social/api';
import { useAuthStore } from '@/stores/auth';
import { Icon, isHovered, useTheme, type IconName } from '@/ui';

type TRoundButtonProps = { icon: IconName; label: string; dot?: boolean; onPress: () => void; testID: string };

const SIZE = 44;

const RoundButton: FC<TRoundButtonProps> = (props): ReactElement => {
  const { colors } = useTheme();
  return (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel={props.label}
      onPress={props.onPress}
      testID={props.testID}
      style={(state): ViewStyle => ({
        ...styles.round,
        borderColor: colors.border,
        backgroundColor: state.pressed || isHovered(state) ? colors.surfaceAlt : colors.surface,
      })}
    >
      <Icon name={props.icon} size={20} />
      {props.dot ? <View style={[styles.dot, { backgroundColor: colors.negative, borderColor: colors.surface }]} testID={`${props.testID}-dot`} /> : null}
    </Pressable>
  );
};

export const HomeHeader: FC = (): ReactElement => {
  const { t } = useT('home');
  const user = useAuthStore((s): Me | null => s.user);
  const unread = useUnreadCount().data?.unreadCount ?? 0;
  const pending = useReviewSummary().data?.pendingCount ?? 0;
  const name = user?.displayName ?? user?.username ?? '';
  const fresh = unread + pending > 0;
  return (
    <View style={styles.row}>
      <RoundButton icon="person" label={name ? t('profile', { name }) : t('profileNoName')} onPress={(): void => router.push(ROUTES.AKUN)} testID="beranda-profile" />
      <MonthSelect testID="beranda-month" />
      <RoundButton
        icon="notifications"
        label={fresh ? t('notificationsNew') : t('notifications')}
        dot={fresh}
        onPress={(): void => router.push(ROUTES.NOTIFICATIONS)}
        testID="beranda-bell"
      />
    </View>
  );
};

const styles = StyleSheet.create({
  row: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between' },
  round: { width: SIZE, height: SIZE, borderRadius: SIZE / 2, alignItems: 'center', justifyContent: 'center', borderWidth: StyleSheet.hairlineWidth },
  dot: { position: 'absolute', top: 9, right: 10, width: 10, height: 10, borderRadius: 5, borderWidth: 2 },
});
