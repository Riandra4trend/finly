import { useT } from '@finly/i18n/react';
import { router, type Href } from 'expo-router';
import type { FC, ReactElement } from 'react';
import { Pressable, View, type ViewStyle } from 'react-native';

import { ConnectCaptureCard } from '@/features/capture-setup/ConnectCaptureCard';
import { newTransactionRoute, ROUTES, TRANSACTION_TYPE } from '@/features/shell/routes';
import { Card, IconTile, isHovered, ListItem, Text, useTheme, type ColorName, type IconName } from '@/ui';

type TRecordOptionsProps = {
  /** Called before navigating, so a sheet can close first. */
  onNavigate?: () => void;
};

type TTile = { key: string; icon: IconName; tone: ColorName; soft: ColorName; href: Href };

const TILES: readonly TTile[] = [
  { key: TRANSACTION_TYPE.EXPENSE, icon: 'arrow-up', tone: 'negative', soft: 'negativeSoft', href: newTransactionRoute(TRANSACTION_TYPE.EXPENSE) },
  { key: TRANSACTION_TYPE.INCOME, icon: 'arrow-down', tone: 'positive', soft: 'positiveSoft', href: newTransactionRoute(TRANSACTION_TYPE.INCOME) },
  { key: TRANSACTION_TYPE.TRANSFER, icon: 'swap-horizontal', tone: 'info', soft: 'infoSoft', href: newTransactionRoute(TRANSACTION_TYPE.TRANSFER) },
];

export const RecordOptions: FC<TRecordOptionsProps> = (props): ReactElement => {
  const { t } = useT('record');
  const { colors, radius, spacing } = useTheme();
  const go = (href: Href): (() => void) => (): void => {
    props.onNavigate?.();
    router.push(href);
  };
  return (
    <View style={{ gap: spacing.lg }}>
      <View style={{ flexDirection: 'row', gap: spacing.sm }}>
        {TILES.map(
          (tile): ReactElement => (
            <Pressable
              key={tile.key}
              accessibilityRole="button"
              accessibilityLabel={t(tile.key)}
              onPress={go(tile.href)}
              testID={`record-${tile.key}`}
              style={(state): ViewStyle => ({
                flex: 1,
                minWidth: 0,
                alignItems: 'center',
                gap: spacing.sm,
                paddingVertical: spacing.lg,
                borderRadius: radius.lg,
                borderWidth: 1,
                borderColor: colors.border,
                backgroundColor: state.pressed || isHovered(state) ? colors.surfaceAlt : colors.surface,
              })}
            >
              <IconTile icon={tile.icon} background={colors[tile.soft]} color={colors[tile.tone]} size={44} shape="round" />
              <Text variant="label" weight="600" numberOfLines={1}>
                {t(tile.key)}
              </Text>
            </Pressable>
          ),
        )}
      </View>
      <Card padded={false}>
        <ListItem left="people-outline" title={t('bill')} subtitle={t('billHint')} onPress={go(ROUTES.NEW_BILL)} chevron testID="record-bill" />
        <ListItem left="document-attach-outline" title={t('import')} subtitle={t('importHint')} onPress={go(ROUTES.IMPORTS)} chevron testID="record-import" />
      </Card>
      <ConnectCaptureCard onNavigate={props.onNavigate} />
    </View>
  );
};
