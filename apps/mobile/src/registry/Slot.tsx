// Renders registry entries: sorted by order, each lazily loaded and isolated
// by an error boundary, so one feature's crash never blanks Beranda or Akun.
import { Component, Suspense, type ComponentType, type ErrorInfo, type LazyExoticComponent, type ReactNode } from 'react';

import { View } from 'react-native';

class Boundary extends Component<{ id: string; children: ReactNode }, { failed: boolean }> {
  override state = { failed: false };

  static getDerivedStateFromError() {
    return { failed: true };
  }

  override componentDidCatch(error: Error, info: ErrorInfo) {
    // Names only: never log props or data (they can hold financial details).
    console.warn(`[registry] ${this.props.id} failed to render: ${error.name}`, info.componentStack?.split('\n')[1]);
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
}: {
  entries: readonly { id: string; order: number; Component: LazyExoticComponent<ComponentType<P>> }[];
  props?: P;
}) {
  return (
    <>
      {sortByOrder(entries).map(({ id, Component: Entry }) => (
        <Boundary key={id} id={id}>
          <Suspense fallback={<View style={{ minHeight: 48 }} />}>
            <Entry {...(props ?? ({} as P))} />
          </Suspense>
        </Boundary>
      ))}
    </>
  );
}
