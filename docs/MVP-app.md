# MVP app shell contract (apps/mobile and client packages)

This file is the binding contract for every feature stream that adds screens to the Expo app. It complements `docs/MVP.md` (API, database and cross-stream interfaces). Where the two disagree on an API detail, `docs/MVP.md` and `packages/validation` win.

## Commands

| What | Command |
|---|---|
| Start the app on web (port 8081) | `pnpm --filter mobile dev` (non-interactive: `CI=1 pnpm --filter mobile dev`) |
| Start for Android or iOS (needs a dev build) | `pnpm --filter mobile android` / `pnpm --filter mobile ios` |
| Typecheck | `pnpm --filter mobile typecheck` |
| Lint | `pnpm --filter mobile lint` |
| Unit tests (pure modules) | `pnpm --filter mobile test` |
| Playwright smoke on Expo web, API mocked in the browser | `pnpm --filter mobile e2e` |
| Playwright smoke against a running API | `E2E_REAL_API=1 EXPO_PUBLIC_API_URL=http://localhost:4000 pnpm --filter mobile e2e` |
| Production web bundle | `pnpm --filter mobile build:web` |
| Dependency versions match SDK 57 | `CI=1 pnpm --filter mobile exec expo install --check` |
| i18n key parity (id vs en) | `pnpm --filter @finly/i18n check` |
| api-client tests | `pnpm --filter @finly/api-client test` |

First Playwright run on a machine: `pnpm --filter mobile exec playwright install chromium`. The Playwright config starts the Expo dev server itself (or reuses one on 8081) and stops it afterwards.

`EXPO_PUBLIC_API_URL` sets the API origin (default `http://localhost:4000`).

**Native verification deferred.** This machine has no Android SDK, JDK or Xcode. The app is only verified on Expo web. To verify natively: `pnpm --filter mobile exec expo prebuild --clean`, then `pnpm --filter mobile exec expo run:android` (Android SDK 36, JDK 17) or `pnpm --filter mobile exec expo run:ios` (macOS, Xcode 26), or `npx eas-cli@latest build --profile development`. Expo Go is not supported (ADR-021).

## Layout

```
apps/mobile/
  src/app/                 Expo Router routes (every file is a screen)
  src/features/<feature>/  a stream's components, hooks and api calls
  src/ui/                  the UI kit (import from '@/ui')
  src/lib/                 api client, query client, socket, storage, money, errors, i18n
  src/stores/              Zustand: auth session, UI preferences
  src/registry/            homeWidgets, settingsSections, circleTabs
  e2e/                     Playwright smoke tests
packages/api-client        typed fetch client (@finly/api-client)
packages/i18n              copy and the t() hook (@finly/i18n)
packages/design-tokens     colors, spacing, type (@finly/design-tokens)
```

Put a stream's code in `src/features/<feature>/` and its routes in `src/app/`. Import app code through `@/…`. Do not add `@react-navigation/*` imports (lint error, ADR-021).

## Routes and the auth gate

The root layout (`src/app/_layout.tsx`) runs `useAuthGate()` (`src/features/auth/AuthGate.tsx`):

- signed out: every route except `PUBLIC_SEGMENTS` goes to `/sign-in`; the original deep link is kept and restored after sign-in;
- `user.onboardingCompleted === false`: `/onboarding`;
- `useLockStore().locked`: `/lock`, then back to where the user was;
- signed in on `/`, `/sign-in`, `/verify`, `/onboarding` or `/lock`: the saved deep link or `/beranda`.

`PUBLIC_SEGMENTS` is `['i', 'g']`, so `/i/<token>` (invite landing) and `/g/<token>` (guest bill page) work without an account. Those two screens call the API with `{ auth: false }`.

Routes that exist now: `/sign-in`, `/verify`, `/onboarding` (placeholder), `/lock` (placeholder), `(tabs)/beranda`, `(tabs)/transaksi` (placeholder), `(tabs)/patungan` (placeholder), `(tabs)/circle` (placeholder), `(tabs)/akun`, `/circles/<id>` (circle home rendering the circle tabs registry; add nested routes in `src/app/circles/[id]/`), `/dev/kit` (UI kit gallery, development only), `+not-found`.

Planned routes from `docs/MVP.md` are created by their owning streams: `/accounts/*`, `/bills/new?fromTransaction=<id>`, `/bills/<id>`, `/bills/<id>/scan`, `/settle/<obligationId>`, `/payment-methods/*`, `/friends/*`, `/notifications`, `/review`, `/capture/setup`, `/capture/transparency`, `/imports`, `/i/<token>`, `/g/<token>`. Use a folder with `index.tsx` (for example `src/app/bills/[id]/index.tsx` plus `src/app/bills/[id]/scan.tsx`), never both `[id].tsx` and `[id]/`.

Every screen renders `<Screen>`; the root Stack hides native headers. Pushed screens pass `back` (optionally a fallback href for deep links). Tab screens pass `edges={['top']}`.

### Navigation after the redesign (2026-10-14, ADR-079)

- The phone tab bar (`src/features/shell/TabBar.tsx`) shows Beranda, Dompet, Catat, Aktivitas and Laporan. Catat is the floating "+": it opens the record sheet (`src/features/record`), a bottom sheet on phones and a dialog on wider windows, and `/catat` shows the same options as a page
- Transaksi, Patungan, Circle and Akun stay tab routes with their URLs, hidden from the bar (`HIDDEN_TABS` in `src/features/shell/navigation.ts`). Patungan and Circle are reachable from the Beranda shortcuts, Akun's shortcuts section and the side navigation; Akun from the profile button on Beranda
- The side navigation (tablets and desktop) lists the same four destinations, the record action ("Catat transaksi") and "Buat patungan", then Patungan, Circle, the Review Inbox and Notifikasi with their counts. Its foot leads to Akun: the user row on desktop, an Akun item (`nav-akun`) on the tablet rail
- The month pill's month (`src/features/money/selectedMonth.ts`) is not persisted: the app opens on the current month
- `/transactions/<id>` is a transparent modal over the screen it came from (`TRANSACTION_SHEET` in `src/app/_layout.tsx`): a bottom sheet on phones, a dialog on tablets, a right-hand panel on desktop
- The redesigned tab screens render `TabScreen` (`src/features/shell/TabScreen.tsx`): the soft gradient at the top, the header row, pull to refresh and the API status banner
- Paths and transaction types used for navigation are named in `src/features/shell/routes.ts` (`ROUTES`, `transactionRoute()`, `newTransactionRoute()`)

## Data layer

```ts
import { api, isApiError } from '@/lib/api';
import { errorMessage } from '@/lib/errors';

const bill = await api.get<Bill>(`/v1/bills/${id}`);
await api.post('/v1/bills', input, { idempotencyKey: true });          // new key per call
await api.put(`/v1/bills/${id}/draft`, draft, { ifMatch: version });
await api.post('/v1/ocr/text', formData);                               // FormData → multipart
```

- `api` sends `Authorization: Bearer`, `Accept-Language`, and on 401 `unauthenticated` refreshes once (shared by concurrent requests) and retries with the same `Idempotency-Key`. A rejected refresh signs the user out.
- Errors are `ApiError` (`status`, `code`, `problem`, `retryAfter`) or `NetworkError`. Show them with `errorMessage(error)` (maps `common:errors.<code>`; pass your namespace's `t` to add feature codes such as `bills:errors.totals_mismatch`).
- For a retry-safe create, generate the key once per user action (`newIdempotencyKey()`) and pass that string, so a retry after a timeout reuses it.
- Parse responses with the zod schemas from `@finly/validation` where they exist.
- Server state: TanStack Query (`@tanstack/react-query`, client in `src/lib/queryClient.ts`). Query keys start with the resource: `['bills', id]`, `['circles', id, 'feed']`. The cache is cleared on sign-out.
- UI state: Zustand. Never put financial data in a persisted store (ADR-022).
- Loading and errors: `<QueryState query={q}>{(data) => …}</QueryState>`, or `LoadingState` / `ErrorState` / `EmptyState`.

**Step-up (F9).** Sensitive calls go through `useStepUp()` from `@/features/identity/useStepUp`:

```ts
const { withStepUp } = useStepUp();
await withStepUp((stepUpToken) => api.post('/v1/payment-methods', input, { stepUpToken, idempotencyKey }));
```

It shows the PIN prompt (`StepUpHost`) unless a token from `POST /v1/auth/step-up` is still fresh, sends `X-Step-Up-Token`, and asks again once on 403 `recent_auth_required`. Closing the prompt rejects with `StepUpCancelled`.

**Realtime.** One Socket.IO connection per session (connected on sign-in, closed on sign-out, token refreshed on `unauthorized`):

```ts
useRoom('bill', billId);                          // emits 'subscribe' { room: 'bill:<id>' } while mounted
useSocketEvent<BillUpdated>('bill.updated', () => queryClient.invalidateQueries({ queryKey: ['bills', billId] }));
```

The user room `user:<id>` is joined by the server. Prefer invalidating queries over merging payloads.

**Session.** `useAuthStore` (`src/stores/auth.ts`) holds `status`, `user` and tokens; `signOut()` and `completeSignIn()` are in `src/features/auth/session.ts`. Tokens: expo-secure-store on native (`WHEN_UNLOCKED_THIS_DEVICE_ONLY`); **localStorage on web for the MVP** (an XSS bug could read them; a production web client should move to an httpOnly refresh cookie).

## Registries

Append one line to the array; never reorder or edit other lines. Each entry lazy-loads a default-exported component and renders inside an error boundary, so a crash in one feature does not blank the screen.

| File | Rendered by | Entry | Component props |
|---|---|---|---|
| `src/registry/homeWidgets.ts` | Beranda | `{ id, order, Component: lazy(() => import('@/features/x/Widget')) }` | none; render your own `<Card>` |
| `src/registry/settingsSections.ts` | Akun, above the sign-out button | same | none; usually `<SectionHeader>` plus `<Card padded={false}>` of `<ListItem href=…>` |
| `src/registry/circleTabs.ts` | `/circles/<id>` | `{ id, order, titleKey: 'ns:key', Component }` | `{ circleId }` |

Order bands are in each file's header comment. The shell's own entries: `shell.welcome` (Beranda, hides itself once another widget exists) and `shell.preferences` (Akun, order 90).

## UI kit (`@/ui`)

`Screen`, `Text`, `Button`, `IconButton`, `TextField`, `AmountInput`, `Amount`, `ListItem`, `Card`, `Avatar`, `Badge`, `EmptyState`, `LoadingState`, `ErrorState`, `QueryState`, `Sheet` (bottom sheet or dialog), `confirm()` (promise-based dialog; `Alert.alert` does not work on web), `toast.show/success/error` (with an optional action such as undo), `SegmentedControl`, `SwitchRow`, `Divider`, `SectionHeader`, `Icon` (Ionicons), `Pill` (rounded pill buttons such as "Oktober 2026 ⌄"), `IconTile` (category and action tiles), `GradientFill` (the soft gradients of headers and account cards), `useTheme()`. See `/dev/kit` for every component.

- Colors come from `useTheme().colors` (tokens in `packages/design-tokens`), light and dark; the app is dark first (ADR-079). Data colours (chart series, account card gradients, monogram fills, the map preview) come from `useTheme().data`. Never hard-code hex values in screens
- Typography: the redesign's figures and titles are light. `Text` and `Amount` take `weight` to override a variant's weight; the big balances use the `hero` variant and the detail amount `figure`
- Money: always `<Amount value={minor} />` (formats "Rp 1.250.000", hides amounts in Mode privasi until tapped) and `<AmountInput value onChange />` (keypad with 000, rb, jt and comma; typing "50rb" or "1,2jt" works; emits minor units, whole rupiah). Amounts are integers in minor units; IDR is in sen (ADR-007: Rp 1 = 100). `src/lib/money.ts` is a thin adapter over `@finly/domain` (`formatRupiah`/`formatMoney`, `parseRupiah`, `copyableRupiah`); user input must be a non-negative whole rupiah amount
- Accessibility: every pressable has a role and label (icon-only buttons require `accessibilityLabel`), touch targets are at least 44 pt, errors use `accessibilityRole="alert"`
- Test ids: give primary controls a `testID` (`<feature>-<thing>`); React Native Web renders it as `data-testid` for Playwright

## Responsive layout (phones, tablets, desktop web; ADR-077)

The same screens serve every window size. `useLayout()` from `@/ui` returns `{ width, height, windowClass, compact, sideNavWidth, twoColumns }`.

| Window | Width | Navigation | Sheets |
|---|---|---|---|
| `compact` (phones) | < 600 px | bottom tabs | bottom sheets |
| `medium` (tablets in portrait) | 600–1023 px | side rail (88 px), Akun at its foot | dialogs |
| `expanded` (tablets in landscape, laptops, desktops) | ≥ 1024 px | labelled side navigation (248 px) | dialogs |

**Side navigation**
- It lives in the root layout (`src/features/shell/SideNav.tsx`) beside the root Stack, so pushed screens keep it. The tabs layout hides its tab bar from `medium` up.
- Sections and hidden routes are defined in `src/features/shell/navigation.ts` (`MAIN_TABS`, `sectionOf`, `showsAppNavigation`, `openSection`).
- When you add a top-level route segment, map it to a section in `SECTION_BY_SEGMENT`.

**`Screen`**
- `width` sets how wide the content column may grow: `'form'` (640, the default; forms and details), `'content'` (820; lists) or `'wide'` (1180; dashboards and two-pane screens).
- On desktop (`expanded`), a scrolling screen's `footer` is rendered inline after the content. Elsewhere it stays a sticky bar; from `medium` up it is right-aligned and at most 420 px wide.
- On iOS the body sits in a `KeyboardAvoidingView`.

**Two panes**
- The tab pages (Beranda, Dompet, Aktivitas, Laporan) use two columns when `twoColumns` is true: a content area (`width - sideNavWidth`) of at least `TWO_COLUMN_MIN_CONTENT` (760 px, `src/ui/layout.ts`), which is from 848 px with the rail and from 1024 px with the labelled side navigation
- Other two-pane screens keep a threshold for their own content, for example the receipt review (900 px of content) and the bill editor with `LiveSummary` (1000 px). Render them with `scroll={false}` and one `ScrollView` per pane
- Beranda shows the redesign's own sections (balance, Keuanganmu, the Review Inbox and analysis rows, shortcuts, Transaksi) and renders the other home widgets under "Untukmu", in the left column when it has two. The hero and Keuanganmu replace `money.balances` and `money.month` (`REPLACED_WIDGETS` in `src/app/(tabs)/beranda.tsx`); every other registry entry still renders

**Layout rules**
- Anything with `flex: 1` in a row that can hold long content needs `minWidth: 0`, and `TextInput`s always do: a web `<input>` keeps its intrinsic width and pushes a phone screen sideways.
- Never put a button inside a button. React Native Web renders real `<button>` elements, and nesting them is invalid HTML. Make the row's tap area and its action buttons siblings.
- Hover: wrap `Pressable` styles with `isHovered(state)` from `@/ui` for web hover feedback.

**Web build**
- `public/index.html` is the HTML template: dynamic viewport height, `viewport-fit=cover`, `interactive-widget=resizes-content`, and the manifest link.
- `public/` is copied as is into the export, together with the web app manifest and icons.
- Deployment is described in `docs/operations/deployment.md`: Cloudflare Workers static assets at `finly.weaveward.com`, with `vercel.json` kept as an alternative

## Copy (`@finly/i18n`)

- One namespace file per feature: `packages/i18n/src/locales/id/<feature>.json` and `…/en/<feature>.json` with the same keys (`pnpm --filter @finly/i18n check`). Files are picked up automatically; no registration.
- `const { t } = useT('<feature>')`, then `t('key')`, `t('common:actions.save')`, `t('items', { count })`. Interpolation is `{{name}}`. Outside React: `import { t } from '@/lib/i18n'`.
- Indonesian is the default and the source language; use the SPEC glossary (patungan, traktir, utang/piutang, rekening, saldo, struk). The shell's namespaces are `common`, `auth` and `shell`.

## Placeholders that other streams replace

| Placeholder | Owner | What to do |
|---|---|---|
| `src/app/onboarding/index.tsx` | identity | Replace with the F9 flow; finish with `PATCH /v1/me { onboardingCompleted: true }` and `useAuthStore.getState().setUser(me)` |
| `src/app/lock.tsx`, `src/features/identity/lock.ts` | identity | Implement auto-lock in `useAutoLock()` and the PIN/biometric unlock calling `unlock()` |
| `src/features/identity/useStepUp.ts`, `StepUpHost.tsx` | identity | May add biometrics; keep `useStepUp()`'s interface |
| `src/app/(tabs)/transaksi.tsx` | money | Transaction list |
| `src/app/(tabs)/patungan.tsx` | bills | Split-bill list |
| `src/app/(tabs)/circle.tsx` | social | Circle list |

## Engineering decisions (app shell)

- Expo SDK 57 as pinned by ADR-021, installed with the versions in Expo's `bundledNativeModules.json` (`expo install --check` passes). Web uses Metro with `web.output: "single"` (a client-rendered SPA); static rendering is off because every screen depends on the signed-in session.
- Routes live in `src/app` (the SDK 57 template default). Typed routes are off so streams can link to routes another stream has not merged yet.
- Workspace packages export TypeScript source (no build step) and import siblings with `.ts` extensions, which Metro, vitest and Node's type stripping all resolve. `metro.config.js` also maps `./x.js` to `./x.ts` for packages written for `nodenext`.
- i18next with react-i18next for copy (namespaces, interpolation, plurals); locale files are loaded with Metro's `require.context` in the app and with `fs` on Node.
- Ionicons from `@expo/vector-icons` for icons on every platform.
- ESLint uses `eslint-config-expo` on ESLint 9 (the 9.x line, because Expo's plugins are not yet verified on ESLint 10).
- `pnpm-workspace.yaml` `allowBuilds.unrs-resolver: false`: its postinstall only re-checks a native binding that optional dependencies already install.
- Root `package.json` still says `engines.node ^24.21.0`; this machine runs Node 24.19.0 and it did not block `pnpm install` or any script, so nothing was relaxed.
