import { useT } from '@finly/i18n/react';
import { REPORT_KIND, type TReportKind } from '@finly/validation';
import { useState, type FC, type ReactElement } from 'react';
import { Pressable, StyleSheet, View, type ViewStyle } from 'react-native';

import { Icon, ListItem, Pill, Sheet, useTheme, type IconName } from '@/ui';

export const CHART = {
  BAR: 'bar',
  DONUT: 'donut',
} as const;

export type TChart = (typeof CHART)[keyof typeof CHART];

type TReportControlsProps = {
  kind: TReportKind;
  chart: TChart;
  onKind: (kind: TReportKind) => void;
  onChart: (chart: TChart) => void;
};

const CHART_ICON: Readonly<Record<TChart, IconName>> = { bar: 'stats-chart', donut: 'pie-chart' };
const BUTTON = 38;

export const ReportControls: FC<TReportControlsProps> = (props): ReactElement => {
  const { t } = useT('reports');
  const { colors, radius } = useTheme();
  const [picking, setPicking] = useState(false);
  return (
    <View style={styles.row}>
      <Pill label={t(`kind.${props.kind}`)} chevron="down" accessibilityLabel={`${t('chooseKind')}: ${t(`kind.${props.kind}`)}`} onPress={(): void => setPicking(true)} testID="laporan-kind" />
      <View accessibilityRole="radiogroup" accessibilityLabel={t('chart.label')} style={[styles.toggle, { backgroundColor: colors.surface, borderColor: colors.border, borderRadius: radius.pill }]}>
        {Object.values(CHART).map((chart): ReactElement => {
          const selected = chart === props.chart;
          return (
            <Pressable
              key={chart}
              accessibilityRole="radio"
              accessibilityLabel={t(`chart.${chart}`)}
              accessibilityState={{ checked: selected }}
              aria-checked={selected}
              onPress={(): void => props.onChart(chart)}
              testID={`laporan-chart-${chart}`}
              style={(): ViewStyle => ({ ...styles.button, borderRadius: BUTTON / 2, backgroundColor: selected ? colors.primary : 'transparent' })}
            >
              <Icon name={CHART_ICON[chart]} size={18} color={selected ? 'onPrimary' : 'textMuted'} />
            </Pressable>
          );
        })}
      </View>
      <Sheet visible={picking} onClose={(): void => setPicking(false)} title={t('chooseKind')} testID="laporan-kind-sheet">
        {Object.values(REPORT_KIND).map(
          (kind): ReactElement => (
            <ListItem
              key={kind}
              title={t(`kind.${kind}`)}
              right={kind === props.kind ? <Icon name="checkmark" size={20} color="primary" /> : undefined}
              onPress={(): void => {
                props.onKind(kind);
                setPicking(false);
              }}
              testID={`laporan-kind-${kind}`}
            />
          ),
        )}
      </Sheet>
    </View>
  );
};

const styles = StyleSheet.create({
  row: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between' },
  toggle: { flexDirection: 'row', padding: 3, gap: 2, borderWidth: StyleSheet.hairlineWidth },
  button: { width: BUTTON, height: BUTTON, alignItems: 'center', justifyContent: 'center' },
});
