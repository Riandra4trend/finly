import { router, type Href } from 'expo-router';

import type { IconName } from '@/ui';

export type MainTab = 'beranda' | 'dompet' | 'aktivitas' | 'laporan';
export type HiddenTab = 'catat' | 'transaksi' | 'patungan' | 'circle' | 'akun';
export type SocialSection = 'patungan' | 'circle';
export type NavSection = MainTab | SocialSection | 'akun' | 'review' | 'notifications';

export interface NavDestination<T extends string> {
  name: T;
  href: Href;
  icon: IconName;
  iconActive: IconName;
}

export const MAIN_TABS: readonly NavDestination<MainTab>[] = [
  { name: 'beranda', href: '/beranda', icon: 'home-outline', iconActive: 'home' },
  { name: 'dompet', href: '/dompet', icon: 'wallet-outline', iconActive: 'wallet' },
  { name: 'aktivitas', href: '/aktivitas', icon: 'document-text-outline', iconActive: 'document-text' },
  { name: 'laporan', href: '/laporan', icon: 'stats-chart-outline', iconActive: 'stats-chart' },
];

/** Tab routes the bottom bar does not show; their screens and URLs stay as they were. */
export const HIDDEN_TABS: readonly HiddenTab[] = ['catat', 'transaksi', 'patungan', 'circle', 'akun'];

/** Listed in the side navigation and reachable from Beranda and Akun on phones. */
export const SOCIAL_SECTIONS: readonly NavDestination<SocialSection>[] = [
  { name: 'patungan', href: '/patungan', icon: 'receipt-outline', iconActive: 'receipt' },
  { name: 'circle', href: '/circle', icon: 'people-outline', iconActive: 'people' },
];

/** The highlighted section for each route of the tab navigator. */
const SECTION_OF_TAB: Readonly<Record<MainTab | HiddenTab, NavSection>> = {
  beranda: 'beranda',
  dompet: 'dompet',
  aktivitas: 'aktivitas',
  laporan: 'laporan',
  catat: 'beranda',
  transaksi: 'aktivitas',
  patungan: 'patungan',
  circle: 'circle',
  akun: 'akun',
};

/** The section a pushed screen belongs to, by its first route segment. */
const SECTION_BY_SEGMENT: Readonly<Record<string, NavSection>> = {
  accounts: 'dompet',
  imports: 'dompet',
  transactions: 'aktivitas',
  categories: 'laporan',
  bills: 'patungan',
  receipts: 'patungan',
  settle: 'patungan',
  circles: 'circle',
  friends: 'circle',
  'payment-methods': 'akun',
  security: 'akun',
  profile: 'akun',
  capture: 'akun',
  review: 'review',
  notifications: 'notifications',
};

export function sectionOf(segments: readonly string[]): NavSection | null {
  const [first, second] = segments;
  if (first === '(tabs)') return SECTION_OF_TAB[(second ?? 'beranda') as MainTab | HiddenTab] ?? 'beranda';
  return first ? (SECTION_BY_SEGMENT[first] ?? null) : null;
}

/** The bottom bar's highlighted tab for a tab route (none for Patungan, Circle and Akun). */
export const activeMainTab = (routeName: string): MainTab | null => {
  const section = SECTION_OF_TAB[routeName as MainTab | HiddenTab];
  return MAIN_TABS.some((tab): boolean => tab.name === section) ? (section as MainTab) : null;
};

/** Screens shown without the app navigation: sign-in, first run, the lock screen and public links. */
const BARE_SEGMENTS: ReadonlySet<string> = new Set(['(auth)', 'onboarding', 'lock', 'i', 'g', 'dev']);

export function showsAppNavigation(segments: readonly string[]): boolean {
  const first = segments[0];
  return first !== undefined && !BARE_SEGMENTS.has(first);
}

/**
 * Opens a top-level destination from anywhere: screens pushed on top of the
 * tabs are dismissed first, so the side navigation never stacks tab screens.
 */
export function openSection(href: Href): void {
  if (router.canDismiss()) router.dismissTo(href);
  else router.navigate(href);
}
