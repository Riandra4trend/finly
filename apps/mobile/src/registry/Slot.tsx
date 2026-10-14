// Renders registry entries: sorted by order, each lazily loaded and isolated
// by an error boundary, so one feature's crash never blanks Beranda or Akun.
import { Component, Suspense, type ComponentType, type ErrorInfo, type LazyExoticComponent, type ReactNode } from 'react';

import { View } from 'react-native';

import { reportError } from '@/lib/log';
import { LOG_EVENT } from '@/lib/logEvent';

class Boundary extends Component<{ id: string; children: ReactNode }, { failed: boolean }> {
  override state = { failed: false };

  static getDerivedStateFromError() {
    return { failed: true };
  }

  override componentDidCatch(error: Error, info: ErrorInfo) {
    // Names only: never log props or data (they can hold financial details).
    reportError(LOG_EVENT.REGISTRY_ENTRY_FAILED, error, { entry: this.props.id, component: info.componentStack?.split('\n')[1]?.trim() });
  }

  override render() {
    return this.state.failed ? null : this.props.children;
  }
}

export function sortByOrder<T extends { order: number; id: string }>(entries: readonly T[]): T[] {
  return [...entries].sort((a, b) => a.order - b.order || a.id.localeCompare(b.id));
}

export function RegistrySlot<P extends object>({
  entries,
  props,
  columns = 1,
  columnOf,
  gap = 16,
}: {
  entries: readonly { id: string; order: number; Component: LazyExoticComponent<ComponentType<P>> }[];
  props?: P;
  /** Wide windows: lay the entries out in this many columns. */
  columns?: number;
  /** The column for an entry (default: round-robin, so the first entries share the top row). */
  columnOf?: (id: string, index: number) => number | undefined;
  /** Space between columns and between entries in a column. */
  gap?: number;
}) {
  const sorted = sortByOrder(entries);
  const rendered = sorted.map(({ id, Component: Entry }) => (
    <Boundary key={id} id={id}>
      <Suspense fallback={<View style={{ minHeight: 48 }} />}>
        <Entry {...(props ?? ({} as P))} />
      </Suspense>
    </Boundary>
  ));
  if (columns <= 1) return <>{rendered}</>;
  const column = (index: number) => {
    const hinted = columnOf?.(sorted[index]?.id ?? '', index);
    return hinted !== undefined && hinted >= 0 && hinted < columns ? hinted : index % columns;
  };
  const stacks = Array.from({ length: columns }, (_, c) => rendered.filter((_, index) => column(index) === c));
  return (
    <View style={{ flexDirection: 'row', alignItems: 'flex-start', gap }}>
      {stacks.map((stack, column) => (
        <View key={column} style={{ flex: 1, minWidth: 0, gap }}>
          {stack}
        </View>
      ))}
    </View>
  );
}
