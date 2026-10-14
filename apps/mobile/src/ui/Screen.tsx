import { contentWidths } from '@finly/design-tokens';
import { useT } from '@finly/i18n/react';
import { router, Stack, type Href } from 'expo-router';
import { useState, type ReactNode } from 'react';
import { KeyboardAvoidingView, Platform, RefreshControl, ScrollView, StyleSheet, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { ApiStatusBanner } from './ApiStatusBanner';
import { IconButton } from './Button';
import { useLayout, type ContentWidth } from './layout';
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
  /** Primary actions: a sticky bar at the bottom (on desktop, inline after the content of a scrolling screen). */
  footer?: ReactNode;
  /** Horizontal padding and gaps for the content (default true). */
  padded?: boolean;
  /** Tab screens pass ['top']; the tab bar handles the bottom inset (phones only: wider windows use a side navigation). */
  edges?: ('top' | 'bottom')[];
  /**
   * How wide the content column may grow on tablets and desktop: 'form'
   * (default, readable forms and details), 'content' (lists) or 'wide' (dashboards).
   */
  width?: ContentWidth;
  children?: ReactNode;
  testID?: string;
}

/**
 * The screen scaffold: safe areas, a title row with optional back button,
 * scrolling with pull-to-refresh, a centred column that grows with the window
 * (see `width`) and a footer for primary actions. Also sets the document title on web.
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
  width = 'form',
  children,
  testID,
}: ScreenProps) {
  const { t } = useT();
  const { colors, spacing } = useTheme();
  const { compact, windowClass } = useLayout();
  const insets = useSafeAreaInsets();
  const [refreshing, setRefreshing] = useState(false);
  const top = edges.includes('top') ? insets.top : 0;
  // Wider windows hide the tab bar, so the screen keeps clear of the home indicator itself.
  const bottom = edges.includes('bottom') || !compact ? insets.bottom : 0;
  const gutter = compact ? spacing.lg : spacing.xl;
  const column = { width: '100%', maxWidth: contentWidths[width], alignSelf: 'center' } as const;
  // Desktop: a scrolling screen's actions follow the content, like a web form, instead of a bar at the window's edge.
  const inlineFooter = Boolean(footer) && scroll && windowClass === 'expanded';

  const goBack = () => {
    if (router.canGoBack()) router.back();
    else router.replace(typeof back === 'boolean' || back === undefined ? '/beranda' : back);
  };

  const header =
    title || back || headerRight ? (
      <View
        style={[
          styles.header,
          { paddingHorizontal: back ? (compact ? spacing.xs : spacing.md) : gutter, gap: spacing.xs, paddingTop: compact ? 0 : spacing.md },
        ]}
      >
        {back ? <IconButton icon="arrow-back" accessibilityLabel={t('actions.back')} onPress={goBack} testID="screen-back" /> : null}
        <View style={{ flex: 1, minWidth: 0, paddingLeft: back ? spacing.xs : 0 }}>
          {title ? (
            <Text variant={back ? 'subheading' : compact ? 'heading' : 'title'} accessibilityRole="header" numberOfLines={1}>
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
    column,
    { paddingHorizontal: padded ? gutter : 0, gap: padded ? spacing.lg : 0, paddingBottom: footer && !inlineFooter ? spacing.lg : bottom + spacing.xl },
  ];

  return (
    <View style={[styles.root, { backgroundColor: colors.background, paddingTop: top }]} testID={testID}>
      {title ? <Stack.Screen options={{ title }} /> : null}
      <View style={column}>
        {header}
        <ApiStatusBanner gutter={gutter} />
      </View>
      {/* iOS does not resize for the keyboard: keep the focused field and the footer above it. */}
      <KeyboardAvoidingView behavior={Platform.OS === 'ios' ? 'padding' : undefined} style={styles.flex}>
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
            {inlineFooter ? <View style={{ gap: spacing.sm, paddingTop: spacing.sm }}>{footer}</View> : null}
          </ScrollView>
        ) : (
          <View style={[styles.flex, ...contentStyle]}>{children}</View>
        )}
        {footer && !inlineFooter ? (
          <View
            style={[
              column,
              styles.footer,
              {
                paddingHorizontal: gutter,
                paddingTop: spacing.md,
                paddingBottom: bottom + spacing.md,
                gap: spacing.sm,
                borderTopColor: colors.border,
                backgroundColor: colors.background,
              },
            ]}
          >
            {/* Tablets and desktop: a compact action group at the end of the bar, not buttons stretched across it. */}
            <View style={compact ? styles.footerActions : [styles.footerActions, styles.footerActionsWide]}>{footer}</View>
          </View>
        ) : null}
      </KeyboardAvoidingView>
    </View>
  );
}

const styles = StyleSheet.create({
  root: { flex: 1 },
  flex: { flex: 1 },
  header: { minHeight: 56, flexDirection: 'row', alignItems: 'center' },
  headerRight: { flexDirection: 'row', alignItems: 'center' },
  footer: { borderTopWidth: StyleSheet.hairlineWidth },
  footerActions: { gap: 8 },
  footerActionsWide: { width: '100%', maxWidth: 420, alignSelf: 'flex-end' },
});
