import { useT } from '@finly/i18n/react';
import type { ReactNode } from 'react';
import { KeyboardAvoidingView, Modal, Platform, Pressable, ScrollView, StyleSheet, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { IconButton } from './Button';
import { useLayout } from './layout';
import { Text } from './Text';
import { useTheme } from './theme';

export interface SheetProps {
  visible: boolean;
  onClose: () => void;
  title?: string;
  children: ReactNode;
  /** 'bottom' sheet (default; a centred dialog on tablets and desktop) or a centred 'dialog'. */
  presentation?: 'bottom' | 'dialog';
  /** Close when the backdrop is tapped. Default true. */
  dismissable?: boolean;
  footer?: ReactNode;
  testID?: string;
}

/** Bottom sheet on phones, dialog on wider windows and wherever asked (React Native Modal). */
export function Sheet({
  visible,
  onClose,
  title,
  children,
  presentation = 'bottom',
  dismissable = true,
  footer,
  testID,
}: SheetProps) {
  const { t } = useT();
  const { colors, radius, spacing } = useTheme();
  const insets = useSafeAreaInsets();
  const { compact } = useLayout();
  const bottom = presentation === 'bottom' && compact;
  return (
    <Modal visible={visible} transparent animationType={bottom ? 'slide' : 'fade'} onRequestClose={onClose} statusBarTranslucent>
      <KeyboardAvoidingView
        behavior={Platform.OS === 'ios' ? 'padding' : undefined}
        style={[styles.backdrop, { backgroundColor: colors.overlay, justifyContent: bottom ? 'flex-end' : 'center' }]}
      >
        <Pressable
          style={StyleSheet.absoluteFill}
          accessibilityRole="button"
          accessibilityLabel={t('actions.close')}
          onPress={dismissable ? onClose : undefined}
        />
        <View
          accessibilityViewIsModal
          testID={testID}
          style={[
            styles.panel,
            {
              backgroundColor: colors.surface,
              borderRadius: radius.xl,
              borderBottomLeftRadius: bottom ? 0 : radius.xl,
              borderBottomRightRadius: bottom ? 0 : radius.xl,
              paddingBottom: (bottom ? insets.bottom : 0) + spacing.lg,
              width: bottom ? '100%' : '92%',
            },
          ]}
        >
          {title ? (
            <View style={[styles.header, { paddingHorizontal: spacing.lg, paddingTop: spacing.md }]}>
              <Text variant="subheading" accessibilityRole="header" style={{ flex: 1 }}>
                {title}
              </Text>
              <IconButton icon="close" accessibilityLabel={t('actions.close')} onPress={onClose} />
            </View>
          ) : null}
          <ScrollView
            keyboardShouldPersistTaps="handled"
            contentContainerStyle={{ padding: spacing.lg, gap: spacing.md }}
            style={{ flexGrow: 0 }}
          >
            {children}
          </ScrollView>
          {footer ? <View style={{ paddingHorizontal: spacing.lg, gap: spacing.sm }}>{footer}</View> : null}
        </View>
      </KeyboardAvoidingView>
    </Modal>
  );
}

const styles = StyleSheet.create({
  backdrop: {
    flex: 1,
    alignItems: 'center',
  },
  panel: {
    width: '100%',
    maxWidth: 560,
    maxHeight: '90%',
  },
  header: {
    flexDirection: 'row',
    alignItems: 'center',
  },
});
