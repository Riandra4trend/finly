import { useT } from '@finly/i18n/react';
import { REPORT_KIND, type TReportKind } from '@finly/validation';
import type { FC, ReactElement } from 'react';
import { ActivityIndicator, Pressable, StyleSheet, View, type ViewStyle } from 'react-native';

import { Amount, IconTile, isHovered, Text, useTheme, type ColorName, type IconName } from '@/ui';

type TFlowTilesProps = {
  incomeMinor: number | undefined;
  expenseMinor: number | undefined;
  selected: TReportKind | null;
  onSelect: (kind: TReportKind | null) => void;
};

type TTile = { kind: TReportKind; icon: IconName; tone: ColorName; soft: ColorName };

const TILES: readonly TTile[] = [
  { kind: REPORT_KIND.EXPENSE, icon: 'trending-down', tone: 'negative', soft: 'negativeSoft' },
  { kind: REPORT_KIND.INCOME, icon: 'trending-up', tone: 'positive', soft: 'positiveSoft' },
];

export const FlowTiles: FC<TFlowTilesProps> = (props): ReactElement => {
  const { t } = useT('activity');
  const { colors, radius, spacing } = useTheme();
  return (
    <View style={[styles.row, { gap: spacing.md }]}>
      {TILES.map((tile): ReactElement => {
        const selected = props.selected === tile.kind;
        const amount = tile.kind === REPORT_KIND.EXPENSE ? props.expenseMinor : props.incomeMinor;
        return (
          <Pressable
            key={tile.kind}
            accessibilityRole="button"
            accessibilityLabel={t('showOnly', { label: t(tile.kind) })}
            accessibilityState={{ selected }}
            aria-selected={selected}
            onPress={(): void => props.onSelect(selected ? null : tile.kind)}
            testID={`aktivitas-tile-${tile.kind}`}
            style={(state): ViewStyle => ({
              ...styles.tile,
              gap: spacing.sm,
              padding: spacing.md,
              borderRadius: radius.lg + 4,
              borderWidth: selected ? 1.5 : StyleSheet.hairlineWidth,
              borderColor: selected ? colors.textSubtle : colors.border,
              backgroundColor: state.pressed || isHovered(state) ? colors.surfaceAlt : colors.surface,
            })}
          >
            <View style={[styles.label, { gap: spacing.sm }]}>
              <IconTile icon={tile.icon} background={colors[tile.soft]} color={colors[tile.tone]} size={28} shape="square" />
              <Text variant="caption" color="textMuted" numberOfLines={1}>
                {t(tile.kind)}
              </Text>
            </View>
            {amount === undefined ? <ActivityIndicator /> : <Amount value={amount} variant="subheading" weight="500" testID={`aktivitas-total-${tile.kind}`} />}
          </Pressable>
        );
      })}
    </View>
  );
};

const styles = StyleSheet.create({
  row: { flexDirection: 'row' },
  tile: { flex: 1, minWidth: 0 },
  label: { flexDirection: 'row', alignItems: 'center' },
});
