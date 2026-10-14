import { useT } from '@finly/i18n/react';
import { useState, type FC, type ReactElement } from 'react';
import { View } from 'react-native';

import { Button, Text, TextField, useTheme } from '@/ui';

import { DEVICE_LOCATION_SUPPORTED, getDeviceLocation, LOCATION_RESULT } from './deviceLocation';
import { EMPTY_LOCATION, coordinatesInvalid, type TFormLocation } from './formLocation';
import { formatCoordinates, parseCoordinates, STORED_DECIMALS } from './geo';
import { MapPreview } from './MapPreview';

export type TLocationUpdate = (current: TFormLocation | null) => TFormLocation | null;

type TLocationFieldProps = {
  value: TFormLocation | null;
  /** Applied to the latest value, so a field typed while the position loads is kept. */
  onUpdate: (update: TLocationUpdate) => void;
};

export const LocationField: FC<TLocationFieldProps> = (props): ReactElement => {
  const { t } = useT('money');
  const { spacing } = useTheme();
  const [locating, setLocating] = useState(false);
  const [notice, setNotice] = useState<string | null>(DEVICE_LOCATION_SUPPORTED ? null : t('location.unavailable'));
  const value = props.value ?? EMPTY_LOCATION;
  const coordinates = parseCoordinates(value.coordinates);
  const set = (patch: Partial<TFormLocation>): void => props.onUpdate((current): TFormLocation => ({ ...(current ?? EMPTY_LOCATION), ...patch }));

  const locateDevice = async (): Promise<void> => {
    setLocating(true);
    const result = await getDeviceLocation();
    setLocating(false);
    if (result.status === LOCATION_RESULT.OK) {
      setNotice(null);
      set({ coordinates: formatCoordinates(result.coordinates, STORED_DECIMALS), fromDevice: true });
    } else setNotice(result.status === LOCATION_RESULT.DENIED ? t('location.denied') : t('location.unavailable'));
  };

  return (
    <View style={{ gap: spacing.sm }} testID="tx-location">
      <Text variant="label" color="textMuted">
        {t('location.title')}
      </Text>
      {DEVICE_LOCATION_SUPPORTED ? (
        <Button label={locating ? t('location.locating') : t('location.useCurrent')} icon="locate-outline" variant="secondary" loading={locating} onPress={(): void => void locateDevice()} testID="tx-location-device" />
      ) : null}
      {notice ? (
        <Text variant="small" color="textMuted" testID="tx-location-notice">
          {notice}
        </Text>
      ) : null}
      <TextField label={t('location.name')} placeholder={t('location.namePlaceholder')} value={value.name} onChangeText={(name): void => set({ name })} maxLength={80} testID="tx-location-name" />
      <TextField label={t('location.address')} value={value.address} onChangeText={(address): void => set({ address })} maxLength={160} testID="tx-location-address" />
      <TextField
        label={t('location.coordinates')}
        placeholder={t('location.coordinatesPlaceholder')}
        value={value.coordinates}
        onChangeText={(text): void => set({ coordinates: text, fromDevice: false })}
        error={coordinatesInvalid(props.value) ? t('location.coordinatesInvalid') : undefined}
        autoCapitalize="none"
        testID="tx-location-coordinates"
      />
      {coordinates ? <MapPreview coordinates={coordinates} label={t('location.map', { place: value.name || formatCoordinates(coordinates) })} /> : null}
      <Text variant="small" color="textSubtle">
        {t('location.privacy')}
      </Text>
      {props.value ? <Button label={t('location.remove')} icon="close-circle-outline" variant="ghost" onPress={(): void => props.onUpdate((): null => null)} testID="tx-location-remove" /> : null}
    </View>
  );
};
