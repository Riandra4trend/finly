// Route module registry: append one line per module; never reorder others (docs/MVP.md).
import type { FinlyModule } from '../core/module.ts';

export const modules: FinlyModule[] = [
  (await import('./health/index.ts')).default,
  (await import('./auth/index.ts')).default,
  (await import('./me/index.ts')).default,
  (await import('./notifications/index.ts')).default,
  (await import('./files/index.ts')).default,
  (await import('./registry/index.ts')).default,
  (await import('./friends/index.ts')).default,
  (await import('./circles/index.ts')).default,
  (await import('./invites/index.ts')).default,
  (await import('./discovery/index.ts')).default,
  (await import('./categories/index.ts')).default,
  (await import('./transactions/index.ts')).default,
  (await import('./accounts/index.ts')).default,
  (await import('./bills/index.ts')).default,
  (await import('./payment-methods/index.ts')).default,
  (await import('./settlements/index.ts')).default,
  (await import('./pin/index.ts')).default,
  (await import('./devices/index.ts')).default,
  (await import('./security/index.ts')).default,
  (await import('./onboarding/index.ts')).default,
  (await import('./identities/index.ts')).default,
  (await import('./bill-changes/index.ts')).default,
  (await import('./circle-balances/index.ts')).default,
  (await import('./guests/index.ts')).default,
];
