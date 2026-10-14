import { forwardRef, useState, type ReactNode } from 'react';
import { StyleSheet, TextInput, View, type TextInputProps } from 'react-native';

import { Text } from './Text';
import { useTheme } from './theme';

export interface TextFieldProps extends Omit<TextInputProps, 'style'> {
  label: string;
  error?: string | null;
  hint?: string;
  /** Rendered inside the field before the input (for example "+62"). */
  left?: ReactNode;
  right?: ReactNode;
  /** Hide the visible label (it stays as the accessibility label). */
  hideLabel?: boolean;
}

export const TextField = forwardRef<TextInput, TextFieldProps>(function TextField(
  { label, error, hint, left, right, hideLabel, onFocus, onBlur, editable = true, ...inputProps },
  ref,
) {
  const { colors, radius, scheme, spacing, typography } = useTheme();
  const [focused, setFocused] = useState(false);
  const borderColor = error ? colors.negative : focused ? colors.primary : colors.border;
  return (
    <View style={{ gap: spacing.xs }}>
      {hideLabel ? null : (
        <Text variant="label" color="textMuted">
          {label}
        </Text>
      )}
      <View
        style={[
          styles.field,
          {
            borderColor,
            borderRadius: radius.md,
            backgroundColor: editable ? colors.surface : colors.surfaceAlt,
            paddingHorizontal: spacing.md,
            gap: spacing.sm,
          },
        ]}
      >
        {left}
        <TextInput
          ref={ref}
          accessibilityLabel={label}
          accessibilityHint={hint}
          placeholderTextColor={colors.textSubtle}
          keyboardAppearance={scheme}
          editable={editable}
          onFocus={(e) => {
            setFocused(true);
            onFocus?.(e);
          }}
          onBlur={(e) => {
            setFocused(false);
            onBlur?.(e);
          }}
          style={[styles.input, typography.body, { color: colors.text }]}
          {...inputProps}
        />
        {right}
      </View>
      {error ? (
        <Text variant="small" color="negative" accessibilityLiveRegion="polite" accessibilityRole="alert">
          {error}
        </Text>
      ) : hint ? (
        <Text variant="small" color="textSubtle">
          {hint}
        </Text>
      ) : null}
    </View>
  );
});

const styles = StyleSheet.create({
  field: {
    minHeight: 48,
    borderWidth: 1,
    flexDirection: 'row',
    alignItems: 'center',
  },
  input: {
    flex: 1,
    // Web: an <input> keeps its intrinsic width (about 20 characters) in a row
    // unless allowed to shrink, which pushed narrow phone screens sideways.
    minWidth: 0,
    minHeight: 46,
    paddingVertical: 10,
    // Web: the field border shows focus; drop the browser outline inside it.
    outlineStyle: 'none',
  } as object,
});
