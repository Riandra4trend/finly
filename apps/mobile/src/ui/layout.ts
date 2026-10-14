import { breakpoints, contentWidths, sideNavWidths } from '@finly/design-tokens';
import { useWindowDimensions, type PressableStateCallbackType } from 'react-native';

export type WindowClass = 'compact' | 'medium' | 'expanded';
export type ContentWidth = keyof typeof contentWidths;

/** The content area (window minus side navigation) from which the tab pages show two columns. */
export const TWO_COLUMN_MIN_CONTENT = 760;

const SIDE_NAV_WIDTH: Readonly<Record<WindowClass, number>> = { compact: 0, medium: sideNavWidths.rail, expanded: sideNavWidths.full };

export const windowClassFor = (width: number): WindowClass => {
  if (width >= breakpoints.expanded) return 'expanded';
  if (width >= breakpoints.medium) return 'medium';
  return 'compact';
};

export interface Layout {
  width: number;
  height: number;
  windowClass: WindowClass;
  /** Phone-sized window: bottom tabs, bottom sheets, one column. */
  compact: boolean;
  /** Width of the side navigation (0 when the bottom tabs are used). */
  sideNavWidth: number;
  /** Two columns fit: from 848 px with the rail and from 1024 px with the labelled side navigation. */
  twoColumns: boolean;
}

export const useLayout = (): Layout => {
  const { width, height } = useWindowDimensions();
  const windowClass = windowClassFor(width);
  const sideNavWidth = SIDE_NAV_WIDTH[windowClass];
  return { width, height, windowClass, compact: windowClass === 'compact', sideNavWidth, twoColumns: width - sideNavWidth >= TWO_COLUMN_MIN_CONTENT };
};

/** React Native Web reports hover in the Pressable state (the native types omit it). */
export const isHovered = (state: PressableStateCallbackType): boolean => (state as PressableStateCallbackType & { hovered?: boolean }).hovered === true;
