import { View } from 'react-native';

import { Text } from './Text';
import { useTheme, type ColorName } from './theme';

export type BadgeTone = 'neutral' | 'primary' | 'positive' | 'negative' | 'warning' | 'info';

const TONES: Record<BadgeTone, { bg: ColorName; fg: ColorName }> = {
  neutral: { bg: 'surfaceAlt', fg: 'textMuted' },
  primary: { bg: 'primarySoft', fg: 'primary' },
  positive: { bg: 'positiveSoft', fg: 'positive' },
  negative: { bg: 'negativeSoft', fg: 'negative' },
  warning: { bg: 'warningSoft', fg: 'warning' },
  info: { bg: 'infoSoft', fg: 'info' },
};

export interface BadgeProps {
  label: string;
  tone?: BadgeTone;
  testID?: string;
}

export function Badge({ label, tone = 'neutral', testID }: BadgeProps) {
  const { colors, radius } = useTheme();
  const t = TONES[tone];
  return (
    <View
      testID={testID}
      style={{
        alignSelf: 'flex-start',
        backgroundColor: colors[t.bg],
        borderRadius: radius.pill,
        paddingHorizontal: 10,
        paddingVertical: 3,
      }}
    >
      <Text variant="small" color={t.fg} weight="600">
        {label}
      </Text>
    </View>
  );
}
