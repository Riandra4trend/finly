import { useT } from '@finly/i18n/react';
import type { UseQueryResult } from '@tanstack/react-query';
import type { ReactNode } from 'react';
import { ActivityIndicator, View } from 'react-native';

import { errorMessage } from '@/lib/errors';

import { Button } from './Button';
import { Icon, type IconName } from './Icon';
import { Text } from './Text';
import { useTheme } from './theme';

export interface EmptyStateProps {
  title: string;
  body?: string;
  icon?: IconName;
  action?: { label: string; onPress: () => void; testID?: string };
  testID?: string;
}

export function EmptyState({ title, body, icon = 'sparkles-outline', action, testID }: EmptyStateProps) {
  const { colors, spacing } = useTheme();
  return (
    <View style={{ alignItems: 'center', padding: spacing.xl, gap: spacing.md }} testID={testID}>
      <View
        style={{
          width: 64,
          height: 64,
          borderRadius: 32,
          backgroundColor: colors.primarySoft,
          alignItems: 'center',
          justifyContent: 'center',
        }}
      >
        <Icon name={icon} size={30} color="primary" />
      </View>
      <Text variant="subheading" align="center">
        {title}
      </Text>
      {body ? (
        <Text variant="body" color="textMuted" align="center" style={{ maxWidth: 360 }}>
          {body}
        </Text>
      ) : null}
      {action ? <Button label={action.label} onPress={action.onPress} testID={action.testID} /> : null}
    </View>
  );
}

export function LoadingState({ label, testID }: { label?: string; testID?: string }) {
  const { t } = useT();
  const { colors, spacing } = useTheme();
  return (
    <View
      style={{ alignItems: 'center', justifyContent: 'center', padding: spacing.xl, gap: spacing.md }}
      accessibilityRole="progressbar"
      accessibilityLabel={label ?? t('states.loading')}
      testID={testID}
    >
      <ActivityIndicator color={colors.primary} />
      <Text variant="caption" color="textMuted">
        {label ?? t('states.loading')}
      </Text>
    </View>
  );
}

export function ErrorState({ error, onRetry, testID }: { error: unknown; onRetry?: () => void; testID?: string }) {
  const { t } = useT();
  const { spacing } = useTheme();
  return (
    <View style={{ alignItems: 'center', padding: spacing.xl, gap: spacing.md }} testID={testID}>
      <Icon name="cloud-offline-outline" size={32} color="textMuted" />
      <Text variant="body" color="textMuted" align="center" accessibilityRole="alert">
        {errorMessage(error)}
      </Text>
      {onRetry ? <Button label={t('actions.retry')} variant="secondary" onPress={onRetry} /> : null}
    </View>
  );
}

/**
 * Renders a TanStack query's loading and error states, then children(data).
 *   <QueryState query={billsQuery}>{(bills) => <BillList bills={bills} />}</QueryState>
 */
export function QueryState<T>({
  query,
  children,
  empty,
}: {
  query: UseQueryResult<T>;
  children: (data: T) => ReactNode;
  /** Shown instead of children when this returns true. */
  empty?: { when: (data: T) => boolean; render: () => ReactNode };
}) {
  if (query.isPending) return <LoadingState />;
  if (query.isError) return <ErrorState error={query.error} onRetry={() => void query.refetch()} />;
  if (empty?.when(query.data)) return <>{empty.render()}</>;
  return <>{children(query.data)}</>;
}
