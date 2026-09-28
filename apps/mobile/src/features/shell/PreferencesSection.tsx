import { useT } from '@finly/i18n/react';

import { APP_VERSION } from '@/config';
import { useUiStore, type ThemePreference } from '@/stores/ui';
import { Card, Divider, ListItem, SectionHeader, SegmentedControl, SwitchRow, Text, useTheme } from '@/ui';
import { View } from 'react-native';

/** Akun → Preferensi: Mode privasi, theme and language. */
export default function PreferencesSection() {
  const { t } = useT('shell');
  const { spacing } = useTheme();
  const privacyMode = useUiStore((s) => s.privacyMode);
  const setPrivacyMode = useUiStore((s) => s.setPrivacyMode);
  const themePreference = useUiStore((s) => s.themePreference);
  const setThemePreference = useUiStore((s) => s.setThemePreference);
  const locale = useUiStore((s) => s.locale);
  const setLocale = useUiStore((s) => s.setLocale);

  return (
    <View style={{ gap: spacing.sm }}>
      <SectionHeader title={t('akun.preferences')} />
      <Card padded={false}>
        <SwitchRow
          icon="eye-off-outline"
          label={t('akun.privacyMode')}
          hint={t('akun.privacyModeHint')}
          value={privacyMode}
          onValueChange={setPrivacyMode}
          testID="pref-privacy-mode"
        />
        <Divider inset={spacing.lg} />
        <View style={{ padding: spacing.lg, gap: spacing.sm }}>
          <Text variant="label" color="textMuted">
            {t('akun.theme')}
          </Text>
          <SegmentedControl<ThemePreference>
            accessibilityLabel={t('akun.theme')}
            value={themePreference}
            onChange={setThemePreference}
            options={[
              { value: 'system', label: t('akun.themeSystem') },
              { value: 'light', label: t('akun.themeLight') },
              { value: 'dark', label: t('akun.themeDark') },
            ]}
          />
        </View>
        <Divider inset={spacing.lg} />
        <View style={{ padding: spacing.lg, gap: spacing.sm }}>
          <Text variant="label" color="textMuted">
            {t('akun.language')}
          </Text>
          <SegmentedControl
            accessibilityLabel={t('akun.language')}
            value={locale}
            onChange={setLocale}
            options={[
              { value: 'id', label: t('akun.languageId'), testID: 'pref-lang-id' },
              { value: 'en', label: t('akun.languageEn'), testID: 'pref-lang-en' },
            ]}
          />
        </View>
        <Divider inset={spacing.lg} />
        <ListItem left="information-circle-outline" title={t('akun.about')} subtitle={t('akun.version', { version: APP_VERSION })} />
      </Card>
    </View>
  );
}
