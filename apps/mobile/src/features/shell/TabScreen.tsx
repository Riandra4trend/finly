import { contentWidths } from '@finly/design-tokens';
import { Stack } from 'expo-router';
import { useState, type FC, type ReactElement, type ReactNode } from 'react';
import { RefreshControl, ScrollView, StyleSheet, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { ApiStatusBanner } from '@/ui/ApiStatusBanner';
import { GradientFill, useLayout, useTheme, type ContentWidth } from '@/ui';

type TTabScreenProps = {
  title: string;
  testID: string;
  /** Header row above the content (title, pills, buttons). */
  header?: ReactNode;
  onRefresh?: () => Promise<unknown>;
  width?: ContentWidth;
  /** Height of the soft gradient at the top (default 320). */
  glow?: number;
  children: ReactNode;
};

const DEFAULT_GLOW = 320;

export const TabScreen: FC<TTabScreenProps> = (props): ReactElement => {
  const { colors, spacing } = useTheme();
  const { compact } = useLayout();
  const insets = useSafeAreaInsets();
  const [refreshing, setRefreshing] = useState(false);
  const gutter = compact ? spacing.lg : spacing.xl;
  const column = { width: '100%', maxWidth: contentWidths[props.width ?? 'form'], alignSelf: 'center' } as const;
  const refresh = (): void => {
    if (!props.onRefresh) return;
    setRefreshing(true);
    void props.onRefresh().finally((): void => setRefreshing(false));
  };
  return (
    <View style={[styles.root, { backgroundColor: colors.background }]} testID={props.testID}>
      <Stack.Screen options={{ title: props.title }} />
      <GradientFill id={`${props.testID}-glow`} from={colors.backgroundTop} to={colors.background} style={{ height: props.glow ?? DEFAULT_GLOW, bottom: undefined }} />
      <ScrollView
        style={styles.root}
        contentContainerStyle={{ paddingTop: insets.top + (compact ? spacing.sm : spacing.lg), paddingBottom: spacing.xxl }}
        keyboardShouldPersistTaps="handled"
        refreshControl={props.onRefresh ? <RefreshControl refreshing={refreshing} tintColor={colors.primary} onRefresh={refresh} /> : undefined}
      >
        <View style={[column, { paddingHorizontal: gutter, gap: spacing.lg }]}>
          {props.header}
          <ApiStatusBanner gutter={0} />
          {props.children}
        </View>
      </ScrollView>
    </View>
  );
};

const styles = StyleSheet.create({
  root: { flex: 1 },
});
