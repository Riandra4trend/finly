// Typed fetch wrapper for the Finly API: JSON in and out, problem+json errors,
// bearer auth with one shared refresh on 401, Idempotency-Key and step-up
// headers. Feature code calls api.get/post/put/patch/delete with its own types
// (ideally zod-parsed with schemas from @finly/validation).
import { ApiError, NetworkError, toProblem } from './errors.ts';
import { withRequestId } from './failure.ts';

export interface Tokens {
  accessToken: string;
  refreshToken: string;
}

/** Where the client reads and writes tokens. The app backs it with secure storage. */
export interface TokenStore {
  get(): Tokens | null;
  set(tokens: Tokens): void | Promise<void>;
  clear(): void | Promise<void>;
}

export type SignedOutReason = 'expired' | 'full_sign_in_required';

export interface ApiClientOptions {
  baseUrl: string;
  tokens: TokenStore;
  /** Called after tokens were cleared because the session cannot be refreshed. */
  onSignedOut?: (reason: SignedOutReason) => void;
  /** Extra headers on every request, such as Accept-Language. */
  headers?: () => Record<string, string>;
  /**
   * Awaited before an authenticated request reads the tokens, for example
   * until the saved session is restored at app start (a request sent earlier
   * would go out without them and fail with 401).
   */
  ready?: () => Promise<unknown>;
  fetch?: typeof fetch;
}

export type QueryValue = string | number | boolean | null | undefined | readonly (string | number)[];

export interface RequestOptions {
  query?: Record<string, QueryValue>;
  /** JSON-serialisable body, or FormData for multipart uploads. */
  body?: unknown;
  headers?: Record<string, string>;
  /** `true` generates a fresh key; a string reuses the caller's key across retries. */
  idempotencyKey?: string | true;
  /** Token from POST /v1/auth/step-up, sent as X-Step-Up-Token. */
  stepUpToken?: string;
  /** Sent as If-Match for versioned resources. */
  ifMatch?: string | number;
  signal?: AbortSignal;
  /** Set false for public routes (sign-in, guest pages). Default true. */
  auth?: boolean;
  /** 'json' (default), 'text', 'blob' or the raw 'response'. */
  responseType?: 'json' | 'text' | 'blob' | 'response';
}

/** A random RFC 4122 v4 id for Idempotency-Key headers and client ids. */
export function newIdempotencyKey(): string {
  const c = (globalThis as { crypto?: { randomUUID?: () => string; getRandomValues?: <T extends ArrayBufferView>(a: T) => T } }).crypto;
  if (c?.randomUUID) return c.randomUUID();
  const bytes = new Uint8Array(16);
  if (c?.getRandomValues) c.getRandomValues(bytes);
  else for (let i = 0; i < 16; i++) bytes[i] = Math.floor(Math.random() * 256);
  bytes[6] = ((bytes[6] ?? 0) & 0x0f) | 0x40;
  bytes[8] = ((bytes[8] ?? 0) & 0x3f) | 0x80;
  const hex = Array.from(bytes, (b) => b.toString(16).padStart(2, '0')).join('');
  return `${hex.slice(0, 8)}-${hex.slice(8, 12)}-${hex.slice(12, 16)}-${hex.slice(16, 20)}-${hex.slice(20)}`;
}

export function buildQuery(query: Record<string, QueryValue> | undefined): string {
  if (!query) return '';
  const params = new URLSearchParams();
  for (const [key, value] of Object.entries(query)) {
    if (value === undefined || value === null) continue;
    if (Array.isArray(value)) for (const v of value) params.append(key, String(v));
    else params.append(key, String(value));
  }
  const s = params.toString();
  return s ? `?${s}` : '';
}

function isFormData(body: unknown): body is FormData {
  return typeof FormData !== 'undefined' && body instanceof FormData;
}

export function createApiClient(options: ApiClientOptions) {
  const baseUrl = options.baseUrl.replace(/\/+$/, '');
  const doFetch = options.fetch ?? ((input: RequestInfo | URL, init?: RequestInit) => fetch(input, init));
  let refreshing: Promise<boolean> | null = null;

  async function signOut(reason: SignedOutReason) {
    await options.tokens.clear();
    options.onSignedOut?.(reason);
  }

  async function send(method: string, path: string, opts: RequestOptions, idempotencyKey: string | undefined) {
    const headers: Record<string, string> = { Accept: 'application/json, application/problem+json', ...options.headers?.(), ...opts.headers };
    let body: BodyInit | undefined;
    if (opts.body !== undefined) {
      if (isFormData(opts.body)) body = opts.body;
      else {
        headers['Content-Type'] = 'application/json';
        body = JSON.stringify(opts.body);
      }
    }
    if (opts.auth !== false) {
      await options.ready?.();
      const tokens = options.tokens.get();
      if (tokens) headers['Authorization'] = `Bearer ${tokens.accessToken}`;
    }
    if (idempotencyKey) headers['Idempotency-Key'] = idempotencyKey;
    if (opts.stepUpToken) headers['X-Step-Up-Token'] = opts.stepUpToken;
    if (opts.ifMatch !== undefined) headers['If-Match'] = `"${String(opts.ifMatch)}"`;
    const init: RequestInit = { method, headers };
    if (body !== undefined) init.body = body;
    if (opts.signal) init.signal = opts.signal;
    try {
      return await doFetch(`${baseUrl}${path}${buildQuery(opts.query)}`, init);
    } catch (error) {
      throw new NetworkError(error);
    }
  }

  /** One refresh at a time; concurrent 401s wait for the same attempt. */
  function refresh(): Promise<boolean> {
    refreshing ??= (async () => {
      const tokens = options.tokens.get();
      if (!tokens) return false;
      try {
        const res = await send('POST', '/v1/auth/refresh', { body: { refreshToken: tokens.refreshToken }, auth: false }, undefined);
        if (!res.ok) {
          const problem = toProblem(res.status, await readBody(res));
          if (res.status === 401 || res.status === 403) {
            await signOut(problem.code === 'full_sign_in_required' ? 'full_sign_in_required' : 'expired');
          }
          return false;
        }
        await options.tokens.set((await res.json()) as Tokens);
        return true;
      } catch {
        return false;
      } finally {
        refreshing = null;
      }
    })();
    return refreshing;
  }

  async function request<T>(method: string, path: string, opts: RequestOptions = {}): Promise<T> {
    const key = opts.idempotencyKey === true ? newIdempotencyKey() : opts.idempotencyKey;
    let res = await send(method, path, opts, key);
    if (res.status === 401 && opts.auth !== false && options.tokens.get()) {
      const problem = toProblem(401, await readBody(res.clone()));
      if (problem.code === 'full_sign_in_required') {
        await signOut('full_sign_in_required');
      } else if (await refresh()) {
        res = await send(method, path, opts, key);
      }
    }
    if (!res.ok) {
      const retryAfter = Number(res.headers.get('Retry-After'));
      const problem = withRequestId(toProblem(res.status, await readBody(res)), res.headers);
      throw new ApiError(problem, Number.isFinite(retryAfter) && retryAfter > 0 ? retryAfter : undefined);
    }
    switch (opts.responseType ?? 'json') {
      case 'response':
        return res as T;
      case 'text':
        return (await res.text()) as T;
      case 'blob':
        return (await res.blob()) as T;
      default:
        if (res.status === 204) return undefined as T;
        return (await readBody(res)) as T;
    }
  }

  return {
    baseUrl,
    request,
    refresh,
    get: <T>(path: string, opts?: Omit<RequestOptions, 'body'>) => request<T>('GET', path, opts),
    post: <T>(path: string, body?: unknown, opts?: RequestOptions) => request<T>('POST', path, { ...opts, body }),
    put: <T>(path: string, body?: unknown, opts?: RequestOptions) => request<T>('PUT', path, { ...opts, body }),
    patch: <T>(path: string, body?: unknown, opts?: RequestOptions) => request<T>('PATCH', path, { ...opts, body }),
    delete: <T>(path: string, opts?: RequestOptions) => request<T>('DELETE', path, opts),
  };
}

export type ApiClient = ReturnType<typeof createApiClient>;

async function readBody(res: Response): Promise<unknown> {
  const text = await res.text();
  if (!text) return undefined;
  try {
    return JSON.parse(text) as unknown;
  } catch {
    return text;
  }
}
