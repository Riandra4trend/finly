import { BASIS_POINTS } from '@finly/validation';
import type { FC, ReactElement } from 'react';
import { StyleSheet, View } from 'react-native';
import Svg, { Circle, Path } from 'react-native-svg';

import { Amount, IconTile, Text, useTheme, type IconName } from '@/ui';

import { donutArcs } from './donutGeometry';

export type TDonutSegment = { key: string; shareBp: number; color: string };

type TDonutChartProps = { segments: readonly TDonutSegment[]; totalMinor: number; label: string; icon: IconName };

const SIZE = 216;
const RING = 26;
const CORNER = 3;
const GAP = 5;

export const DonutChart: FC<TDonutChartProps> = (props): ReactElement => {
  const { colors, spacing } = useTheme();
  const center = SIZE / 2;
  const arcs = donutArcs(
    props.segments.map((s): number => s.shareBp / BASIS_POINTS),
    { center, outer: center, ring: RING, corner: CORNER, gap: GAP },
  );
  const single = props.segments.length === 1 ? props.segments[0] : undefined;
  let ring: ReactElement | ReactElement[];
  if (props.segments.length === 0) ring = <Circle cx={center} cy={center} r={center - RING / 2} fill="none" stroke={colors.surfaceAlt} strokeWidth={RING} />;
  else if (single) ring = <Circle cx={center} cy={center} r={center - RING / 2} fill="none" stroke={single.color} strokeWidth={RING} />;
  else {
    ring = props.segments.map(
      (s, i): ReactElement => (
        <Path key={s.key} d={arcs[i] ?? ''} fill={s.color} stroke={s.color} strokeWidth={CORNER * 2} strokeLinejoin="round" />
      ),
    );
  }
  return (
    <View style={styles.wrap} testID="laporan-donut">
      <Svg width={SIZE} height={SIZE}>
        {ring}
      </Svg>
      <View style={[styles.center, { gap: spacing.xs }]}>
        <IconTile icon={props.icon} background={colors.surfaceAlt} color={colors.textMuted} size={34} />
        <Text variant="caption" color="textMuted">
          {props.label}
        </Text>
        <Amount value={props.totalMinor} variant="heading" weight="500" testID="laporan-donut-total" />
      </View>
    </View>
  );
};

const styles = StyleSheet.create({
  wrap: { width: SIZE, height: SIZE, alignSelf: 'center', alignItems: 'center', justifyContent: 'center' },
  center: { position: 'absolute', alignItems: 'center', pointerEvents: 'none' },
});
