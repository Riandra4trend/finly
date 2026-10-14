import { useT } from '@finly/i18n/react';
import { router, type Href } from 'expo-router';
import type { FC, ReactElement } from 'react';
import { Pressable, StyleSheet, View, type ViewStyle } from 'react-native';

import { ROUTES } from '@/features/shell/routes';
import { IconTile, Text, useTheme, type IconName } from '@/ui';

type TShortcut = { key: string; icon: IconName; href: Href };

const SHORTCUTS: readonly TShortcut[] = [
  { key: 'patungan', icon: 'receipt-outline', href: ROUTES.PATUNGAN },
  { key: 'circle', icon: 'people-outline', href: ROUTES.CIRCLE },
  { key: 'review', icon: 'file-tray-outline', href: ROUTES.REVIEW },
  { key: 'imports', icon: 'document-attach-outline', href: ROUTES.IMPORTS },
];

export const Shortcuts: FC = (): ReactElement => {
  const { t } = useT('home');
  const { colors, spacing } = useTheme();
  return (
    <View style={styles.row} accessibilityRole="toolbar">
      {SHORTCUTS.map(
        (s): ReactElement => (
          <Pressable
            key={s.key}
            accessibilityRole="link"
            accessibilityLabel={t(`shortcuts.${s.key}`)}
            onPress={(): void => router.push(s.href)}
            testID={`home-shortcut-${s.key}`}
            style={(state): ViewStyle => ({ ...styles.item, gap: spacing.xs, opacity: state.pressed ? 0.7 : 1 })}
          >
            <IconTile icon={s.icon} background={colors.surface} color={colors.primary} size={48} shape="round" />
            <Text variant="small" color="textMuted" numberOfLines={1}>
              {t(`shortcuts.${s.key}`)}
            </Text>
          </Pressable>
        ),
      )}
    </View>
  );
};

const styles = StyleSheet.create({
  row: { flexDirection: 'row', justifyContent: 'space-between' },
  item: { flex: 1, minWidth: 0, alignItems: 'center' },
});
