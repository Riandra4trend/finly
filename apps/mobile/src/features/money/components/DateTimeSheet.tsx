// Date and time picker without native modules: quick days, a day stepper and
// hour/minute fields, in the user's timezone.
import { useT } from '@finly/i18n/react';
import { useState } from 'react';
import { View } from 'react-native';

import { useAuthStore } from '@/stores/auth';
import { Button, IconButton, Sheet, Text, TextField, useTheme } from '@/ui';

import { addDays, formatDayHeader, fromLocal, localDayKey, localParts } from '../format';
import { Chip } from './Visuals';

export function DateTimeSheet({ visible, value, onClose, onDone }: { visible: boolean; value: string; onClose: () => void; onDone: (iso: string) => void }) {
  const { t, locale } = useT('money');
  const { spacing } = useTheme();
  const tz = useAuthStore((s) => s.user?.timezone);
  const parts = localParts(value, tz);
  const [day, setDay] = useState(localDayKey(value, tz));
  const [hour, setHour] = useState(String(parts.hour).padStart(2, '0'));
  const [minute, setMinute] = useState(String(parts.minute).padStart(2, '0'));
  const [seen, setSeen] = useState(value);
  if (seen !== value) {
    // Follow a new value when reopened.
    setSeen(value);
    const p = localParts(value, tz);
    setDay(localDayKey(value, tz));
    setHour(String(p.hour).padStart(2, '0'));
    setMinute(String(p.minute).padStart(2, '0'));
  }
  const today = localDayKey(new Date(), tz);
  const h = Math.min(23, Math.max(0, Number(hour) || 0));
  const m = Math.min(59, Math.max(0, Number(minute) || 0));

  const done = () => {
    const [y, mo, d] = day.split('-').map(Number);
    onDone(fromLocal(y ?? 1970, mo ?? 1, d ?? 1, h, m, tz).toISOString());
    onClose();
  };

  return (
    <Sheet
      visible={visible}
      onClose={onClose}
      title={t('date.title')}
      testID="date-sheet"
      footer={<Button label={t('date.done')} onPress={done} fullWidth testID="date-done" />}
    >
      <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: spacing.sm }}>
        <Chip label={t('date.today')} selected={day === today} onPress={() => setDay(today)} />
        <Chip label={t('date.yesterday')} selected={day === addDays(today, -1)} onPress={() => setDay(addDays(today, -1))} />
        <Chip label={t('date.twoDaysAgo')} selected={day === addDays(today, -2)} onPress={() => setDay(addDays(today, -2))} />
      </View>
      <View style={{ flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between' }}>
        <IconButton icon="chevron-back" accessibilityLabel={t('date.prevDay')} onPress={() => setDay(addDays(day, -1))} />
        <Text variant="subheading" accessibilityLiveRegion="polite">
          {formatDayHeader(day, tz, locale, { today: t('date.today'), yesterday: t('date.yesterday') })}
        </Text>
        <IconButton icon="chevron-forward" accessibilityLabel={t('date.nextDay')} onPress={() => setDay(addDays(day, 1))} />
      </View>
      <View style={{ flexDirection: 'row', gap: spacing.md }}>
        <View style={{ flex: 1 }}>
          <TextField label={t('date.hour')} value={hour} onChangeText={(v) => setHour(v.replace(/\D/g, '').slice(0, 2))} keyboardType="number-pad" maxLength={2} testID="date-hour" />
        </View>
        <View style={{ flex: 1 }}>
          <TextField label={t('date.minute')} value={minute} onChangeText={(v) => setMinute(v.replace(/\D/g, '').slice(0, 2))} keyboardType="number-pad" maxLength={2} testID="date-minute" />
        </View>
      </View>
    </Sheet>
  );
}
