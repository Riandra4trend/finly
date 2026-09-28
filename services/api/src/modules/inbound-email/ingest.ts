// Seam to the capture pipeline (capture-core): server-side channels hand
// normalized candidates to ingestCandidates(userId, inputs, { verified }), the
// same intake as POST /v1/captures:batch plus the server's own verification
// verdict. Unverified mail is never auto-confirmed.
import type { CaptureBatchResult, CaptureCandidateInput } from '@finly/validation';
import { ingestCandidates } from '../captures/ingest.ts';

export type IngestResult = CaptureBatchResult['results'][number];
export type IngestFn = (userId: string, inputs: readonly CaptureCandidateInput[], options: { verified?: boolean; autoConfirm?: boolean }) => Promise<IngestResult[]>;

let override: IngestFn | null = null;

/** Tests only: replace the capture pipeline. */
export function setIngestForTest(fn: IngestFn | null): void {
  override = fn;
}

export async function ingest(userId: string, inputs: readonly CaptureCandidateInput[], options: { verified: boolean }): Promise<IngestResult[]> {
  if (inputs.length === 0) return [];
  const fn: IngestFn = override ?? ingestCandidates;
  return fn(userId, inputs, { verified: options.verified, autoConfirm: options.verified });
}
