// Toasts: call toast.success('Tersimpan') from anywhere (components, mutation
// callbacks, plain functions). <ToastHost /> is mounted once in the root layout.
import { useEffect } from 'react';
import { Pressable, StyleSheet, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { create } from 'zustand';

import { Icon, type IconName } from './Icon';
import { Text } from './Text';
import { useTheme, type ColorName } from './theme';

export type ToastTone = 'info' | 'success' | 'error';

interface ToastItem {
  id: number;
  message: string;
  tone: ToastTone;
  action?: { label: string; onPress: () => void };
  durationMs: number;
}

interface ToastState {
  items: ToastItem[];
  push(item: Omit<ToastItem, 'id'>): number;
  dismiss(id: number): void;
}

let nextId = 1;

const useToastStore = create<ToastState>()((set) => ({
  items: [],
  push(item) {
    const id = nextId++;
    set((s) => ({ items: [...s.items.slice(-2), { ...item, id }] }));
    return id;
  },
  dismiss(id) {
    set((s) => ({ items: s.items.filter((i) => i.id !== id) }));
  },
}));

export interface ToastOptions {
  tone?: ToastTone;
  /** For example { label: 'Urungkan', onPress: undo } (F10 delete undo). */
  action?: { label: string; onPress: () => void };
  durationMs?: number;
}

export const toast = {
  show(message: string, options: ToastOptions = {}) {
    return useToastStore.getState().push({
      message,
      tone: options.tone ?? 'info',
      durationMs: options.durationMs ?? (options.action ? 5000 : 3000),
      ...(options.action ? { action: options.action } : {}),
    });
  },
  success(message: string, options?: Omit<ToastOptions, 'tone'>) {
    return toast.show(message, { ...options, tone: 'success' });
  },
  error(message: string, options?: Omit<ToastOptions, 'tone'>) {
    return toast.show(message, { ...options, tone: 'error' });
  },
  dismiss(id: number) {
    useToastStore.getState().dismiss(id);
  },
};

const ICONS: Record<ToastTone, { icon: IconName; color: ColorName }> = {
  info: { icon: 'information-circle', color: 'info' },
  success: { icon: 'checkmark-circle', color: 'positive' },
  error: { icon: 'alert-circle', color: 'negative' },
};

function ToastView({ item }: { item: ToastItem }) {
  const { colors, radius, spacing } = useTheme();
  useEffect(() => {
    const timer = setTimeout(() => toast.dismiss(item.id), item.durationMs);
    return () => clearTimeout(timer);
  }, [item.id, item.durationMs]);
  const { icon, color } = ICONS[item.tone];
  return (
    <View
      accessibilityRole="alert"
      accessibilityLiveRegion="polite"
      testID="toast"
      style={[
        styles.toast,
        { backgroundColor: colors.text, borderRadius: radius.md, paddingHorizontal: spacing.lg, gap: spacing.sm },
      ]}
    >
      <Icon name={icon} size={20} color={color} />
      <Text variant="caption" style={{ flex: 1, color: colors.background }}>
        {item.message}
      </Text>
      {item.action ? (
        <Pressable
          accessibilityRole="button"
          onPress={() => {
            item.action?.onPress();
            toast.dismiss(item.id);
          }}
          hitSlop={8}
        >
          <Text variant="label" weight="700" style={{ color: colors.background }}>
            {item.action.label}
          </Text>
        </Pressable>
      ) : null}
    </View>
  );
}

export function ToastHost() {
  const items = useToastStore((s) => s.items);
  const insets = useSafeAreaInsets();
  if (items.length === 0) return null;
  return (
    <View pointerEvents="box-none" style={[styles.host, { bottom: insets.bottom + 72 }]}>
      {items.map((item) => (
        <ToastView key={item.id} item={item} />
      ))}
    </View>
  );
}

const styles = StyleSheet.create({
  host: {
    position: 'absolute',
    left: 16,
    right: 16,
    alignItems: 'center',
    gap: 8,
  },
  toast: {
    width: '100%',
    maxWidth: 520,
    minHeight: 48,
    flexDirection: 'row',
    alignItems: 'center',
    paddingVertical: 10,
    shadowColor: '#000',
    shadowOpacity: 0.2,
    shadowRadius: 12,
    shadowOffset: { width: 0, height: 4 },
    elevation: 6,
  },
});
