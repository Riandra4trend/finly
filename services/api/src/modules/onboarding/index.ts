// Resumable first-run flow (F9) and the identity consents.
//   GET/PUT /v1/me/onboarding   step, goals, completed steps, 18+ confirmation
//   GET/POST /v1/consents       terms and the provisional 18+ confirmation (SPEC §11 open)
import { consentRecords, onboardingStates, pinCredentials, users } from '@finly/db';
import {
  ConsentInput,
  ConsentList,
  OnboardingState,
  OnboardingUpdate,
  nextOnboardingStep,
  onboardingSequence,
  TERMS_VERSION,
  type OnboardingGoal,
  type OnboardingStep,
} from '@finly/validation';
import { and, desc, eq, isNull } from 'drizzle-orm';
import { authOf, requireAuth } from '../../core/auth.ts';
import { db, type DbOrTx } from '../../core/db.ts';
import { errors } from '../../core/errors.ts';
import { defineModule } from '../../core/module.ts';

interface StoredData {
  completedSteps?: OnboardingStep[];
}

async function hasConsent(executor: DbOrTx, userId: string, purpose: string): Promise<boolean> {
  const [row] = await executor
    .select({ id: consentRecords.id })
    .from(consentRecords)
    .where(and(eq(consentRecords.userId, userId), eq(consentRecords.purpose, purpose), isNull(consentRecords.withdrawnAt)))
    .limit(1);
  return Boolean(row);
}

async function grantConsent(executor: DbOrTx, userId: string, purpose: string, version: string): Promise<void> {
  const [row] = await executor
    .select({ id: consentRecords.id, version: consentRecords.version })
    .from(consentRecords)
    .where(and(eq(consentRecords.userId, userId), eq(consentRecords.purpose, purpose), isNull(consentRecords.withdrawnAt)))
    .orderBy(desc(consentRecords.grantedAt))
    .limit(1);
  if (row?.version === version) return;
  await executor.insert(consentRecords).values({ userId, purpose, version });
}

async function loadState(executor: DbOrTx, userId: string): Promise<OnboardingState> {
  const [row] = await executor.select().from(onboardingStates).where(eq(onboardingStates.userId, userId)).limit(1);
  const [user] = await executor.select({ onboardingCompleted: users.onboardingCompleted, createdAt: users.createdAt }).from(users).where(eq(users.id, userId)).limit(1);
  const data = (row?.data ?? {}) as StoredData;
  return {
    step: (row?.step as OnboardingStep | undefined) ?? 'language',
    goals: (row?.goals ?? []) as OnboardingGoal[],
    completedSteps: data.completedSteps ?? [],
    ageConfirmed: await hasConsent(executor, userId, 'age_18_plus'),
    completedAt: row?.completedAt?.toISOString() ?? (user?.onboardingCompleted ? user.createdAt.toISOString() : null),
  };
}

/** Steps after the profile step need the 18+ confirmation; the profile and PIN steps need their data. */
async function assertStepAllowed(tx: DbOrTx, userId: string, state: OnboardingState, step: OnboardingStep): Promise<void> {
  const seq = onboardingSequence(state.goals);
  const past = (name: OnboardingStep) => seq.indexOf(step) > seq.indexOf(name);
  if (past('profile') || step === 'done') {
    if (!state.ageConfirmed) throw errors.unprocessable('age_confirmation_required');
    const [user] = await tx.select({ displayName: users.displayName, username: users.username }).from(users).where(eq(users.id, userId)).limit(1);
    if (!user?.displayName || !user.username) throw errors.unprocessable('profile_incomplete');
  }
  if (past('pin') || step === 'done') {
    const [pin] = await tx.select({ userId: pinCredentials.userId }).from(pinCredentials).where(eq(pinCredentials.userId, userId)).limit(1);
    if (!pin) throw errors.unprocessable('pin_required');
  }
}

export default defineModule({
  name: 'onboarding',
  routes(app) {
    app.get('/v1/me/onboarding', { preHandler: requireAuth, schema: { response: { 200: OnboardingState } } }, async (request) =>
      loadState(db, authOf(request).userId),
    );

    app.put('/v1/me/onboarding', { preHandler: requireAuth, schema: { body: OnboardingUpdate, response: { 200: OnboardingState } } }, async (request) => {
      const { userId } = authOf(request);
      const body = request.body;
      return db.transaction(async (tx) => {
        if (body.ageConfirmed) {
          await grantConsent(tx, userId, 'age_18_plus', TERMS_VERSION);
          await grantConsent(tx, userId, 'terms', TERMS_VERSION);
        }
        const current = await loadState(tx, userId);
        const goals = body.goals ? [...new Set(body.goals)] : current.goals;
        const next: OnboardingState = { ...current, goals };
        if (body.completeStep) {
          // Completing a step means entering the next one: the same requirements apply.
          await assertStepAllowed(tx, userId, next, nextOnboardingStep(body.completeStep, next.goals));
          if (!next.completedSteps.includes(body.completeStep)) next.completedSteps = [...next.completedSteps, body.completeStep];
        }
        if (body.step) {
          await assertStepAllowed(tx, userId, next, body.step);
          next.step = body.step;
        }
        const finished = next.step === 'done' || next.completedSteps.includes('done');
        const completedAt = finished ? new Date() : null;
        const values = {
          userId,
          step: next.step,
          goals: next.goals,
          data: { completedSteps: next.completedSteps } satisfies StoredData,
          ...(completedAt && !current.completedAt ? { completedAt } : {}),
        };
        await tx.insert(onboardingStates).values(values).onConflictDoUpdate({ target: onboardingStates.userId, set: values });
        if (finished) await tx.update(users).set({ onboardingCompleted: true }).where(eq(users.id, userId));
        return loadState(tx, userId);
      });
    });

    app.get('/v1/consents', { preHandler: requireAuth, schema: { response: { 200: ConsentList } } }, async (request) => {
      const rows = await db
        .select()
        .from(consentRecords)
        .where(eq(consentRecords.userId, authOf(request).userId))
        .orderBy(desc(consentRecords.grantedAt));
      return {
        items: rows.map((r) => ({
          purpose: r.purpose,
          version: r.version,
          grantedAt: r.grantedAt.toISOString(),
          withdrawnAt: r.withdrawnAt?.toISOString() ?? null,
        })),
      };
    });

    app.post('/v1/consents', { preHandler: requireAuth, schema: { body: ConsentInput, response: { 200: ConsentList } } }, async (request) => {
      const { userId } = authOf(request);
      await grantConsent(db, userId, request.body.purpose, request.body.version);
      const rows = await db.select().from(consentRecords).where(eq(consentRecords.userId, userId)).orderBy(desc(consentRecords.grantedAt));
      return {
        items: rows.map((r) => ({ purpose: r.purpose, version: r.version, grantedAt: r.grantedAt.toISOString(), withdrawnAt: r.withdrawnAt?.toISOString() ?? null })),
      };
    });
  },
});
