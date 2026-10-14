import type { FC, ReactElement } from 'react';
import { StyleSheet, View, type StyleProp, type ViewStyle } from 'react-native';
import Svg, { Defs, LinearGradient, Rect, Stop } from 'react-native-svg';

export type TGradientDirection = 'vertical' | 'diagonal';

type TGradientFillProps = {
  from: string;
  to: string;
  /** vertical: top to bottom; diagonal: top left to bottom right. */
  direction?: TGradientDirection;
  /** Fades the end colour out (for a soft glow that meets the screen background). */
  fadeOut?: boolean;
  id: string;
  style?: StyleProp<ViewStyle>;
};

/** A gradient behind content (SVG, so it renders the same on Android, iOS and the web). */
export const GradientFill: FC<TGradientFillProps> = (props): ReactElement => {
  const diagonal = props.direction === 'diagonal';
  return (
    <View style={[StyleSheet.absoluteFill, styles.passThrough, props.style]} accessible={false} importantForAccessibility="no-hide-descendants">
      <Svg width="100%" height="100%" preserveAspectRatio="none">
        <Defs>
          <LinearGradient id={props.id} x1="0" y1="0" x2={diagonal ? '1' : '0'} y2="1">
            <Stop offset="0" stopColor={props.from} stopOpacity={1} />
            <Stop offset="1" stopColor={props.to} stopOpacity={props.fadeOut ? 0 : 1} />
          </LinearGradient>
        </Defs>
        <Rect x="0" y="0" width="100%" height="100%" fill={`url(#${props.id})`} />
      </Svg>
    </View>
  );
};

const styles = StyleSheet.create({
  passThrough: { pointerEvents: 'none' },
});
