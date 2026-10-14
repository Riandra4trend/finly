// Desktop sign-in: the brand panel beside the sign-in and code screens, so a
// wide window shows what Finly does instead of a lone form in empty space.
import { useT } from '@finly/i18n/react';
import { ScrollView, StyleSheet, View } from 'react-native';

import { Icon, Text, useTheme, type IconName } from '@/ui';

const POINTS: readonly { key: 'scan' | 'split' | 'capture'; icon: IconName }[] = [
  { key: 'scan', icon: 'scan-outline' },
  { key: 'split', icon: 'people-outline' },
  { key: 'capture', icon: 'flash-outline' },
];

export function BrandPanel() {
  const { t } = useT('auth');
  const { colors, spacing, radius } = useTheme();
  return (
    <View style={[styles.root, { backgroundColor: colors.primary }]} testID="auth-brand-panel">
      <ScrollView contentContainerStyle={[styles.content, { padding: spacing.xxxl, gap: spacing.xxl }]}>
        <View style={{ flexDirection: 'row', alignItems: 'center', gap: spacing.md }}>
          <View style={[styles.logo, { backgroundColor: colors.onPrimary, borderRadius: radius.lg }]}>
            <Icon name="wallet" size={28} color="primary" />
          </View>
          <Text variant="heading" weight="700" color="onPrimary">
            Finly
          </Text>
        </View>
        <Text variant="display" color="onPrimary" accessibilityRole="header" style={{ maxWidth: 480 }}>
          {t('brand.headline')}
        </Text>
        <View style={{ gap: spacing.lg, maxWidth: 480 }}>
          {POINTS.map(({ key, icon }) => (
            <View key={key} style={{ flexDirection: 'row', alignItems: 'center', gap: spacing.md }}>
              <View style={[styles.point, { borderRadius: radius.md, borderColor: colors.onPrimary }]}>
                <Icon name={icon} size={22} color="onPrimary" />
              </View>
              <Text variant="body" color="onPrimary" style={{ flex: 1 }}>
                {t(`brand.${key}`)}
              </Text>
            </View>
          ))}
        </View>
      </ScrollView>
    </View>
  );
}

const styles = StyleSheet.create({
  root: { flex: 1 },
  content: { flexGrow: 1, justifyContent: 'center' },
  logo: { width: 48, height: 48, alignItems: 'center', justifyContent: 'center' },
  point: { width: 44, height: 44, alignItems: 'center', justifyContent: 'center', borderWidth: 1, opacity: 0.9 },
});
