// Small shared pieces of the social screens.
import type { CircleType, PublicProfile, Relationship } from '@finly/validation';
import { useT } from '@finly/i18n/react';
import * as Clipboard from 'expo-clipboard';
import { Image } from 'expo-image';
import type { ReactNode } from 'react';
import { Platform, Pressable, ScrollView, Share, StyleSheet, View } from 'react-native';
import QRCode from 'react-native-qrcode-svg';

import { Avatar, Badge, Icon, Text, toast, useTheme, type BadgeTone } from '@/ui';

export const TYPE_EMOJI: Record<CircleType, string> = { friends: '🍜', trip: '✈️', household: '🏠', office: '💼', other: '👥' };
export const EMOJI_CHOICES = ['🍜', '☕', '🍕', '🏠', '✈️', '🏖️', '⛰️', '💼', '🎓', '⚽', '🎮', '🎉', '💰', '🛒', '🚗', '❤️'];

export function CircleAvatar({ emoji, photoUrl, type, size = 44 }: { emoji: string | null; photoUrl?: string | null; type: CircleType; size?: number }) {
  const { colors } = useTheme();
  const box = { width: size, height: size, borderRadius: size * 0.28, backgroundColor: colors.primarySoft };
  if (photoUrl) {
    return (
      <View accessible={false} importantForAccessibility="no-hide-descendants">
        <Image source={{ uri: photoUrl }} style={box} contentFit="cover" />
      </View>
    );
  }
  return (
    <View accessible={false} importantForAccessibility="no-hide-descendants" style={[box, styles.center]}>
      <Text style={{ fontSize: size * 0.5, lineHeight: size * 0.62 }}>{emoji ?? TYPE_EMOJI[type]}</Text>
    </View>
  );
}

// Scanners need dark modules on a light background in both themes, so the QR
// code keeps fixed black-on-white colors instead of theme tokens.
const QR_DARK = '#000000';
const QR_LIGHT = '#FFFFFF';

export function QrCode({ value, size = 200, testID }: { value: string; size?: number; testID?: string }) {
  const { radius, spacing } = useTheme();
  return (
    <View style={{ padding: spacing.md, backgroundColor: QR_LIGHT, borderRadius: radius.lg }} testID={testID} accessibilityRole="image">
      <QRCode value={value} size={size} color={QR_DARK} backgroundColor={QR_LIGHT} />
    </View>
  );
}

export function UserAvatar({ user, size = 40 }: { user: Pick<PublicProfile, 'displayName' | 'avatarUrl'>; size?: number }) {
  return <Avatar name={user.displayName} uri={user.avatarUrl} size={size} />;
}

const RELATION_TONE: Record<Relationship, BadgeTone> = {
  self: 'neutral',
  none: 'neutral',
  friend: 'positive',
  request_sent: 'info',
  request_received: 'warning',
  blocked: 'negative',
};

export function RelationshipBadge({ relationship }: { relationship: Relationship }) {
  const { t } = useT('social');
  if (relationship === 'none') return null;
  return <Badge label={t(`relationship.${relationship}`)} tone={RELATION_TONE[relationship]} />;
}

/** "@budi" when the user has a username. */
export function handle(user: Pick<PublicProfile, 'username'>): string | undefined {
  return user.username ? `@${user.username}` : undefined;
}

/** A selectable row (checkbox) used by the friend pickers. */
export function CheckRow({ title, subtitle, left, checked, onToggle, testID }: { title: string; subtitle?: string; left?: ReactNode; checked: boolean; onToggle: () => void; testID?: string }) {
  const { colors, spacing } = useTheme();
  return (
    <Pressable
      accessibilityRole="checkbox"
      accessibilityState={{ checked }}
      accessibilityLabel={subtitle ? `${title}, ${subtitle}` : title}
      onPress={onToggle}
      testID={testID}
      style={({ pressed }) => [styles.row, { paddingHorizontal: spacing.lg, gap: spacing.md, backgroundColor: pressed ? colors.surfaceAlt : 'transparent' }]}
    >
      {left}
      <View style={styles.flex}>
        <Text variant="body" numberOfLines={1}>
          {title}
        </Text>
        {subtitle ? (
          <Text variant="caption" color="textMuted" numberOfLines={1}>
            {subtitle}
          </Text>
        ) : null}
      </View>
      <Icon name={checked ? 'checkbox' : 'square-outline'} size={24} color={checked ? 'primary' : 'textSubtle'} />
    </Pressable>
  );
}

/** Chips for picking one value. */
export function ChoiceChips<T extends string | number>({
  options,
  value,
  onChange,
  disabled,
  testIDPrefix,
}: {
  options: readonly { value: T; label: string }[];
  value: T;
  onChange: (value: T) => void;
  disabled?: boolean;
  testIDPrefix?: string;
}) {
  const { colors, radius, spacing } = useTheme();
  return (
    <View style={[styles.chips, { gap: spacing.sm }]}>
      {options.map((o) => {
        const selected = o.value === value;
        return (
          <Pressable
            key={String(o.value)}
            accessibilityRole="radio"
            accessibilityState={{ selected, disabled: Boolean(disabled) }}
            disabled={disabled}
            onPress={() => onChange(o.value)}
            testID={testIDPrefix ? `${testIDPrefix}-${String(o.value)}` : undefined}
            style={[
              styles.chip,
              {
                borderRadius: radius.pill,
                paddingHorizontal: spacing.md,
                borderColor: selected ? colors.primary : colors.border,
                backgroundColor: selected ? colors.primarySoft : colors.surface,
                opacity: disabled ? 0.6 : 1,
              },
            ]}
          >
            <Text variant="label" color={selected ? 'primary' : 'text'}>
              {o.label}
            </Text>
          </Pressable>
        );
      })}
    </View>
  );
}

/** Horizontally scrolling pill tabs (the circle home can have five or more tabs). */
export function ScrollTabs({ options, value, onChange }: { options: readonly { value: string; label: string; testID?: string }[]; value: string; onChange: (value: string) => void }) {
  const { colors, radius, spacing } = useTheme();
  return (
    <ScrollView horizontal showsHorizontalScrollIndicator={false} accessibilityRole="tablist" contentContainerStyle={{ gap: spacing.sm, paddingVertical: spacing.xxs }}>
      {options.map((o) => {
        const selected = o.value === value;
        return (
          <Pressable
            key={o.value}
            accessibilityRole="tab"
            accessibilityState={{ selected }}
            onPress={() => onChange(o.value)}
            testID={o.testID}
            style={[
              styles.chip,
              {
                borderRadius: radius.pill,
                paddingHorizontal: spacing.lg,
                borderColor: selected ? colors.primary : colors.border,
                backgroundColor: selected ? colors.primary : colors.surface,
              },
            ]}
          >
            <Text variant="label" weight="600" style={{ color: selected ? colors.onPrimary : colors.text }}>
              {o.label}
            </Text>
          </Pressable>
        );
      })}
    </ScrollView>
  );
}

export async function copyText(text: string, message: string): Promise<void> {
  try {
    await Clipboard.setStringAsync(text);
    toast.success(message);
  } catch {
    toast.error(text);
  }
}

/** Share sheet on native, Web Share when available, else copy to the clipboard. */
export async function shareText(text: string, copiedMessage: string): Promise<void> {
  if (Platform.OS === 'web') {
    const nav = typeof navigator !== 'undefined' ? (navigator as Navigator & { share?: (data: { text: string }) => Promise<void> }) : undefined;
    if (nav?.share) {
      try {
        await nav.share({ text });
        return;
      } catch (error) {
        if ((error as Error).name === 'AbortError') return;
      }
    }
    await copyText(text, copiedMessage);
    return;
  }
  try {
    await Share.share({ message: text });
  } catch {
    await copyText(text, copiedMessage);
  }
}

export function formatDate(iso: string, locale: string): string {
  return new Date(iso).toLocaleDateString(locale === 'en' ? 'en-GB' : 'id-ID', { day: 'numeric', month: 'short', year: 'numeric' });
}

export function formatDateTime(iso: string, locale: string): string {
  return new Date(iso).toLocaleString(locale === 'en' ? 'en-GB' : 'id-ID', { day: 'numeric', month: 'short', hour: '2-digit', minute: '2-digit' });
}

const styles = StyleSheet.create({
  center: { alignItems: 'center', justifyContent: 'center' },
  flex: { flex: 1 },
  row: { minHeight: 56, flexDirection: 'row', alignItems: 'center', paddingVertical: 8 },
  chips: { flexDirection: 'row', flexWrap: 'wrap' },
  chip: { minHeight: 40, borderWidth: 1, alignItems: 'center', justifyContent: 'center' },
});
