// The on-device capture pipeline (F1 steps 1-5): the cached source registry,
// allowlist and pause checks, template parsing with the heuristic fallback,
// and upload through POST /v1/captures:batch with an offline queue.
// Channel streams call captureText() (Android listener events, share and
// paste); the dev "Simulasikan notifikasi" screen runs the same code.
import { DEMO_SOURCES, DEMO_TEMPLATES, isLowConfidence, parseCapture, RegistryRelease, toCandidateInput, type ParseOutcome } from '@finly/parsers';
import type { CaptureBatchResult, CaptureCandidateInputRaw, CaptureChannel } from '@finly/validation';
import { useQuery } from '@tanstack/react-query';
import { create } from 'zustand';

import { api, newIdempotencyKey, NetworkError } from '@/lib/api';
import { useAuthStore } from '@/stores/auth';

import { captureApi, captureKeys, invalidateCapture } from './api';
import { loadCachedRegistry, saveCachedRegistry } from './registryCache';

/** Bundled fallback: DEMO templates only in development builds (real formats need real samples). */
const BUNDLED: RegistryRelease = {
  version: 'bundled',
  generatedAt: '1970-01-01T00:00:00.000Z',
  sources: __DEV__ ? DEMO_SOURCES.map((s) => ({ ...s, androidPackages: [], emailSenderDomains: [], verified: false, isDemo: true, enabled: true })) : [],
  templates: __DEV__ ? [...DEMO_TEMPLATES] : [],
};

let memory: RegistryRelease | null = null;

/** The latest registry: server, else the device cache, else the bundled fallback. */
export async function getCaptureRegistry(): Promise<RegistryRelease> {
  try {
    const release = RegistryRelease.parse(await api.get<unknown>('/v1/registry/current'));
    memory = release;
    void saveCachedRegistry(release);
    return release;
  } catch {
    if (memory) return memory;
    const cached = RegistryRelease.safeParse(await loadCachedRegistry());
    memory = cached.success ? cached.data : BUNDLED;
    return memory;
  }
}

export function useCaptureRegistry() {
  return useQuery({ queryKey: captureKeys.registry, queryFn: getCaptureRegistry, staleTime: 6 * 3_600_000 });
}

export interface CapturedText {
  text: string;
  title?: string | null;
  channel: CaptureChannel;
  /** Android package that posted the notification. */
  packageName?: string | null;
  /** Registry source code when the channel knows it (share sheet, simulator). */
  sourceCode?: string | null;
  receivedAt?: string;
  timeZone?: string | null;
}

export type Prepared = { outcome: ParseOutcome | { status: 'dropped'; reason: 'channel_paused' }; candidate: CaptureCandidateInputRaw | null };

/**
 * Parses one captured text. Drops paused channels and packages outside the
 * allowlist in memory; keeps the raw text only for low-confidence results
 * (the Review Inbox shows it for checking; the server encrypts it with retention).
 */
export function prepareCapture(input: CapturedText, registry: RegistryRelease, paused: ReadonlySet<CaptureChannel> = new Set()): Prepared {
  if (paused.has(input.channel)) return { outcome: { status: 'dropped', reason: 'channel_paused' }, candidate: null };
  const receivedAt = input.receivedAt ?? new Date().toISOString();
  const outcome = parseCapture({ ...input, receivedAt }, registry);
  if (outcome.status !== 'parsed') return { outcome, candidate: null };
  const candidate = toCandidateInput(outcome.parsed, {
    clientId: newIdempotencyKey(),
    channel: input.channel,
    receivedAt,
    sourceCode: outcome.source?.code ?? input.sourceCode ?? null,
    sourcePackage: input.channel === 'android_notification' ? (input.packageName ?? null) : null,
    rawText: isLowConfidence(outcome.parsed) ? input.text : null,
  });
  return { outcome, candidate };
}

/**
 * The quick-fill form for an unknown format (F1 item 4): the user typed the
 * amount and direction; the raw text goes along for checking (encrypted, with retention).
 */
export function quickFillCandidate(input: CapturedText, fields: { amountMinor: number; direction: 'in' | 'out' }, sourceCode?: string | null): CaptureCandidateInputRaw {
  return {
    clientId: newIdempotencyKey(),
    channel: input.channel,
    sourceCode: sourceCode ?? input.sourceCode ?? null,
    sourcePackage: input.channel === 'android_notification' ? (input.packageName ?? null) : null,
    receivedAt: input.receivedAt ?? new Date().toISOString(),
    direction: fields.direction,
    amountMinor: fields.amountMinor,
    currency: 'IDR',
    confidence: { amount: 1, direction: 1, overall: 1 },
    parserId: 'quick_fill',
    parserVersion: '1',
    rawText: input.text.slice(0, 4000),
  };
}

// ---------------------------------------------------------------------------
// Upload with an offline queue (structured candidates only; memory + retry)
// ---------------------------------------------------------------------------

interface QueueState {
  items: { key: string; candidates: CaptureCandidateInputRaw[] }[];
}

/** Batches that failed with a network error; retried by flushCaptureQueue(). Cleared by "Hapus data mentah" and sign-out. */
export const useCaptureQueue = create<QueueState>()(() => ({ items: [] }));

export function clearCaptureQueue(): void {
  useCaptureQueue.setState({ items: [] });
}

// Queued candidates belong to the signed-in user: drop them at sign-out.
useAuthStore.subscribe((state, previous) => {
  if (previous.status === 'signedIn' && state.status !== 'signedIn') {
    clearCaptureQueue();
    memory = null;
  }
});

/** Uploads candidates; a network error queues them (same Idempotency-Key on retry). */
export async function submitCandidates(candidates: CaptureCandidateInputRaw[]): Promise<CaptureBatchResult['results'] | 'queued'> {
  if (candidates.length === 0) return [];
  const key = newIdempotencyKey();
  try {
    const result = await captureApi.batch(candidates, key);
    void invalidateCapture();
    return result.results;
  } catch (error) {
    if (error instanceof NetworkError) {
      useCaptureQueue.setState((s) => ({ items: [...s.items, { key, candidates }].slice(-50) }));
      return 'queued';
    }
    throw error;
  }
}

export async function flushCaptureQueue(): Promise<void> {
  const items = useCaptureQueue.getState().items;
  for (const item of items) {
    try {
      await captureApi.batch(item.candidates, item.key);
      useCaptureQueue.setState((s) => ({ items: s.items.filter((i) => i.key !== item.key) }));
    } catch (error) {
      if (error instanceof NetworkError) return;
      // Rejected by the server (validation): drop it, it would never succeed.
      useCaptureQueue.setState((s) => ({ items: s.items.filter((i) => i.key !== item.key) }));
    }
  }
  void invalidateCapture();
}

/** One call for channel code: parse with the cached registry and upload. */
export async function captureText(input: CapturedText, paused?: ReadonlySet<CaptureChannel>): Promise<{ prepared: Prepared; results: CaptureBatchResult['results'] | 'queued' | null }> {
  const registry = await getCaptureRegistry();
  const prepared = prepareCapture(input, registry, paused);
  if (!prepared.candidate) return { prepared, results: null };
  return { prepared, results: await submitCandidates([prepared.candidate]) };
}
