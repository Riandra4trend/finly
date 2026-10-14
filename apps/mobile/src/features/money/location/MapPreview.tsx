import Ionicons from '@expo/vector-icons/Ionicons';
import type { FC, ReactElement } from 'react';
import { StyleSheet, View } from 'react-native';
import Svg, { Circle, Line, Rect } from 'react-native-svg';

import { Text, useTheme } from '@/ui';

import { formatCoordinates, mapSeed, seededRandom, type TCoordinates } from './geo';

type TMapPreviewProps = { coordinates: TCoordinates; label: string; height?: number };

const VIEW_W = 320;
const VIEW_H = 140;
const STREETS = 4;
const HALO = 22;

type TStreet = { x1: number; y1: number; x2: number; y2: number; major: boolean };

const streetsFor = (random: () => number): TStreet[] =>
  Array.from({ length: STREETS * 2 }, (_, i): TStreet => {
    const across = i < STREETS;
    const at = (across ? VIEW_H : VIEW_W) * (0.12 + 0.76 * random());
    const tilt = (random() - 0.5) * 30;
    return across ? { x1: 0, y1: at - tilt, x2: VIEW_W, y2: at + tilt, major: i === 0 } : { x1: at - tilt, y1: 0, x2: at + tilt, y2: VIEW_H, major: i === STREETS };
  });

export const MapPreview: FC<TMapPreviewProps> = (props): ReactElement => {
  const { data, radius, spacing } = useTheme();
  const random = seededRandom(mapSeed(props.coordinates));
  const park = { x: VIEW_W * 0.08 + random() * VIEW_W * 0.3, y: VIEW_H * 0.1 + random() * VIEW_H * 0.3, w: 60 + random() * 50, h: 34 + random() * 26 };
  const water = { x: VIEW_W * 0.62 + random() * VIEW_W * 0.2, w: 18 + random() * 14 };
  const streets = streetsFor(random);
  return (
    <View
      accessible
      accessibilityRole="image"
      accessibilityLabel={props.label}
      style={[styles.frame, { height: props.height ?? VIEW_H, borderRadius: radius.lg, backgroundColor: data.map.land }]}
      testID="location-map"
    >
      <Svg width="100%" height="100%" viewBox={`0 0 ${VIEW_W} ${VIEW_H}`} preserveAspectRatio="xMidYMid slice">
        <Rect x={0} y={0} width={VIEW_W} height={VIEW_H} fill={data.map.land} />
        <Rect x={park.x} y={park.y} width={park.w} height={park.h} rx={8} fill={data.map.park} />
        <Rect x={water.x} y={-10} width={water.w} height={VIEW_H + 20} rx={6} fill={data.map.water} transform={`rotate(12 ${water.x} ${VIEW_H / 2})`} />
        {streets.map(
          (s, i): ReactElement => (
            <Line key={i} x1={s.x1} y1={s.y1} x2={s.x2} y2={s.y2} stroke={s.major ? data.map.roadMajor : data.map.road} strokeWidth={s.major ? 7 : 4} strokeLinecap="round" />
          ),
        )}
        <Circle cx={VIEW_W / 2} cy={VIEW_H / 2} r={HALO} fill={data.map.pin} fillOpacity={0.22} />
      </Svg>
      <View style={styles.pin}>
        <Ionicons name="location" size={26} color={data.map.pin} />
      </View>
      <View style={[styles.chip, { backgroundColor: data.map.chip, borderRadius: radius.sm, paddingHorizontal: spacing.sm }]}>
        <Text variant="small" style={{ color: data.on.strong, fontVariant: ['tabular-nums'] }} testID="location-coordinates">
          {formatCoordinates(props.coordinates)}
        </Text>
      </View>
    </View>
  );
};

const styles = StyleSheet.create({
  frame: { width: '100%', overflow: 'hidden' },
  pin: { position: 'absolute', left: 0, right: 0, top: 0, bottom: 0, alignItems: 'center', justifyContent: 'center', paddingBottom: 14, pointerEvents: 'none' },
  chip: { position: 'absolute', right: 8, bottom: 8, paddingVertical: 2, pointerEvents: 'none' },
});
