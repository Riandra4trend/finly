import { Image } from 'expo-image';
import { View } from 'react-native';

import { Text } from './Text';
import { useTheme } from './theme';

const HUES = ['#0A8A6C', '#2566D6', '#B7791F', '#C22F2F', '#7C3AED', '#0E7490', '#BE185D', '#4D7C0F'];

function initials(name: string): string {
  const parts = name.trim().split(/\s+/).filter(Boolean);
  const first = parts[0]?.[0] ?? '?';
  const second = parts.length > 1 ? (parts[parts.length - 1]?.[0] ?? '') : '';
  return (first + second).toUpperCase();
}

function hue(name: string): string {
  let hash = 0;
  for (let i = 0; i < name.length; i++) hash = (hash * 31 + name.charCodeAt(i)) | 0;
  return HUES[Math.abs(hash) % HUES.length] ?? HUES[0]!;
}

export interface AvatarProps {
  name: string;
  uri?: string | null;
  size?: number;
  /** Decorative when the name is shown next to it (default). */
  decorative?: boolean;
}

export function Avatar({ name, uri, size = 40, decorative = true }: AvatarProps) {
  const { colors } = useTheme();
  const a11y = decorative
    ? { accessible: false, importantForAccessibility: 'no-hide-descendants' as const }
    : { accessible: true, accessibilityRole: 'image' as const, accessibilityLabel: name };
  if (uri) {
    return (
      <View {...a11y}>
        <Image source={{ uri }} style={{ width: size, height: size, borderRadius: size / 2, backgroundColor: colors.surfaceAlt }} />
      </View>
    );
  }
  return (
    <View
      {...a11y}
      style={{
        width: size,
        height: size,
        borderRadius: size / 2,
        backgroundColor: hue(name),
        alignItems: 'center',
        justifyContent: 'center',
      }}
    >
      <Text style={{ color: '#FFFFFF', fontSize: size * 0.38, fontWeight: '600', lineHeight: size * 0.5 }}>
        {initials(name)}
      </Text>
    </View>
  );
}
