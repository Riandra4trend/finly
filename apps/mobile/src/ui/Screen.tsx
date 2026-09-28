import { maxContentWidth } from '@finly/design-tokens';
import { useT } from '@finly/i18n/react';
import { router, Stack, type Href } from 'expo-router';
import { useState, type ReactNode } from 'react';
import { RefreshControl, ScrollView, StyleSheet, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { IconButton } from './Button';
import { Text } from './Text';
import { useTheme } from './theme';

export interface ScreenProps {
  title?: string;
  subtitle?: string;
  /** Show a back button. A href is where to go when there is no history (deep links). */
  back?: boolean | Href;
  /** Buttons on the right of the title row. */
  headerRight?: ReactNode;
  /** Scrollable content (default true). Use false for screens with their own FlatList. */
  scroll?: boolean;
  /** Pull to refresh. */
  onRefresh?: () => Promise<unknown>;
  /** Sticky bottom area for primary actions. */
  footer?: ReactNode;
  /** Horizontal padding and gaps for the content (default true). */
  padded?: boolean;
  /** Tab screens pass ['top']; the tab bar handles the bottom inset. */
  edges?: ('top' | 'bottom')[];
  children?: ReactNode;
  testID?: string;
}

/**
 * The screen scaffold: safe areas, a title row with optional back button,
 * scrolling with pull-to-refresh, a centred column on wide web screens and a
 * sticky footer. Also sets the document title on web.
 */
export function Screen({
  title,
  subtitle,
  back,
  headerRight,
  scroll = true,
  onRefresh,
  footer,
  padded = true,
  edges = ['top', 'bottom'],
  children,
  testID,
}: ScreenProps) {
  const { t } = useT();
  const { colors, spacing } = useTheme();
  const insets = useSafeAreaInsets();
  const [refreshing, setRefreshing] = useState(false);
  const top = edges.includes('top') ? insets.top : 0;
  const bottom = edges.includes('bottom') ? insets.bottom : 0;

  const goBack = () => {
    if (router.canGoBack()) router.back();
    else router.replace(typeof back === 'boolean' || back === undefined ? '/beranda' : back);
  };

  const header =
    title || back || headerRight ? (
      <View style={[styles.header, { paddingHorizontal: back ? spacing.xs : spacing.lg, gap: spacing.xs }]}>
        {back ? <IconButton icon="arrow-back" accessibilityLabel={t('actions.back')} onPress={goBack} testID="screen-back" /> : null}
        <View style={{ flex: 1, paddingLeft: back ? spacing.xs : 0 }}>
          {title ? (
            <Text variant={back ? 'subheading' : 'heading'} accessibilityRole="header" numberOfLines={1}>
              {title}
            </Text>
          ) : null}
          {subtitle ? (
            <Text variant="caption" color="textMuted" numberOfLines={1}>
              {subtitle}
            </Text>
          ) : null}
        </View>
        {headerRight ? <View style={styles.headerRight}>{headerRight}</View> : null}
      </View>
    ) : null;

  const contentStyle = [
    styles.column,
    { paddingHorizontal: padded ? spacing.lg : 0, gap: padded ? spacing.lg : 0, paddingBottom: footer ? spacing.lg : bottom + spacing.xl },
  ];

  return (
    <View style={[styles.root, { backgroundColor: colors.background, paddingTop: top }]} testID={testID}>
      {title ? <Stack.Screen options={{ title }} /> : null}
      <View style={styles.column}>{header}</View>
      {scroll ? (
        <ScrollView
          style={styles.flex}
          contentContainerStyle={[contentStyle, { paddingTop: spacing.sm }]}
          keyboardShouldPersistTaps="handled"
          refreshControl={
            onRefresh ? (
              <RefreshControl
                refreshing={refreshing}
                tintColor={colors.primary}
                onRefresh={() => {
                  setRefreshing(true);
                  void onRefresh().finally(() => setRefreshing(false));
                }}
              />
            ) : undefined
          }
        >
          {children}
        </ScrollView>
      ) : (
        <View style={[styles.flex, ...contentStyle]}>{children}</View>
      )}
      {footer ? (
        <View
          style={[
            styles.column,
            styles.footer,
            {
              paddingHorizontal: spacing.lg,
              paddingTop: spacing.md,
              paddingBottom: bottom + spacing.md,
              gap: spacing.sm,
              borderTopColor: colors.border,
              backgroundColor: colors.background,
            },
          ]}
        >
          {footer}
        </View>
      ) : null}
    </View>
  );
}

const styles = StyleSheet.create({
  root: { flex: 1 },
  flex: { flex: 1 },
  column: { width: '100%', maxWidth: maxContentWidth, alignSelf: 'center' },
  header: { minHeight: 56, flexDirection: 'row', alignItems: 'center' },
  headerRight: { flexDirection: 'row', alignItems: 'center' },
  footer: { borderTopWidth: StyleSheet.hairlineWidth },
});
