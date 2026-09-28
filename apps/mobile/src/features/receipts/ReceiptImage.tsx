// The receipt image for the review (F3 step 3): fits the width, zooms with
// buttons (1x to 4x), scrolls in both directions, and draws a box over every
// region the parser read. Tapping a box selects its row; selecting a row
// scrolls its box into view and highlights it. Boxes are in pixels of the
// image (the scan's normalized image).
import { useT } from '@finly/i18n/react';
import type { BBox } from '@finly/validation';
import { Image } from 'expo-image';
import { useEffect, useRef, useState } from 'react';
import { Pressable, ScrollView, View, type LayoutChangeEvent } from 'react-native';

import { IconButton, Text, useTheme } from '@/ui';

export type OverlayKind = 'item' | 'charge' | 'discount' | 'line';

export interface Overlay {
  id: string;
  bbox: BBox;
  kind: OverlayKind;
  label: string;
  low?: boolean;
}

export interface ReceiptImageProps {
  uri: string;
  width: number;
  height: number;
  overlays: readonly Overlay[];
  selectedId: string | null;
  onSelect: (overlay: Overlay) => void;
}

const ZOOMS = [1, 1.5, 2, 3, 4] as const;
const PAD = 4;

export function ReceiptImage({ uri, width, height, overlays, selectedId, onSelect }: ReceiptImageProps) {
  const { t } = useT('receipts');
  const { colors, spacing, radius } = useTheme();
  const [viewport, setViewport] = useState({ w: 0, h: 0 });
  const [zoomIndex, setZoomIndex] = useState(0);
  const vertical = useRef<ScrollView>(null);
  const horizontal = useRef<ScrollView>(null);

  const zoom = ZOOMS[zoomIndex] ?? 1;
  const scale = viewport.w > 0 ? (viewport.w / width) * zoom : 0;
  const contentW = width * scale;
  const contentH = height * scale;

  const selected = overlays.find((o) => o.id === selectedId) ?? null;
  const selectedX = selected?.bbox.x;
  const selectedY = selected?.bbox.y;
  useEffect(() => {
    if (selectedX === undefined || selectedY === undefined || scale <= 0) return;
    vertical.current?.scrollTo({ y: Math.max(0, selectedY * scale - viewport.h / 3), animated: true });
    horizontal.current?.scrollTo({ x: Math.max(0, selectedX * scale - spacing.lg), animated: true });
  }, [selectedX, selectedY, scale, viewport.h, spacing.lg]);

  const onLayout = (e: LayoutChangeEvent) => {
    const { width: w, height: h } = e.nativeEvent.layout;
    if (Math.abs(w - viewport.w) > 1 || Math.abs(h - viewport.h) > 1) setViewport({ w, h });
  };

  const tone = (o: Overlay) => {
    if (o.id === selectedId) return colors.primary;
    if (o.low) return colors.negative;
    if (o.kind === 'line') return colors.textSubtle;
    if (o.kind === 'charge') return colors.warning;
    if (o.kind === 'discount') return colors.positive;
    return colors.info;
  };

  return (
    <View style={{ flex: 1, backgroundColor: colors.surfaceAlt, borderRadius: radius.md, overflow: 'hidden' }} onLayout={onLayout} testID="receipt-image">
      {scale > 0 ? (
        <ScrollView ref={vertical} contentContainerStyle={{ height: contentH + PAD * 2 }} showsVerticalScrollIndicator>
          <ScrollView ref={horizontal} horizontal contentContainerStyle={{ width: contentW }} showsHorizontalScrollIndicator={zoom > 1} scrollEnabled={zoom > 1}>
            <View style={{ width: contentW, height: contentH, marginVertical: PAD }}>
              <Image source={{ uri }} style={{ width: contentW, height: contentH }} contentFit="fill" accessibilityLabel={t('review.imageLabel')} />
              {overlays.map((o) => {
                const active = o.id === selectedId;
                const color = tone(o);
                return (
                  <Pressable
                    key={o.id}
                    accessibilityRole="button"
                    accessibilityLabel={o.kind === 'line' ? t('review.addLineLabel', { text: o.label }) : o.label}
                    accessibilityState={{ selected: active }}
                    onPress={() => onSelect(o)}
                    testID={`receipt-overlay-${o.id}`}
                    style={{
                      position: 'absolute',
                      left: o.bbox.x * scale - 2,
                      top: o.bbox.y * scale - 2,
                      width: o.bbox.w * scale + 4,
                      height: o.bbox.h * scale + 4,
                      borderWidth: active ? 2 : 1,
                      borderStyle: o.kind === 'line' ? 'dashed' : 'solid',
                      borderColor: color,
                      borderRadius: 3,
                    }}
                  >
                    <View style={{ flex: 1, backgroundColor: color, opacity: active ? 0.22 : o.kind === 'line' ? 0.04 : 0.08 }} />
                  </Pressable>
                );
              })}
            </View>
          </ScrollView>
        </ScrollView>
      ) : null}
      <View
        style={{
          position: 'absolute',
          right: spacing.sm,
          bottom: spacing.sm,
          flexDirection: 'row',
          alignItems: 'center',
          backgroundColor: colors.surface,
          borderRadius: radius.pill,
          paddingHorizontal: spacing.xs,
          borderWidth: 1,
          borderColor: colors.border,
        }}
      >
        <IconButton icon="remove" accessibilityLabel={t('review.zoomOut')} onPress={() => setZoomIndex((z) => Math.max(0, z - 1))} disabled={zoomIndex === 0} testID="receipt-zoom-out" />
        <Text variant="small" color="textMuted" testID="receipt-zoom-level">
          {`${zoom}x`}
        </Text>
        <IconButton icon="add" accessibilityLabel={t('review.zoomIn')} onPress={() => setZoomIndex((z) => Math.min(ZOOMS.length - 1, z + 1))} disabled={zoomIndex === ZOOMS.length - 1} testID="receipt-zoom-in" />
      </View>
    </View>
  );
}
