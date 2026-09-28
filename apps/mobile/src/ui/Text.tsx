import type { TextVariant } from '@finly/design-tokens';
import { Text as RNText, type TextProps as RNTextProps } from 'react-native';

import { useTheme, type ColorName } from './theme';

export interface TextProps extends RNTextProps {
  variant?: TextVariant;
  color?: ColorName;
  align?: 'left' | 'center' | 'right';
  weight?: '400' | '500' | '600' | '700';
}

export function Text({ variant = 'body', color = 'text', align, weight, style, ...rest }: TextProps) {
  const { colors, typography } = useTheme();
  return (
    <RNText
      {...rest}
      style={[
        typography[variant],
        { color: colors[color] },
        align ? { textAlign: align } : null,
        weight ? { fontWeight: weight } : null,
        style,
      ]}
    />
  );
}
