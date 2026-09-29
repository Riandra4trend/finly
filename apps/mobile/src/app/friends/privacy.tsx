// Friends and circles privacy (F2): who can find me by username or phone,
// and who can add me to circles (default friends only).
import type { SocialPrivacy, SocialPrivacyPatch } from '@finly/validation';
import { useT } from '@finly/i18n/react';
import { useQuery, useQueryClient } from '@tanstack/react-query';
import { View } from 'react-native';

import { errorMessage } from '@/lib/errors';
import { socialApi, socialKeys } from '@/features/social/api';
import { Card, Divider, QueryState, Screen, SectionHeader, SegmentedControl, SwitchRow, Text, toast, useTheme } from '@/ui';

export default function PrivacyScreen() {
  const { t } = useT('social');
  const { spacing } = useTheme();
  const queryClient = useQueryClient();
  const privacy = useQuery({ queryKey: socialKeys.privacy, queryFn: socialApi.privacy });

  const save = async (patch: SocialPrivacyPatch) => {
    const previous = queryClient.getQueryData<SocialPrivacy>(socialKeys.privacy);
    if (previous) queryClient.setQueryData(socialKeys.privacy, { ...previous, ...patch });
    try {
      queryClient.setQueryData(socialKeys.privacy, await socialApi.updatePrivacy(patch));
      toast.success(t('privacy.saved'));
    } catch (e) {
      if (previous) queryClient.setQueryData(socialKeys.privacy, previous);
      toast.error(errorMessage(e, t));
    }
  };

  return (
    <Screen title={t('privacy.title')} back="/friends" testID="friends-privacy-screen">
      <QueryState query={privacy}>
        {(p) => (
          <View style={{ gap: spacing.md }}>
            <SectionHeader title={t('privacy.findable')} />
            <Card padded={false}>
              <SwitchRow
                icon="at-outline"
                label={t('privacy.byUsername')}
                hint={t('privacy.byUsernameHint')}
                value={p.findableByUsername}
                onValueChange={(v) => void save({ findableByUsername: v })}
                testID="privacy-username"
              />
              <Divider inset={spacing.lg} />
              <SwitchRow
                icon="call-outline"
                label={t('privacy.byPhone')}
                hint={t('privacy.byPhoneHint')}
                value={p.findableByPhone}
                onValueChange={(v) => void save({ findableByPhone: v })}
                testID="privacy-phone"
              />
            </Card>
            <SectionHeader title={t('privacy.circleAdd')} />
            <SegmentedControl
              accessibilityLabel={t('privacy.circleAdd')}
              value={p.circleInvitePolicy}
              onChange={(v) => void save({ circleInvitePolicy: v })}
              options={[
                { value: 'friends', label: t('privacy.circleAddFriends'), testID: 'privacy-circle-friends' },
                { value: 'anyone', label: t('privacy.circleAddAnyone'), testID: 'privacy-circle-anyone' },
              ]}
            />
            <Text variant="caption" color="textMuted">
              {t('privacy.circleAddHint')}
            </Text>
          </View>
        )}
      </QueryState>
    </Screen>
  );
}
