import { useT } from '@finly/i18n/react';
import { useState, type FC, type ReactElement } from 'react';

import { Icon, ListItem, Pill, Sheet } from '@/ui';

import { recentMonths } from '../month';
import { setSelectedMonth, useCurrentMonth, useSelectedMonth } from '../selectedMonth';
import { useDateLabels } from '../useDateLabels';

type TMonthSelectProps = { testID: string };

export const MonthSelect: FC<TMonthSelectProps> = (props): ReactElement => {
  const { t } = useT('money');
  const current = useCurrentMonth();
  const month = useSelectedMonth();
  const labels = useDateLabels();
  const [open, setOpen] = useState(false);
  const label = labels.month(month);
  const choose = (key: string): void => {
    setSelectedMonth(key === current ? null : key);
    setOpen(false);
  };
  return (
    <>
      <Pill label={label} chevron="down" onPress={(): void => setOpen(true)} accessibilityLabel={t('home:month', { month: label })} testID={props.testID} />
      <Sheet visible={open} onClose={(): void => setOpen(false)} title={t('monthPicker.title')} testID="month-picker">
        {recentMonths(current).map(
          (key): ReactElement => (
            <ListItem
              key={key}
              title={labels.month(key)}
              subtitle={key === current ? t('monthPicker.current') : undefined}
              right={key === month ? <Icon name="checkmark" size={20} color="primary" /> : undefined}
              onPress={(): void => choose(key)}
              testID={`month-option-${key}`}
            />
          ),
        )}
      </Sheet>
    </>
  );
};
