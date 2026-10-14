import { useT } from '@finly/i18n/react';
import type { TMonthReportDay } from '@finly/validation';
import type { FC, ReactElement } from 'react';
import { Pressable, StyleSheet, View, type ViewStyle } from 'react-native';

import { calendarWeeks, dayNumber, DAYS_IN_WEEK } from '@/features/money/month';
import { useDateLabels } from '@/features/money/useDateLabels';
import { Text, useTheme } from '@/ui';

type TMonthCalendarProps = {
  month: string;
  days: readonly TMonthReportDay[];
  today: string;
  selected: string | null;
  onSelect: (day: string | null) => void;
};

const WEEKDAYS = ['mon', 'tue', 'wed', 'thu', 'fri', 'sat', 'sun'] as const;
const CELL = 40;

export const MonthCalendar: FC<TMonthCalendarProps> = (props): ReactElement => {
  const { t } = useT('activity');
  const { colors, radius, spacing } = useTheme();
  const labels = useDateLabels();
  const active = new Set(props.days.filter((d): boolean => d.count > 0).map((d): string => d.day));
  const cell = (day: string | null, i: number): ReactElement => {
    if (!day) return <View key={`empty-${i}`} style={styles.cell} />;
    const isToday = day === props.today;
    const isSelected = day === props.selected;
    const hasActivity = active.has(day);
    const label = [labels.day(day), isToday ? t('today') : null, hasActivity ? t('hasActivity') : null].filter(Boolean).join(', ');
    return (
      <Pressable
        key={day}
        accessibilityRole="button"
        accessibilityLabel={label}
        accessibilityState={{ selected: isSelected }}
        aria-selected={isSelected}
        onPress={(): void => props.onSelect(isSelected ? null : day)}
        testID={`calendar-day-${day}`}
        style={styles.cell}
      >
        {(state): ReactElement => (
          <View
            style={{
              ...styles.dayCircle,
              borderRadius: CELL / 2,
              borderWidth: isToday ? 1.5 : 0,
              borderColor: colors.textSubtle,
              backgroundColor: isSelected ? colors.tabActive : state.pressed ? colors.surfaceAlt : 'transparent',
            } satisfies ViewStyle}
          >
            <Text variant="body" weight={isToday || isSelected ? '700' : '400'} color={isSelected ? 'onTabActive' : 'text'}>
              {dayNumber(day)}
            </Text>
            {hasActivity ? <View style={[styles.dot, { backgroundColor: isSelected ? colors.onTabActive : colors.primary }]} /> : null}
          </View>
        )}
      </Pressable>
    );
  };
  return (
    <View
      accessibilityLabel={t('calendar', { month: labels.month(props.month) })}
      style={[styles.card, { backgroundColor: colors.surface, borderColor: colors.border, borderRadius: radius.xl, padding: spacing.md, gap: spacing.xs }]}
      testID="aktivitas-calendar"
    >
      <View style={styles.week}>
        {WEEKDAYS.map(
          (d): ReactElement => (
            <View key={d} style={styles.cell}>
              <Text variant="small" weight="600" color="textSubtle">
                {t(`weekdays.${d}`).toUpperCase()}
              </Text>
            </View>
          ),
        )}
      </View>
      {calendarWeeks(props.month).map(
        (week, w): ReactElement => (
          <View key={w} style={styles.week}>
            {week.map((day, i): ReactElement => cell(day, w * DAYS_IN_WEEK + i))}
          </View>
        ),
      )}
    </View>
  );
};

const styles = StyleSheet.create({
  card: { borderWidth: StyleSheet.hairlineWidth },
  week: { flexDirection: 'row' },
  cell: { flex: 1, minWidth: 0, height: CELL + 4, alignItems: 'center', justifyContent: 'center' },
  dayCircle: { width: CELL, height: CELL, alignItems: 'center', justifyContent: 'center' },
  dot: { position: 'absolute', bottom: 4, width: 4, height: 4, borderRadius: 2 },
});
