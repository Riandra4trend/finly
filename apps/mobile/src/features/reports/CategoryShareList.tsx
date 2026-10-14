import { useT } from '@finly/i18n/react';
import type { TMonthReportCategory, TReportKind } from '@finly/validation';
import type { FC, ReactElement } from 'react';
import { StyleSheet, View } from 'react-native';

import { categoryIcon } from '@/features/money/format';
import { lighten, withAlpha } from '@/features/money/visuals';
import { Amount, IconTile, Text, useTheme, type ColorName } from '@/ui';

import { CHANGE_TONE, changeText, changeTone, shareText, type TChangeTone } from './format';

type TCategoryShareListProps = { kind: TReportKind; rows: readonly TMonthReportCategory[]; colorOf: (index: number) => string };

const TONE: Readonly<Record<TChangeTone, { fg: ColorName; bg: ColorName }>> = {
  [CHANGE_TONE.GOOD]: { fg: 'positive', bg: 'positiveSoft' },
  [CHANGE_TONE.BAD]: { fg: 'negative', bg: 'negativeSoft' },
  [CHANGE_TONE.NEUTRAL]: { fg: 'textMuted', bg: 'surfaceAlt' },
};

const PERCENT_OF_BP = 100;

const ShareRow: FC<{ row: TMonthReportCategory; kind: TReportKind; color: string }> = (props): ReactElement => {
  const { t, locale } = useT('reports');
  const { colors, radius, spacing } = useTheme();
  const row = props.row;
  const tone = TONE[changeTone(props.kind, row.changePct)];
  const change = row.changePct === null ? t('new') : t('change', { pct: changeText(row.changePct) });
  const name = locale === 'en' ? row.category.nameEn : row.category.nameId;
  return (
    <View style={[styles.card, { backgroundColor: colors.surface, borderColor: colors.border, borderRadius: radius.lg + 4, padding: spacing.md + spacing.xxs, gap: spacing.md }]} testID={`laporan-row-${row.category.code}`}>
      <View style={[styles.top, { gap: spacing.md }]}>
        <IconTile icon={categoryIcon(row.category.icon)} background={withAlpha(props.color, 0.2)} color={lighten(props.color, 0.2)} size={44} />
        <View style={styles.grow}>
          <Text variant="body" weight="500" numberOfLines={1}>
            {name}
          </Text>
          <Text variant="caption" color="textMuted">
            {t('share', { pct: shareText(row.shareBp, locale) })}
          </Text>
        </View>
        <View style={[styles.end, { gap: spacing.xs }]}>
          <Amount value={row.amountMinor} variant="body" weight="500" />
          <View style={[styles.pill, { backgroundColor: colors[tone.bg], borderRadius: radius.pill }]}>
            <Text variant="small" weight="600" color={tone.fg} style={styles.pillText}>
              {change}
            </Text>
          </View>
        </View>
      </View>
      <View style={[styles.track, { backgroundColor: colors.surfaceAlt, borderRadius: radius.pill }]}>
        <View style={{ width: `${Math.max(2, row.shareBp / PERCENT_OF_BP)}%`, height: '100%', backgroundColor: props.color, borderRadius: radius.pill }} />
      </View>
    </View>
  );
};

export const CategoryShareList: FC<TCategoryShareListProps> = (props): ReactElement => {
  const { spacing } = useTheme();
  return (
    <View style={{ gap: spacing.md }} testID="laporan-list">
      {props.rows.map(
        (row, i): ReactElement => (
          <ShareRow key={row.category.id} row={row} kind={props.kind} color={props.colorOf(i)} />
        ),
      )}
    </View>
  );
};

const styles = StyleSheet.create({
  card: { borderWidth: StyleSheet.hairlineWidth },
  top: { flexDirection: 'row', alignItems: 'center' },
  grow: { flex: 1, minWidth: 0, gap: 2 },
  end: { alignItems: 'flex-end' },
  pill: { paddingHorizontal: 8, paddingVertical: 2 },
  pillText: { fontSize: 11, lineHeight: 15 },
  track: { height: 8, overflow: 'hidden' },
});
