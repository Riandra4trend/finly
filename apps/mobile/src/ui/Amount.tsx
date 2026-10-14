import type { TextVariant } from '@finly/design-tokens';
import { useT } from '@finly/i18n/react';
import { useState } from 'react';
import type { StyleProp, TextStyle } from 'react-native';

import { formatMoney, type MinorAmount } from '@/lib/money';
import { useUiStore } from '@/stores/ui';

import { Text, type TextProps } from './Text';
import type { ColorName } from './theme';

export interface AmountProps {
  /** Integer minor units (IDR in sen: Rp 1 = 100), as number, bigint or digit string. */
  value: MinorAmount;
  currency?: string;
  variant?: TextVariant;
  /** 'auto' colours negatives red and, with sign="always", positives green. */
  tone?: 'auto' | 'default' | 'positive' | 'negative' | 'muted';
  sign?: 'auto' | 'always' | 'never';
  /** Ignore Mode privasi (only for amounts the user is typing right now). */
  alwaysVisible?: boolean;
  /** Overrides the variant's weight (the redesign's lighter figures). */
  weight?: TextProps['weight'];
  style?: StyleProp<TextStyle>;
  testID?: string;
}

/**
 * Formats money as "Rp 1.250.000". With Mode privasi on it shows "Rp •••••"
 * until tapped (F9).
 */
export function Amount({
  value,
  currency = 'IDR',
  variant = 'bodyStrong',
  tone = 'default',
  sign = 'auto',
  alwaysVisible = false,
  weight,
  style,
  testID,
}: AmountProps) {
  const { t } = useT();
  const privacyMode = useUiStore((s) => s.privacyMode);
  const [revealed, setRevealed] = useState(false);
  const text = formatMoney(value, currency, { sign });
  const negative = text.startsWith('-');
  const color: ColorName =
    tone === 'positive'
      ? 'positive'
      : tone === 'negative'
        ? 'negative'
        : tone === 'muted'
          ? 'textMuted'
          : tone === 'auto'
            ? negative
              ? 'negative'
              : text.startsWith('+')
                ? 'positive'
                : 'text'
            : 'text';

  if (privacyMode && !alwaysVisible && !revealed) {
    return (
      <Text
        variant={variant}
        color="textMuted"
        weight={weight}
        style={style}
        testID={testID}
        accessibilityRole="button"
        accessibilityLabel={t('privacy.hidden')}
        accessibilityHint={t('privacy.tapToShow')}
        onPress={() => setRevealed(true)}
      >
        {currency === 'IDR' ? 'Rp' : currency} •••••
      </Text>
    );
  }
  return (
    <Text variant={variant} color={color} weight={weight} style={[{ fontVariant: ['tabular-nums'] }, style]} testID={testID}>
      {text}
    </Text>
  );
}
