// Capture intake (F1 items 5-7): validate against the source registry and the
// channel pause state, store the event (raw text encrypted, with retention),
// dedupe across channels into one candidate with several provenance records,
// enrich new candidates, then apply the user's auto-confirm rules.
// Server-side channels (email, imports) call ingestCandidates directly.
import { captureCandidates, captureChannelStates, captureEvents, dedupeGroups } from '@finly/db';
import { newId } from '@finly/domain';
import { captureFingerprint, isSameTransaction } from '@finly/parsers';
import type { CaptureBatchResult, CaptureCandidateInput, CaptureChannel } from '@finly/validation';
import { and, between, eq, ne, sql } from 'drizzle-orm';
import { config, log } from '../../core/context.ts';
import { encryptField } from '../../core/crypto.ts';
import { db, type Tx } from '../../core/db.ts';
import { isUniqueViolation } from '../../core/errors.ts';
import { serializeError } from '../../core/log.ts';
import { emitToUser, invalidate } from '../../core/realtime.ts';
import { suggestSettlementMatch, type SettlementMatch } from '../../core/settlement-match.ts';
import { tryAutoConfirm } from '../review-inbox/service.ts';
import { enrich } from './enrich.ts';
import { CAPTURE_KEYS, demoAllowed, isVerifiedSource, loadSources, type SourceRow } from './lib.ts';

type ResultItem = CaptureBatchResult['results'][number];
type CandidateRow = typeof captureCandidates.$inferSelect;

export interface IngestOptions {
  /**
   * Server-side channels set this after their own checks (for example DKIM
   * for email). Client batches can never mark email verified.
   */
  verified?: boolean;
  /** Default true. */
  autoConfirm?: boolean;
}

/** Channels the user starts by hand: the user is the source of truth. */
const USER_CHANNELS: ReadonlySet<CaptureChannel> = new Set(['paste', 'android_share', 'ios_share', 'web_upload', 'shortcut', 'import']);

function isVerified(channel: CaptureChannel, source: SourceRow | null, sourcePackage: string | null | undefined, override: boolean | undefined): boolean {
  if (override !== undefined) return override;
  if (channel === 'android_notification') {
    if (sourcePackage && source) return isVerifiedSource(source) && source.androidPackages.includes(sourcePackage);
    return Boolean(source?.isDemo && demoAllowed());
  }
  if (channel === 'email') return false;
  return USER_CHANNELS.has(channel);
}

async function pausedChannels(userId: string): Promise<Set<CaptureChannel>> {
  const rows = await db
    .select({ channel: captureChannelStates.channel })
    .from(captureChannelStates)
    .where(and(eq(captureChannelStates.userId, userId), eq(captureChannelStates.paused, true)));
  return new Set(rows.map((r) => r.channel));
}

const rejected = (clientId: string, reason: string): ResultItem => ({ clientId, candidateId: null, status: 'rejected', dedupeGroupId: null, reason });

/** Fills fields a later report adds (an email carries the reference, an update adds the balance). */
async function fillMissing(tx: Tx, primary: CandidateRow, input: CaptureCandidateInput, verified: boolean): Promise<void> {
  const patch: Partial<CandidateRow> = {};
  if (!primary.reference && input.reference) patch.reference = input.reference;
  if (!primary.accountHint && input.accountHint) patch.accountHint = input.accountHint;
  if (!primary.counterpartyName && input.counterpartyName) patch.counterpartyName = input.counterpartyName;
  if (!primary.merchant && input.merchant) patch.merchant = input.merchant;
  if (primary.balanceAfterMinor === null && input.balanceAfterMinor != null) patch.balanceAfterMinor = input.balanceAfterMinor;
  if (primary.feeMinor === null && input.feeMinor != null) patch.feeMinor = input.feeMinor;
  if (!primary.channelType && input.channelType) patch.channelType = input.channelType;
  if (!primary.sourceCode && input.sourceCode) patch.sourceCode = input.sourceCode;
  if (verified && !primary.verified) patch.verified = true;
  if (Object.keys(patch).length) await tx.update(captureCandidates).set(patch).where(eq(captureCandidates.id, primary.id));
}

interface Prepared {
  input: CaptureCandidateInput;
  source: SourceRow | null;
  verified: boolean;
  receivedAt: Date;
  occurredAt: Date;
  fingerprint: string;
}

async function ingestOne(userId: string, p: Prepared, settlement: SettlementMatch | null, candidateId: string): Promise<ResultItem> {
  const { input, source, verified } = p;
  return db.transaction(async (tx) => {
    // Idempotent replay: the same clientId returns the first result.
    const [replay] = await tx
      .select()
      .from(captureCandidates)
      .where(and(eq(captureCandidates.userId, userId), eq(captureCandidates.clientId, input.clientId)))
      .limit(1);
    if (replay) {
      let primaryId = replay.id;
      if (replay.status === 'merged' && replay.dedupeGroupId) {
        const [group] = await tx.select().from(dedupeGroups).where(eq(dedupeGroups.id, replay.dedupeGroupId)).limit(1);
        primaryId = group?.primaryCandidateId ?? replay.id;
      }
      return { clientId: input.clientId, candidateId: primaryId, status: 'duplicate', dedupeGroupId: replay.dedupeGroupId };
    }

    const eventId = newId();
    const retentionDays = config().CAPTURE_RAW_RETENTION_DAYS;
    const keepRaw = Boolean(input.rawText) && retentionDays > 0;
    await tx.insert(captureEvents).values({
      id: eventId,
      userId,
      channel: input.channel,
      sourceCode: source?.code ?? null,
      sourcePackage: input.sourcePackage ?? null,
      clientId: input.clientId,
      receivedAt: p.receivedAt,
      rawEnc: keepRaw && input.rawText ? encryptField(input.rawText, `capture_event:${eventId}`) : null,
      rawExpiresAt: keepRaw ? new Date(Date.now() + retentionDays * 86_400_000) : null,
      parserId: input.parserId ?? null,
      parserVersion: input.parserVersion ?? null,
      status: 'parsed',
    });

    const base = {
      userId,
      captureEventId: eventId,
      clientId: input.clientId,
      channel: input.channel,
      sourceCode: source?.code ?? null,
      direction: input.direction,
      amountMinor: input.amountMinor,
      currency: input.currency,
      occurredAt: p.occurredAt,
      accountHint: input.accountHint ?? null,
      counterpartyName: input.counterpartyName ?? null,
      merchant: input.merchant ?? null,
      channelType: input.channelType ?? null,
      reference: input.reference ?? null,
      balanceAfterMinor: input.balanceAfterMinor ?? null,
      feeMinor: input.feeMinor ?? null,
      confidence: input.confidence ?? {},
      fingerprint: p.fingerprint,
      verified,
    };

    // Dedupe: the closest primary that describes the same money movement.
    const t = p.occurredAt.getTime();
    const near = await tx
      .select()
      .from(captureCandidates)
      .where(
        and(
          eq(captureCandidates.userId, userId),
          eq(captureCandidates.direction, input.direction),
          eq(captureCandidates.amountMinor, input.amountMinor),
          eq(captureCandidates.currency, input.currency),
          ne(captureCandidates.status, 'merged'),
          between(captureCandidates.occurredAt, new Date(t - 15 * 60_000), new Date(t + 15 * 60_000)),
        ),
      );
    const incoming = { ...base, occurredAt: p.occurredAt };
    const match = near
      .filter((c) => isSameTransaction(c, incoming))
      .sort((a, b) => Math.abs(a.occurredAt.getTime() - t) - Math.abs(b.occurredAt.getTime() - t))[0];
    if (match) {
      await tx.insert(captureCandidates).values({ id: candidateId, ...base, status: 'merged', dedupeGroupId: match.dedupeGroupId, journalEntryId: match.journalEntryId });
      if (match.status === 'pending') await fillMissing(tx, match, input, verified);
      else if (verified && !match.verified) await tx.update(captureCandidates).set({ verified: true }).where(eq(captureCandidates.id, match.id));
      return { clientId: input.clientId, candidateId: match.id, status: match.channel === input.channel ? 'duplicate' : 'merged', dedupeGroupId: match.dedupeGroupId };
    }

    const groupId = newId();
    await tx.insert(dedupeGroups).values({ id: groupId, userId, fingerprint: p.fingerprint, primaryCandidateId: candidateId });
    const e = await enrich(tx, { ...base, id: candidateId }, source, settlement);
    await tx.insert(captureCandidates).values({
      id: candidateId,
      ...base,
      merchant: e.merchant ?? base.merchant,
      dedupeGroupId: groupId,
      status: 'pending',
      ledgerAccountId: e.ledgerAccountId,
      accountSource: e.accountSource,
      txType: e.txType,
      transferAccountId: e.transferAccountId,
      pairCandidateId: e.pairCandidateId,
      suggestion: e.suggestion,
      categoryId: e.categoryId,
      predictedCategoryId: e.predictedCategoryId,
      confidence: { ...base.confidence, ...e.confidence },
    });
    if (e.pairCandidateId) {
      // The partner becomes the other half of the same transfer.
      await tx
        .update(captureCandidates)
        .set({
          txType: 'transfer',
          pairCandidateId: candidateId,
          // Keep the partner's own guess when this side has no account yet (undefined = unchanged).
          transferAccountId: e.ledgerAccountId ?? undefined,
          categoryId: null,
          suggestion: { type: 'own_transfer', pairCandidateId: candidateId, confidence: 0.85 },
        })
        .where(eq(captureCandidates.id, e.pairCandidateId));
    }
    return { clientId: input.clientId, candidateId, status: 'created', dedupeGroupId: groupId };
  });
}

/**
 * Ingests a batch for one user. Each item commits on its own; results keep
 * the input order. Rejected items are never persisted.
 */
export async function ingestCandidates(userId: string, inputs: readonly CaptureCandidateInput[], options: IngestOptions = {}): Promise<ResultItem[]> {
  const sources = await loadSources();
  const byPackage = new Map<string, SourceRow>();
  for (const s of sources.values()) if (s.enabled) for (const pkg of s.androidPackages) byPackage.set(pkg, s);
  const paused = await pausedChannels(userId);
  const results: ResultItem[] = [];
  const created: string[] = [];
  const touched = new Map<CaptureChannel, Date>();

  for (const input of inputs) {
    if (paused.has(input.channel)) {
      results.push(rejected(input.clientId, 'channel_paused'));
      continue;
    }
    let source: SourceRow | null = null;
    if (input.sourcePackage) {
      // Only verified packages: anything else is dropped without a trace.
      source = byPackage.get(input.sourcePackage) ?? null;
      if (!source) {
        results.push(rejected(input.clientId, 'package_not_allowed'));
        continue;
      }
    } else if (input.sourceCode) {
      source = sources.get(input.sourceCode) ?? null;
      if (source && !source.enabled) {
        results.push(rejected(input.clientId, 'source_disabled'));
        continue;
      }
    }
    if (input.channel === 'android_notification' && !input.sourcePackage && !(source?.isDemo && demoAllowed())) {
      results.push(rejected(input.clientId, 'package_not_allowed'));
      continue;
    }

    const receivedAt = new Date(input.receivedAt);
    let occurredAt = input.occurredAt ? new Date(input.occurredAt) : receivedAt;
    // A time far in the future is a parsing slip: use the arrival time.
    if (occurredAt.getTime() > Math.max(Date.now(), receivedAt.getTime()) + 10 * 60_000) occurredAt = receivedAt;
    const prepared: Prepared = {
      input,
      source,
      verified: isVerified(input.channel, source, input.sourcePackage, options.verified),
      receivedAt,
      occurredAt,
      fingerprint: captureFingerprint(userId, { ...input, occurredAt }),
    };
    const candidateId = newId();
    const settlement =
      input.direction === 'in'
        ? await suggestSettlementMatch(userId, {
            amountMinor: input.amountMinor,
            currency: input.currency,
            occurredAt: occurredAt.toISOString(),
            counterpartyName: input.counterpartyName ?? null,
            captureCandidateId: candidateId,
          }).catch((error: unknown) => {
            log().warn({ candidateId, err: serializeError(error) }, 'capture_settlement_match_failed');
            return null;
          })
        : null;
    try {
      const result = await ingestOne(userId, prepared, settlement, candidateId);
      results.push(result);
      if (result.status === 'created' && result.candidateId) created.push(result.candidateId);
      touched.set(input.channel, receivedAt);
    } catch (err) {
      // A concurrent upload of the same clientId: report it as a duplicate.
      if (isUniqueViolation(err)) {
        const [row] = await db
          .select({ id: captureCandidates.id, groupId: captureCandidates.dedupeGroupId })
          .from(captureCandidates)
          .where(and(eq(captureCandidates.userId, userId), eq(captureCandidates.clientId, input.clientId)))
          .limit(1);
        results.push({ clientId: input.clientId, candidateId: row?.id ?? null, status: 'duplicate', dedupeGroupId: row?.groupId ?? null });
      } else {
        throw err;
      }
    }
  }

  for (const [channel, at] of touched) {
    await db
      .insert(captureChannelStates)
      .values({ userId, channel, lastEventAt: at })
      .onConflictDoUpdate({
        target: [captureChannelStates.userId, captureChannelStates.channel],
        set: { lastEventAt: sql`greatest(${captureChannelStates.lastEventAt}, excluded.last_event_at)`, updatedAt: new Date() },
      });
  }

  if (options.autoConfirm !== false) {
    for (const id of created) {
      await tryAutoConfirm(userId, id).catch((err: unknown) => log().warn({ candidateId: id, err: serializeError(err) }, 'capture_auto_confirm_failed'));
    }
  }
  if (results.some((r) => r.status !== 'rejected')) {
    for (const id of created) emitToUser(userId, 'capture:created', { candidateId: id });
    invalidate({ userIds: [userId] }, [...CAPTURE_KEYS, ['transactions'], ['accounts'], ['money']]);
  }
  return results;
}
