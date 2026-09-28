// Seam to the capture pipeline (capture-core stream): server-side channels
// hand normalized candidates to ingestCandidates(userId, inputs, { verified })
// in services/api/src/modules/captures/ingest.ts, the same intake as
// POST /v1/captures:batch plus the server's own verification verdict.
// The module is loaded lazily so this stream builds and runs on its own; when
// the capture pipeline is missing, candidates are reported as rejected with
// reason "capture_pipeline_unavailable" and the email stays retryable.
import type { CaptureBatchResult, CaptureCandidateInput } from '@finly/validation';
import { log } from '../../core/context.ts';

export type IngestResult = CaptureBatchResult['results'][number];
export type IngestFn = (userId: string, inputs: readonly CaptureCandidateInput[], options: { verified?: boolean; autoConfirm?: boolean }) => Promise<IngestResult[]>;

let override: IngestFn | null = null;
let loaded: IngestFn | null | undefined;

/** Tests only: replace the capture pipeline. */
export function setIngestForTest(fn: IngestFn | null): void {
  override = fn;
}

async function pipeline(): Promise<IngestFn | null> {
  if (override) return override;
  if (loaded !== undefined) return loaded;
  try {
    // A variable specifier keeps the type checker from requiring the module.
    const specifier = '../captures/ingest.ts';
    const mod = (await import(specifier)) as { ingestCandidates?: IngestFn };
    loaded = typeof mod.ingestCandidates === 'function' ? mod.ingestCandidates : null;
  } catch {
    loaded = null;
  }
  if (!loaded) log().warn({ code: 'capture_pipeline_unavailable' }, 'capture pipeline module not found');
  return loaded;
}

export async function ingest(userId: string, inputs: readonly CaptureCandidateInput[], options: { verified: boolean }): Promise<IngestResult[]> {
  if (inputs.length === 0) return [];
  const fn = await pipeline();
  if (!fn) return inputs.map((c) => ({ clientId: c.clientId, candidateId: null, status: 'rejected' as const, dedupeGroupId: null, reason: 'capture_pipeline_unavailable' }));
  // Unverified mail is never auto-confirmed (SPEC F1 email forwarding).
  return fn(userId, inputs, { verified: options.verified, autoConfirm: options.verified });
}
