// Devices and sessions (F9): last activity, approve a new device (step-up),
// remote sign-out.
import { useT } from '@finly/i18n/react';
import type { DeviceView } from '@finly/validation';
import { View } from 'react-native';

import { signOut } from '@/features/auth/session';
import { identityApi, identityKeys, useDevices } from '@/features/identity/api';
import { relativeTime } from '@/features/identity/format';
import { StepUpCancelled, useStepUp } from '@/features/identity/useStepUp';
import { errorMessage } from '@/lib/errors';
import { queryClient } from '@/lib/queryClient';
import { useUiStore } from '@/stores/ui';
import { Badge, Button, Card, confirm, EmptyState, Icon, QueryState, Screen, Text, toast, useTheme, type IconName } from '@/ui';

const PLATFORM_ICON: Record<DeviceView['platform'], IconName> = { ios: 'phone-portrait-outline', android: 'phone-portrait-outline', web: 'desktop-outline' };

function DeviceRow({ device }: { device: DeviceView }) {
  const { t } = useT('identity');
  const { spacing } = useTheme();
  const locale = useUiStore((s) => s.locale);
  const { withStepUp } = useStepUp();

  const refresh = () => queryClient.invalidateQueries({ queryKey: identityKeys.devices });

  const approve = async () => {
    try {
      await withStepUp((token) => identityApi.approveDevice(device.id, token));
      toast.success(t('devices.approved'));
      await refresh();
    } catch (e) {
      if (!(e instanceof StepUpCancelled)) toast.error(errorMessage(e, t));
    }
  };

  const remove = async () => {
    const ok = await confirm({
      title: t('devices.signOutTitle', { name: device.name }),
      body: device.current ? t('devices.signOutCurrentBody') : t('devices.signOutBody'),
      confirmLabel: t('devices.signOut'),
      destructive: true,
    });
    if (!ok) return;
    try {
      await identityApi.signOutDevice(device.id);
      if (device.current) {
        await signOut();
        return;
      }
      toast.success(t('devices.removed'));
      await refresh();
    } catch (e) {
      toast.error(errorMessage(e, t));
    }
  };

  const activity = device.lastActiveAt ? t('devices.lastActive', { time: relativeTime(device.lastActiveAt, locale) }) : t('devices.never');

  return (
    <Card testID={`device-${device.id}`}>
      <View style={{ flexDirection: 'row', gap: spacing.md, alignItems: 'flex-start' }}>
        <Icon name={PLATFORM_ICON[device.platform]} size={26} color="primary" />
        <View style={{ flex: 1, gap: 2 }}>
          <Text variant="bodyStrong" numberOfLines={1}>
            {device.name}
          </Text>
          <Text variant="caption" color="textMuted">
            {t(`devices.platform_${device.platform}`)} · {activity}
          </Text>
          <View style={{ flexDirection: 'row', gap: spacing.xs, flexWrap: 'wrap', marginTop: spacing.xs }}>
            {device.current ? <Badge label={t('devices.current')} tone="primary" /> : null}
            {!device.approved ? <Badge label={t('devices.new')} tone="warning" testID={`device-new-${device.id}`} /> : null}
            {!device.signedIn ? <Badge label={t('devices.signedOut')} /> : null}
          </View>
        </View>
      </View>
      <View style={{ flexDirection: 'row', gap: spacing.sm, marginTop: spacing.md, justifyContent: 'flex-end' }}>
        {!device.approved && !device.current ? (
          <Button size="sm" variant="secondary" icon="checkmark-circle-outline" label={t('devices.approve')} onPress={() => void approve()} testID={`device-approve-${device.id}`} />
        ) : null}
        <Button size="sm" variant="ghost" icon="log-out-outline" label={t('devices.signOut')} onPress={() => void remove()} testID={`device-signout-${device.id}`} />
      </View>
    </Card>
  );
}

export default function DevicesScreen() {
  const { t } = useT('identity');
  const devices = useDevices();
  return (
    <Screen title={t('devices.title')} back="/security" testID="devices-screen" onRefresh={() => devices.refetch()}>
      <Text variant="body" color="textMuted">
        {t('devices.body')}
      </Text>
      <QueryState query={devices}>
        {(data) =>
          data.items.length === 0 ? (
            <EmptyState icon="phone-portrait-outline" title={t('devices.never')} />
          ) : (
            <>
              {data.items.map((d) => (
                <DeviceRow key={d.id} device={d} />
              ))}
            </>
          )
        }
      </QueryState>
    </Screen>
  );
}
