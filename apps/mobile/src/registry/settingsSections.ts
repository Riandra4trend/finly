// Akun (settings) sections. Each feature stream appends ONE line (never reorder others):
//   { id: 'payment-methods', order: 20, Component: lazy(() => import('@/features/paymentMethods/SettingsSection')) },
// The component is a default export with no props. It usually renders
// <SectionHeader title=… /> and a <Card padded={false}> of <ListItem href=… /> rows.
// The sign-out button renders after all sections.
// Suggested bands: 10–19 profile and security, 20–29 money and payment methods,
// 30–39 capture, 40–49 social and notifications, 90+ shell preferences.
import { lazy, type ComponentType, type LazyExoticComponent } from 'react';

export interface SettingsSection {
  id: string;
  order: number;
  Component: LazyExoticComponent<ComponentType>;
}

export const settingsSections: SettingsSection[] = [
  { id: 'shell.preferences', order: 90, Component: lazy(() => import('@/features/shell/PreferencesSection')) },
  { id: 'social.friends', order: 40, Component: lazy(() => import('@/features/social/SettingsSection')) },
  { id: 'money.settings', order: 20, Component: lazy(() => import('@/features/money/SettingsSection')) },
  { id: 'payment-methods', order: 20, Component: lazy(() => import('@/features/payment-methods/SettingsSection')) },
  { id: 'identity.profile', order: 10, Component: lazy(() => import('@/features/identity/ProfileSettingsSection')) },
  { id: 'identity.security', order: 11, Component: lazy(() => import('@/features/identity/SecuritySettingsSection')) },
  { id: 'capture.settings', order: 30, Component: lazy(() => import('@/features/capture/SettingsSection')) },
  { id: 'capture-setup.settings', order: 31, Component: lazy(() => import('@/features/capture-setup/SettingsSection')) },
  { id: 'shell.shortcuts', order: 5, Component: lazy(() => import('@/features/shell/ShortcutsSection')) },
];
