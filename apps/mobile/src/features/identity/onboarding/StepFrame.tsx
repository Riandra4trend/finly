// Shared layout of a first-run step: progress, title, body, content, footer.
import { useT } from '@finly/i18n/react';
import type { ReactNode } from 'react';
import { Pressable, View } from 'react-native';

import { Icon, Screen, Text, useTheme } from '@/ui';

export interface StepProps {
  /** 1-based position of this step and the number of steps. */
  index: number;
  total: number;
  /** Marks this step done and moves to the next one (with optional onboarding fields). */
  next: (extra?: { goals?: ('auto_capture' | 'split_bill')[]; ageConfirmed?: true }) => Promise<void>;
  /** Ends the first-run flow, then opens `returnTo` (or Beranda). */
  finish: (returnTo?: string) => Promise<void>;
}

export function StepFrame({
  index,
  total,
  title,
  body,
  footer,
  children,
  testID,
}: {
  index: number;
  total: number;
  title: string;
  body?: string;
  footer?: ReactNode;
  children?: ReactNode;
  testID: string;
}) {
  const { t } = useT('identity');
  const { colors, spacing, radius } = useTheme();
  return (
    <Screen testID="onboarding-screen" footer={footer}>
      <View style={{ gap: spacing.sm, paddingTop: spacing.md }} testID={testID}>
        <Text variant="caption" color="textMuted" testID="onboarding-progress">
          {t('onboarding.progress', { current: index, total })}
        </Text>
        <View style={{ height: 4, borderRadius: radius.sm, backgroundColor: colors.surfaceAlt, overflow: 'hidden' }}>
          <View style={{ width: `${Math.round((index / total) * 100)}%`, height: 4, backgroundColor: colors.primary }} />
        </View>
        <Text variant="title" accessibilityRole="header">
          {title}
        </Text>
        {body ? (
          <Text variant="body" color="textMuted">
            {body}
          </Text>
        ) : null}
      </View>
      {children}
    </Screen>
  );
}

/** A labelled checkbox row (role checkbox, 44 pt target). */
export function CheckRow({
  label,
  hint,
  checked,
  onChange,
  testID,
}: {
  label: string;
  hint?: string;
  checked: boolean;
  onChange: (checked: boolean) => void;
  testID?: string;
}) {
  const { colors, spacing, radius } = useTheme();
  return (
    <Pressable
      accessibilityRole="checkbox"
      accessibilityState={{ checked }}
      accessibilityLabel={label}
      accessibilityHint={hint}
      onPress={() => onChange(!checked)}
      testID={testID}
      style={({ pressed }) => ({
        flexDirection: 'row',
        alignItems: 'flex-start',
        gap: spacing.md,
        padding: spacing.md,
        minHeight: 44,
        borderRadius: radius.md,
        borderWidth: 1,
        borderColor: checked ? colors.primary : colors.border,
        backgroundColor: pressed ? colors.surfaceAlt : checked ? colors.primarySoft : colors.surface,
      })}
    >
      <Icon name={checked ? 'checkbox' : 'square-outline'} size={24} color={checked ? 'primary' : 'textSubtle'} />
      <View style={{ flex: 1, gap: 2 }}>
        <Text variant="body">{label}</Text>
        {hint ? (
          <Text variant="caption" color="textMuted">
            {hint}
          </Text>
        ) : null}
      </View>
    </Pressable>
  );
}
