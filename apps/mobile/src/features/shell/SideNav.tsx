import type { Me } from '@finly/api-client';
import { useT } from '@finly/i18n/react';
import { router, useSegments, type Href } from 'expo-router';
import type { FC, ReactElement } from 'react';
import { Pressable, ScrollView, StyleSheet, View, type StyleProp, type ViewStyle } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { useReviewSummary } from '@/features/capture/api';
import { openRecordSheet } from '@/features/record/store';
import { useUnreadCount } from '@/features/social/api';
import { useAuthStore } from '@/stores/auth';
import { Avatar, isHovered, Text, useLayout, useTheme } from '@/ui';

import { MAIN_TABS, openSection, sectionOf, SOCIAL_SECTIONS, type NavSection } from './navigation';
import { ROUTES } from './routes';
import { ActionButton, Brand, NavItem } from './SideNavParts';

const UserRow: FC<{ user: Me }> = (props): ReactElement => {
  const { t } = useT('shell');
  const { colors, spacing } = useTheme();
  const name = props.user.displayName ?? props.user.username;
  return (
    <Pressable
      accessibilityRole="link"
      accessibilityLabel={name ?? t('tabs.akun')}
      onPress={(): void => openSection(ROUTES.AKUN)}
      style={(state): StyleProp<ViewStyle> => [
        styles.user,
        { gap: spacing.md, padding: spacing.sm, borderRadius: 12, backgroundColor: isHovered(state) || state.pressed ? colors.surfaceAlt : 'transparent' },
      ]}
      testID="nav-user"
    >
      <Avatar name={name ?? '?'} size={36} />
      <View style={styles.grow}>
        <Text variant="label" weight="600" numberOfLines={1}>
          {name}
        </Text>
        {props.user.username ? (
          <Text variant="small" color="textMuted" numberOfLines={1}>
            @{props.user.username}
          </Text>
        ) : null}
      </View>
    </Pressable>
  );
};

/** The navigation column; render it next to the navigator on medium and expanded windows. */
export const SideNav: FC = (): ReactElement => {
  const { t } = useT('shell');
  const { colors, spacing } = useTheme();
  const { windowClass, sideNavWidth } = useLayout();
  const insets = useSafeAreaInsets();
  const segments = useSegments() as string[];
  const user = useAuthStore((s): Me | null => s.user);
  const unread = useUnreadCount().data?.unreadCount ?? 0;
  const pending = useReviewSummary().data?.pendingCount ?? 0;
  const rail = windowClass !== 'expanded';
  const section: NavSection | null = sectionOf(segments);
  const push = (href: Href): (() => void) => (): void => router.push(href);
  const groupGap = { gap: rail ? spacing.md : spacing.xxs };
  const separator = <View style={[styles.separator, { backgroundColor: colors.border }]} />;

  return (
    <View
      role="navigation"
      aria-label={t('nav.label')}
      style={[
        styles.root,
        {
          width: sideNavWidth,
          backgroundColor: colors.surface,
          borderRightColor: colors.border,
          paddingTop: insets.top + spacing.lg,
          paddingBottom: insets.bottom + spacing.md,
          paddingLeft: insets.left,
        },
      ]}
      testID="side-nav"
    >
      <ScrollView contentContainerStyle={{ gap: spacing.lg, paddingHorizontal: rail ? spacing.sm : spacing.md, flexGrow: 1 }} showsVerticalScrollIndicator={false}>
        <Brand rail={rail} />
        <View style={{ gap: spacing.sm }}>
          <ActionButton rail={rail} primary icon="add" label={t('nav.newTransaction')} onPress={openRecordSheet} testID="nav-new-transaction" />
          {rail ? null : <ActionButton rail={rail} icon="receipt-outline" label={t('nav.newBill')} onPress={push(ROUTES.NEW_BILL)} testID="nav-new-bill" />}
        </View>
        <View style={groupGap}>
          {MAIN_TABS.map(
            (tab): ReactElement => (
              <NavItem
                key={tab.name}
                rail={rail}
                label={t(`tabs.${tab.name}`)}
                icon={tab.icon}
                iconActive={tab.iconActive}
                active={section === tab.name}
                onPress={(): void => openSection(tab.href)}
                testID={`nav-${tab.name}`}
              />
            ),
          )}
        </View>
        {separator}
        <View style={groupGap} accessibilityLabel={t('nav.social')}>
          {SOCIAL_SECTIONS.map(
            (item): ReactElement => (
              <NavItem
                key={item.name}
                rail={rail}
                label={t(`tabs.${item.name}`)}
                icon={item.icon}
                iconActive={item.iconActive}
                active={section === item.name}
                onPress={(): void => openSection(item.href)}
                testID={`nav-${item.name}`}
              />
            ),
          )}
        </View>
        {separator}
        <View style={groupGap}>
          <NavItem
            rail={rail}
            label={rail ? t('nav.reviewShort') : t('nav.review')}
            accessibilityLabel={t('nav.review')}
            icon="file-tray-outline"
            iconActive="file-tray"
            active={section === 'review'}
            count={pending}
            onPress={(): void => openSection(ROUTES.REVIEW)}
            testID="nav-review"
          />
          <NavItem
            rail={rail}
            label={t('nav.notifications')}
            accessibilityLabel={unread > 0 ? t('nav.notificationsUnread', { count: unread }) : t('nav.notifications')}
            icon="notifications-outline"
            iconActive="notifications"
            active={section === 'notifications'}
            count={unread}
            onPress={(): void => openSection(ROUTES.NOTIFICATIONS)}
            testID="nav-notifications"
          />
        </View>
        <View style={styles.grow} />
        {user && !rail ? <UserRow user={user} /> : null}
        {user && rail ? (
          <NavItem
            rail
            label={t('tabs.akun')}
            icon="person-circle-outline"
            iconActive="person-circle"
            active={section === 'akun'}
            onPress={(): void => openSection(ROUTES.AKUN)}
            testID="nav-akun"
          />
        ) : null}
      </ScrollView>
    </View>
  );
};

const styles = StyleSheet.create({
  root: { height: '100%', borderRightWidth: StyleSheet.hairlineWidth },
  separator: { height: StyleSheet.hairlineWidth, marginHorizontal: 4 },
  grow: { flex: 1, minWidth: 0 },
  user: { flexDirection: 'row', alignItems: 'center' },
});
