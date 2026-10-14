import { useT } from '@finly/i18n/react';
import { LOCATION_SOURCE, type TTransactionLocation } from '@finly/validation';
import type { FC, ReactElement } from 'react';
import { Linking, StyleSheet, View } from 'react-native';

import { Icon, Pill, Text, useTheme } from '@/ui';

import { mapsUrl, type TCoordinates } from './geo';
import { MapPreview } from './MapPreview';

type TLocationBlockProps = { location: TTransactionLocation };

const coordinatesOf = (location: TTransactionLocation): TCoordinates | null =>
  location.latitude !== null && location.longitude !== null ? { latitude: location.latitude, longitude: location.longitude } : null;

export const LocationBlock: FC<TLocationBlockProps> = (props): ReactElement => {
  const { t } = useT('money');
  const { colors, radius, spacing } = useTheme();
  const coordinates = coordinatesOf(props.location);
  const place = props.location.name ?? t('location.title');
  return (
    <View style={{ gap: spacing.md }} testID="tx-detail-location">
      <View style={[styles.row, { gap: spacing.md }]}>
        <View style={[styles.icon, { backgroundColor: colors.surfaceAlt }]}>
          <Icon name="location-outline" size={18} color="textMuted" />
        </View>
        <Text variant="body" style={styles.grow}>
          {t('sheet.location')}
        </Text>
        {coordinates ? <Pill label={t('sheet.openMaps')} icon="open-outline" onPress={(): void => void Linking.openURL(mapsUrl(coordinates))} testID="tx-detail-open-maps" /> : null}
      </View>
      <View style={[styles.place, { backgroundColor: colors.surfaceAlt, borderRadius: radius.lg }]}>
        {coordinates ? <MapPreview coordinates={coordinates} label={t('location.map', { place })} /> : null}
        <View style={{ padding: spacing.md, gap: 2 }}>
          {props.location.name ? (
            <Text variant="body" weight="500">
              {props.location.name}
            </Text>
          ) : null}
          {props.location.address ? (
            <Text variant="caption" color="textMuted">
              {props.location.address}
            </Text>
          ) : null}
          {props.location.source === LOCATION_SOURCE.DEVICE ? (
            <Text variant="small" color="textSubtle">
              {t('location.fromDevice')}
            </Text>
          ) : null}
        </View>
      </View>
    </View>
  );
};

const styles = StyleSheet.create({
  row: { flexDirection: 'row', alignItems: 'center' },
  icon: { width: 36, height: 36, borderRadius: 18, alignItems: 'center', justifyContent: 'center' },
  grow: { flex: 1, minWidth: 0 },
  place: { overflow: 'hidden' },
});
