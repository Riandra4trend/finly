import { minTouchTarget } from '@finly/design-tokens';
import { useT } from '@finly/i18n/react';
import type { FC, ReactElement, ReactNode } from 'react';
import { Pressable, ScrollView, StyleSheet, View, type ViewStyle } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { IconButton, Text, useLayout, useTheme } from '@/ui';

type TSheetFrameProps = {
  title: string;
  onClose: () => void;
  footer?: ReactNode;
  children: ReactNode;
  testID: string;
};

const SIDE_WIDTH = 460;
const DIALOG_WIDTH = 560;

export const SheetFrame: FC<TSheetFrameProps> = (props): ReactElement => {
  const { t } = useT();
  const { colors, radius, spacing } = useTheme();
  const { windowClass } = useLayout();
  const insets = useSafeAreaInsets();
  const bottom = windowClass === 'compact';
  const side = windowClass === 'expanded';
  const panel: ViewStyle = bottom
    ? { width: '100%', maxHeight: '92%', borderTopLeftRadius: radius.xxl, borderTopRightRadius: radius.xxl, paddingBottom: insets.bottom }
    : side
      ? { width: SIDE_WIDTH, height: '100%', borderTopLeftRadius: radius.xl, borderBottomLeftRadius: radius.xl, paddingTop: insets.top, paddingBottom: insets.bottom }
      : { width: '92%', maxWidth: DIALOG_WIDTH, maxHeight: '88%', borderRadius: radius.xl };
  return (
    <View style={[StyleSheet.absoluteFill, { backgroundColor: colors.overlay, justifyContent: bottom ? 'flex-end' : 'center', alignItems: side ? 'flex-end' : 'center' }]}>
      <Pressable style={StyleSheet.absoluteFill} accessibilityRole="button" accessibilityLabel={t('actions.close')} onPress={props.onClose} testID="tx-detail-backdrop" />
      <View accessibilityViewIsModal role="dialog" aria-label={props.title} style={[styles.panel, panel, { backgroundColor: colors.surfaceRaised, borderColor: colors.border }]} testID={props.testID}>
        {bottom ? <View style={[styles.handle, { backgroundColor: colors.textSubtle, borderRadius: radius.pill }]} /> : null}
        <View style={[styles.header, { paddingHorizontal: spacing.lg, paddingTop: bottom ? spacing.xs : spacing.lg }]}>
          <View style={styles.side} />
          <Text variant="heading" weight="500" align="center" accessibilityRole="header" style={styles.title}>
            {props.title}
          </Text>
          <View style={[styles.side, styles.close]}>
            <View style={[styles.ring, { borderColor: colors.border, backgroundColor: colors.surface }]}>
              <IconButton icon="close" size={20} accessibilityLabel={t('actions.close')} onPress={props.onClose} testID="tx-detail-close" />
            </View>
          </View>
        </View>
        <ScrollView style={side ? styles.fill : styles.scroll} contentContainerStyle={{ padding: spacing.lg, gap: spacing.lg }} keyboardShouldPersistTaps="handled">
          {props.children}
        </ScrollView>
        {props.footer ? <View style={[styles.footer, { paddingHorizontal: spacing.lg, paddingTop: spacing.sm, paddingBottom: spacing.lg, gap: spacing.md }]}>{props.footer}</View> : null}
      </View>
    </View>
  );
};

const styles = StyleSheet.create({
  panel: { borderWidth: StyleSheet.hairlineWidth, overflow: 'hidden' },
  handle: { alignSelf: 'center', width: 40, height: 5, marginTop: 10, opacity: 0.6 },
  header: { flexDirection: 'row', alignItems: 'center', minHeight: 52 },
  side: { width: 48 },
  close: { alignItems: 'flex-end' },
  ring: { borderRadius: minTouchTarget / 2, borderWidth: StyleSheet.hairlineWidth },
  title: { flex: 1 },
  scroll: { flexGrow: 0, flexShrink: 1 },
  fill: { flex: 1 },
  footer: { flexDirection: 'row' },
});
