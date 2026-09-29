// Step-up (recent authentication) for sensitive actions: revealing full
// account numbers, adding or changing payment methods, exports (F9).
//
//   const { withStepUp } = useStepUp();
//   const pm = await withStepUp((stepUpToken) =>
//     api.post('/v1/payment-methods', input, { stepUpToken, idempotencyKey }));
//
// withStepUp asks for the PIN (modal from <StepUpHost />) unless a token from
// POST /v1/auth/step-up is still fresh, sends it as X-Step-Up-Token, and asks
// again once if the API answers 403 step_up_required (or recent_auth_required).
//
// The prompt (StepUpHost) offers biometrics first when they are on for this
// device (POST /v1/auth/step-up { biometricSecret }), and the PIN pad always.
// Tokens live only in memory and are dropped on sign-out.
import { isApiError } from '@finly/api-client';
import { useMemo } from 'react';
import { create } from 'zustand';

/** Thrown when the user closes the PIN prompt. Callers usually ignore it. */
export class StepUpCancelled extends Error {
  constructor() {
    super('Step-up cancelled');
    this.name = 'StepUpCancelled';
  }
}

interface Pending {
  resolve: (token: string) => void;
  reject: (error: Error) => void;
}

interface StepUpState {
  token: string | null;
  expiresAt: number;
  pending: Pending | null;
}

export const useStepUpStore = create<StepUpState>()(() => ({ token: null, expiresAt: 0, pending: null }));

/** Keep a margin so a token does not expire in flight. */
const MARGIN_MS = 30_000;

export function requestStepUp(options: { force?: boolean } = {}): Promise<string> {
  const { token, expiresAt, pending } = useStepUpStore.getState();
  if (!options.force && token && expiresAt - MARGIN_MS > Date.now()) return Promise.resolve(token);
  pending?.reject(new StepUpCancelled());
  return new Promise<string>((resolve, reject) => {
    useStepUpStore.setState({ pending: { resolve, reject } });
  });
}

/** Called by the PIN modal after POST /v1/auth/step-up succeeds. */
export function completeStepUp(token: string, expiresAt: string): void {
  const { pending } = useStepUpStore.getState();
  useStepUpStore.setState({ token, expiresAt: Date.parse(expiresAt) || Date.now() + 5 * 60_000, pending: null });
  pending?.resolve(token);
}

export function cancelStepUp(): void {
  const { pending } = useStepUpStore.getState();
  useStepUpStore.setState({ pending: null });
  pending?.reject(new StepUpCancelled());
}

export function clearStepUp(): void {
  useStepUpStore.setState({ token: null, expiresAt: 0 });
}

export async function withStepUp<T>(action: (stepUpToken: string) => Promise<T>): Promise<T> {
  const token = await requestStepUp();
  try {
    return await action(token);
  } catch (error) {
    if (!isApiError(error, 'step_up_required') && !isApiError(error, 'recent_auth_required')) throw error;
    clearStepUp();
    return action(await requestStepUp({ force: true }));
  }
}

export function useStepUp() {
  return useMemo(() => ({ requestStepUp, withStepUp, clearStepUp }), []);
}
