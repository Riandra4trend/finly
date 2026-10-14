import { useT } from '@finly/i18n/react';
import type { TMonthReportCategory } from '@finly/validation';
import type { FC, ReactElement } from 'react';
import { StyleSheet, View } from 'react-native';

import { categoryIcon } from '@/features/money/format';
import { lighten, withAlpha } from '@/features/money/visuals';
import { IconTile, Text, useTheme } from '@/ui';

import { barRatios, shareText } from './format';

type TBarChartProps = { rows: readonly TMonthReportCategory[]; colorOf: (index: number) => string };

const MAX_BAR = 120;
const BAR_WIDTH = 34;
const TILE_TINT = 0.2;
const ICON_LIGHTEN = 0.2;

export const BarChart: FC<TBarChartProps> = (props): ReactElement => {
  const { t, locale } = useT('reports');
  const { radius, spacing } = useTheme();
  const ratios = barRatios(props.rows.map((r): number => r.shareBp));
  return (
    <View style={[styles.row, { gap: spacing.sm, paddingTop: spacing.md }]} testID="laporan-bars">
      {props.rows.map((row, i): ReactElement => {
        const color = props.colorOf(i);
        const pct = shareText(row.shareBp, locale);
        const name = locale === 'en' ? row.category.nameEn : row.category.nameId;
        return (
          <View key={row.category.id} style={[styles.column, { gap: spacing.sm }]} accessible accessibilityLabel={t('barLabel', { name, pct })} testID={`laporan-bar-${row.category.code}`}>
            <Text variant="small" weight="600" color="textMuted">
              {pct}
            </Text>
            <View style={{ height: MAX_BAR, justifyContent: 'flex-end' }}>
              <View style={{ width: BAR_WIDTH, height: Math.max(6, Math.round((ratios[i] ?? 0) * MAX_BAR)), backgroundColor: color, borderTopLeftRadius: radius.md, borderTopRightRadius: radius.md, borderBottomLeftRadius: 4, borderBottomRightRadius: 4 }} />
            </View>
            <IconTile icon={categoryIcon(row.category.icon)} background={withAlpha(color, TILE_TINT)} color={lighten(color, ICON_LIGHTEN)} size={30} shape="round" />
          </View>
        );
      })}
    </View>
  );
};

const styles = StyleSheet.create({
  row: { flexDirection: 'row', alignItems: 'flex-end', justifyContent: 'space-around' },
  column: { flex: 1, minWidth: 0, alignItems: 'center' },
});
