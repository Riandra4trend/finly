import type { FC, ReactElement } from 'react';
import { View } from 'react-native';

import { IconTile, Text, useTheme, type IconName } from '@/ui';

import { monogramText, paletteIndex } from '../visuals';

type TAccountBadgeProps = {
  name: string;
  subtype?: string | null;
  size?: number;
};

const ICON_SUBTYPES: Readonly<Record<string, IconName>> = {
  cash: 'wallet',
  credit_card: 'card',
  paylater: 'time',
  emoney_card: 'id-card',
  investment: 'trending-up',
  loan: 'document-text',
};

const CASH_COLOR_INDEX = 6;
const LONG_MONOGRAM = 3;

export const AccountBadge: FC<TAccountBadgeProps> = (props): ReactElement => {
  const { data } = useTheme();
  const size = props.size ?? 36;
  const icon = props.subtype ? ICON_SUBTYPES[props.subtype] : undefined;
  const fill = data.monograms[props.subtype === 'cash' ? CASH_COLOR_INDEX : paletteIndex(props.name, data.monograms.length)] ?? data.monograms[0] ?? data.on.strong;
  if (icon) return <IconTile icon={icon} background={fill} color={data.on.strong} size={size} shape="round" />;
  const text = monogramText(props.name);
  return (
    <View
      accessible={false}
      importantForAccessibility="no-hide-descendants"
      style={{ width: size, height: size, borderRadius: size / 2, backgroundColor: fill, alignItems: 'center', justifyContent: 'center' }}
    >
      <Text style={{ color: data.on.strong, fontSize: size * (text.length >= LONG_MONOGRAM ? 0.3 : 0.42), lineHeight: size * 0.5, fontWeight: '800' }}>{text}</Text>
    </View>
  );
};
