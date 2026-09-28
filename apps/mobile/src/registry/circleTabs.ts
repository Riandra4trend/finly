// Tabs on the circle home screen (/circles/<id>). Each feature stream appends
// ONE line (never reorder others):
//   { id: 'bills', order: 10, titleKey: 'bills:circleTab', Component: lazy(() => import('@/features/bills/CircleBillsTab')) },
// The component is a default export receiving { circleId }. `titleKey` is an
// i18n key ("namespace:key"). Lower `order` shows first; the first tab opens by default.
// Suggested bands: 10–19 activity feed, 20–29 bills, 30–39 balances, 40–49 members and settings.
import { lazy, type ComponentType, type LazyExoticComponent } from 'react';

export interface CircleTabProps {
  circleId: string;
}

export interface CircleTab {
  id: string;
  order: number;
  titleKey: string;
  Component: LazyExoticComponent<ComponentType<CircleTabProps>>;
}

export const circleTabs: CircleTab[] = [
  { id: 'social.activity', order: 10, titleKey: 'social:circleTabs.activity', Component: lazy(() => import('@/features/social/ActivityTab')) },
  { id: 'social.members', order: 40, titleKey: 'social:circleTabs.members', Component: lazy(() => import('@/features/social/MembersTab')) },
  { id: 'social.settings', order: 45, titleKey: 'social:circleTabs.settings', Component: lazy(() => import('@/features/social/SettingsTab')) },
  { id: 'bills', order: 20, titleKey: 'bills:circleTab', Component: lazy(() => import('@/features/bills/CircleBillsTab')) },
  { id: 'payment-methods', order: 42, titleKey: 'settlement:circleTab', Component: lazy(() => import('@/features/payment-methods/CirclePaymentMethodsTab')) },
  { id: 'lifecycle.balances', order: 30, titleKey: 'lifecycle:circleTab', Component: lazy(() => import('@/features/lifecycle/CircleBalancesTab')) },
];
