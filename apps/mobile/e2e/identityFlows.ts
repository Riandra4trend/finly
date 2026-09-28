// Shared Playwright steps for the identity journeys (F9): the PIN pad and the
// first-run flow. Used by identity.spec.ts and smoke.spec.ts.
import { expect, type Page } from '@playwright/test';

/** Taps the digits on a PinPad whose testID prefix is `prefix` (for example "lock-pin"). */
export async function tapPin(page: Page, prefix: string, pin: string) {
  for (const digit of pin) await page.getByTestId(`${prefix}-key-${digit}`).click();
}

/** A username that is unique per run (lowercase letters and digits). */
export function uniqueUsername(base = 'demo'): string {
  return `${base}${String(Date.now()).slice(-7)}`;
}

/**
 * Walks the whole first-run flow from the language step to Beranda:
 * language → profile (+18+) → PIN twice → goals → the goal-ordered steps.
 */
export async function completeOnboarding(
  page: Page,
  options: { displayName: string; username?: string; pin: string; goals?: ('auto_capture' | 'split_bill')[] },
) {
  const goals = options.goals ?? ['auto_capture', 'split_bill'];

  await expect(page.getByTestId('onboarding-language')).toBeVisible();
  await page.getByTestId('onboarding-lang-id').click();
  await page.getByTestId('onboarding-next').click();

  await expect(page.getByTestId('onboarding-profile')).toBeVisible();
  await page.getByTestId('onboarding-display-name').fill(options.displayName);
  await page.getByTestId('onboarding-username').fill(options.username ?? uniqueUsername());
  await expect(page.getByText(/tersedia$/)).toBeVisible();
  await page.getByTestId('onboarding-age').click();
  await page.getByTestId('onboarding-next').click();

  await expect(page.getByTestId('onboarding-pin')).toBeVisible();
  await tapPin(page, 'onboarding-pin-enter', options.pin);
  await expect(page.getByTestId('onboarding-pin-confirm-dots')).toBeVisible();
  await tapPin(page, 'onboarding-pin-confirm', options.pin);

  await expect(page.getByTestId('onboarding-goals')).toBeVisible();
  for (const goal of goals) await page.getByTestId(`onboarding-goal-${goal}`).click();
  await page.getByTestId('onboarding-next').click();

  // The remaining steps in the order the goals chose; skip through them.
  const order =
    goals.includes('split_bill') && !goals.includes('auto_capture')
      ? ['contacts', 'social', 'notifications', 'accounts', 'capture']
      : ['accounts', 'capture', 'notifications', 'contacts', 'social'];
  for (const [i, step] of order.entries()) {
    await expect(page.getByTestId(`onboarding-${step}`)).toBeVisible();
    // The social step ends the flow when it is last ("Mulai pakai Finly").
    const last = i === order.length - 1;
    await page.getByTestId(last && step === 'social' ? 'onboarding-finish' : 'onboarding-next').click();
  }
}
