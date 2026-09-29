// Beranda widgets. Each feature stream appends ONE line (never reorder others):
//   { id: 'money.summary', order: 10, Component: lazy(() => import('@/features/money/HomeSummaryWidget')) },
// The component is a default export with no props; it renders its own <Card>.
// Lower `order` renders first. Suggested bands: 10–19 money, 20–29 review inbox
// and capture, 30–39 bills and settlement, 40–49 social.
import { lazy, type ComponentType, type LazyExoticComponent } from 'react';

export interface HomeWidget {
  id: string;
  order: number;
  Component: LazyExoticComponent<ComponentType>;
}

export const homeWidgets: HomeWidget[] = [
  { id: 'shell.welcome', order: 100, Component: lazy(() => import('@/features/shell/WelcomeWidget')) },
  { id: 'social.inbox', order: 40, Component: lazy(() => import('@/features/social/HomeWidget')) },
  { id: 'money.balances', order: 10, Component: lazy(() => import('@/features/money/HomeBalancesWidget')) },
  { id: 'money.month', order: 11, Component: lazy(() => import('@/features/money/HomeMonthWidget')) },
  { id: 'bills.debts', order: 30, Component: lazy(() => import('@/features/bills/HomeDebtsWidget')) },
  { id: 'settlement.matches', order: 31, Component: lazy(() => import('@/features/settlement/MatchWidget')) },
  { id: 'receipts.queue', order: 21, Component: lazy(() => import('@/features/receipts/QueueWidget')) },
  { id: 'capture.review', order: 20, Component: lazy(() => import('@/features/capture/HomeReviewWidget')) },
  { id: 'capture.health', order: 21, Component: lazy(() => import('@/features/capture/HomeHealthWidget')) },
  { id: 'capture-setup.home', order: 22, Component: lazy(() => import('@/features/capture-setup/HomeWidget')) },
];
