// Shared helpers for the end-to-end journeys (real API + Expo web).
//
// OTP limits (30 per IP per hour, 10 per destination per day, resend backoff
// 30 s / 60 s / 5 min) would stop a full run, so:
// - every seeded DEMO user signs in by OTP at most once per run; the session is
//   cached in test-results/journey-sessions.json and reused by later journeys;
// - the browser owns the refresh token while a page is open (closeAs() saves the
//   rotated pair back), so the cache never presents a rotated refresh token;
// - OTP requests carry a unique X-Forwarded-For (the API trusts the proxy header
//   in development), so the per-IP limit is not shared between journeys.
import { expect, test, type APIRequestContext, type Browser, type BrowserContextOptions, type Page } from '@playwright/test';
import { existsSync, mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import { dirname, join } from 'node:path';

import { tapPin } from '../identityFlows';
import { API_URL } from '../mockApi';

export const PIN = '123456';
/** The new user's PIN (123456 is refused as too easy for a new PIN; seeded users keep it). */
export const RINA_PIN = '482915';
export const pinFor = (key: string) => (key === 'rina' ? RINA_PIN : PIN);
export const DEMO = {
  andi: { phone: '081100000001', username: 'andi', name: 'Andi' },
  budi: { phone: '081100000002', username: 'budi', name: 'Budi' },
  citra: { phone: '081100000003', username: 'citra', name: 'Citra' },
  dewi: { phone: '081100000004', username: 'dewi', name: 'Dewi' },
} as const;
export type DemoKey = keyof typeof DEMO;

export interface Session {
  accessToken: string;
  refreshToken: string;
  user: { id: string; displayName: string | null; username?: string | null; [key: string]: unknown };
  /** Phone used to sign in again when the cached session is gone. */
  destination?: string;
}

const CACHE = join(__dirname, '..', '..', 'test-results', 'journey-sessions.json');

function readCache(): Record<string, Session> {
  try {
    return JSON.parse(readFileSync(CACHE, 'utf8')) as Record<string, Session>;
  } catch {
    return {};
  }
}

export function saveSession(key: string, session: Session) {
  const all = readCache();
  all[key] = session;
  if (!existsSync(dirname(CACHE))) mkdirSync(dirname(CACHE), { recursive: true });
  writeFileSync(CACHE, JSON.stringify(all, null, 2));
}

export function cachedSession(key: string): Session | undefined {
  return readCache()[key];
}

function fakeIp(): string {
  const n = () => 1 + Math.floor(Math.random() * 250);
  return `10.${n()}.${n()}.${n()}`;
}

/** Signs in by OTP through the API (dev provider returns the code). Waits out a resend backoff once. */
export async function otpSignIn(request: APIRequestContext, destination: string, channel: 'phone' | 'email' = 'phone'): Promise<Session> {
  const installationId = `e2e-journeys-${destination}`;
  const headers = { 'x-forwarded-for': fakeIp(), 'x-installation-id': installationId };
  let r = await request.post(`${API_URL}/v1/auth/otp/request`, { headers, data: { channel, destination } });
  if (r.status() === 429) {
    const wait = Number(r.headers()['retry-after'] ?? '31');
    expect(wait, `OTP limit for ${destination}: ${await r.text()}`).toBeLessThanOrEqual(310);
    await new Promise((res) => setTimeout(res, (wait + 1) * 1000));
    r = await request.post(`${API_URL}/v1/auth/otp/request`, { headers: { ...headers, 'x-forwarded-for': fakeIp() }, data: { channel, destination } });
  }
  expect(r.ok(), `otp/request ${destination}: ${r.status()} ${await r.text()}`).toBeTruthy();
  const { requestId, devCode } = (await r.json()) as { requestId: string; devCode: string };
  const v = await request.post(`${API_URL}/v1/auth/otp/verify`, {
    headers,
    data: { requestId, code: devCode, device: { installationId, platform: 'web', name: 'Playwright journeys' } },
  });
  expect(v.ok(), `otp/verify ${destination}: ${v.status()} ${await v.text()}`).toBeTruthy();
  return (await v.json()) as Session;
}

/**
 * A fresh session for a user: the cached refresh token is rotated (so the
 * returned pair is the only valid one), or the user signs in again by OTP.
 * Call it before opening a page for the same user, never while one is open
 * (use sessionOf(page) then).
 */
export async function session(request: APIRequestContext, key: string, destination?: string): Promise<Session> {
  const cached = cachedSession(key);
  if (cached) {
    const r = await request.post(`${API_URL}/v1/auth/refresh`, { data: { refreshToken: cached.refreshToken } });
    if (r.ok()) {
      const tokens = (await r.json()) as { accessToken: string; refreshToken: string };
      const next = { ...cached, ...tokens };
      saveSession(key, next);
      return next;
    }
  }
  const dest = destination ?? cached?.destination ?? (DEMO as Record<string, { phone: string }>)[key]?.phone;
  expect(dest, `no destination for ${key}`).toBeTruthy();
  const fresh: Session = { ...(await otpSignIn(request, dest!)), destination: dest! };
  saveSession(key, fresh);
  return fresh;
}

export interface ApiResult<T> {
  status: number;
  json: T;
}

/** Calls the API as `s`. */
export async function call<T = Record<string, unknown>>(
  request: APIRequestContext,
  s: Session | null,
  method: string,
  path: string,
  body?: unknown,
  extraHeaders: Record<string, string> = {},
): Promise<ApiResult<T>> {
  const res = await request.fetch(`${API_URL}${path}`, {
    method,
    headers: {
      ...(s ? { authorization: `Bearer ${s.accessToken}` } : {}),
      ...(body === undefined ? {} : { 'content-type': 'application/json' }),
      ...extraHeaders,
    },
    ...(body === undefined ? {} : { data: JSON.stringify(body) }),
  });
  const text = await res.text();
  let json: unknown = null;
  try {
    json = text ? JSON.parse(text) : null;
  } catch {
    json = text;
  }
  return { status: res.status(), json: json as T };
}

/** Like call() but expects a 2xx. */
export async function ok<T = Record<string, unknown>>(request: APIRequestContext, s: Session | null, method: string, path: string, body?: unknown, extraHeaders: Record<string, string> = {}): Promise<T> {
  const r = await call<T>(request, s, method, path, body, extraHeaders);
  expect(r.status, `${method} ${path} -> ${r.status} ${JSON.stringify(r.json)}`).toBeLessThan(300);
  return r.json;
}

/** Session tokens currently held by a page (the app may have rotated them). */
export async function pageSession(page: Page, base: Session): Promise<Session> {
  const raw = await page.evaluate(() => window.localStorage.getItem('finly.auth.tokens'));
  const tokens = raw ? (JSON.parse(raw) as { accessToken: string; refreshToken: string }) : null;
  return tokens ? { ...base, ...tokens } : base;
}

const pageKeys = new WeakMap<Page, { key: string; base: Session }>();
const openPages = new Set<Page>();

/**
 * Opens a new browser context signed in as the cached session `key` at `path`.
 * Unlocks the app lock with the PIN if it shows.
 */
export async function openAs(browser: Browser, request: APIRequestContext, key: string, path = '/beranda', opts: { keepAwake?: boolean; context?: BrowserContextOptions } = {}): Promise<Page> {
  const s = await session(request, key);
  const context = await browser.newContext(opts.context);
  const page = await context.newPage();
  await page.addInitScript(
    ([tokens, user, keepAwake]) => {
      if (!window.localStorage.getItem('finly.auth.tokens')) {
        window.localStorage.setItem('finly.auth.tokens', tokens);
        window.localStorage.setItem('finly.auth.user', user);
      }
      if (keepAwake === '1') window.localStorage.setItem('finly.identity.lastActiveAt', String(Date.now()));
    },
    [JSON.stringify({ accessToken: s.accessToken, refreshToken: s.refreshToken }), JSON.stringify(s.user), opts.keepAwake === false ? '0' : '1'] as const,
  );
  pageKeys.set(page, { key, base: s });
  openPages.add(page);
  await page.goto(path);
  await unlockIfLocked(page, pinFor(key));
  return page;
}

export async function unlockIfLocked(page: Page, pin = PIN) {
  const lock = page.getByTestId('lock-screen');
  if (await lock.isVisible({ timeout: 2_500 }).catch(() => false)) {
    await tapPin(page, 'lock-pin', pin);
    await expect(lock).toBeHidden();
  }
}

/** Saves the page's (possibly rotated) tokens back to the cache and closes its context. */
export async function closeAs(page: Page) {
  openPages.delete(page);
  const info = pageKeys.get(page);
  if (info && !page.isClosed()) {
    const s = await pageSession(page, info.base).catch(() => null);
    if (s) saveSession(info.key, s);
  }
  await page.context().close();
}

/** The live session of an open page (for API calls alongside the UI). */
export async function sessionOf(page: Page): Promise<Session> {
  const info = pageKeys.get(page);
  expect(info, 'page was not opened with openAs').toBeTruthy();
  const s = await pageSession(page, info!.base);
  saveSession(info!.key, s);
  return s;
}

/** Enters the PIN when the step-up prompt appears. */
export async function enterStepUpPin(page: Page, pin = PIN) {
  await expect(page.getByTestId('step-up-sheet')).toBeVisible();
  await tapPin(page, 'step-up-pin', pin);
  await expect(page.getByTestId('step-up-sheet')).toBeHidden();
}

export function toast(page: Page, text: string | RegExp) {
  return page.getByTestId('toast').filter({ hasText: text });
}

export const uniq = () => String(Date.now()).slice(-6);

/** A phone (390 x 844) and a desktop (1440 x 900) window for the redesign journeys and screenshots. */
export const PHONE: BrowserContextOptions = { viewport: { width: 390, height: 844 }, deviceScaleFactor: 2, isMobile: true, hasTouch: true, locale: 'id-ID', timezoneId: 'Asia/Jakarta' };
export const DESKTOP: BrowserContextOptions = { viewport: { width: 1440, height: 900 }, deviceScaleFactor: 1, locale: 'id-ID', timezoneId: 'Asia/Jakarta' };

/** "Rp 1.250.000" -> 125000000 (minor units). */
export function rupiahToMinor(text: string): number {
  const negative = /-\s*Rp/.test(text) || text.trim().startsWith('-');
  const digits = text.replace(/[^\d]/g, '');
  const n = Number(digits) * 100;
  return negative ? -n : n;
}

/** Circle id of the seeded "Nongkrong DEMO" as seen by `s`. */
export async function demoCircleId(request: APIRequestContext, s: Session): Promise<string> {
  const circles = await ok<{ items: { id: string; name: string }[] }>(request, s, 'GET', '/v1/circles');
  const c = circles.items.find((x) => x.name === 'Nongkrong DEMO');
  expect(c, 'seeded circle Nongkrong DEMO').toBeTruthy();
  return c!.id;
}

export async function userIdByUsername(request: APIRequestContext, s: Session, username: string): Promise<string> {
  const u = await ok<{ id: string }>(request, s, 'GET', `/v1/users/by-username/${username}`);
  return u.id;
}

/** Closes every page still open (use in afterEach so a failed journey still saves rotated tokens). */
export async function closeAll() {
  for (const page of [...openPages]) await closeAs(page).catch(() => undefined);
}

/**
 * Expo's development error toast (React DOM warnings) sits over the bottom of
 * the screen and swallows taps. Records its text as a test annotation, then hides it.
 */
export async function hideDevErrorToast(page: Page) {
  const toastEl = page.locator('#error-toast');
  if (await toastEl.count()) {
    const text = (await toastEl.innerText().catch(() => '')).replace(/\s+/g, ' ').trim();
    if (text) test.info().annotations.push({ type: 'dev-warning', description: text });
  }
  await page.addStyleTag({ content: '#error-toast { display: none !important; }' });
}
