# Finly app

The Expo app for Android, iOS and the web. Local development is described in the root `README.md`; this file covers configuration, the web release build and its deployment.

## Configuration

Expo inlines every `EXPO_PUBLIC_*` variable into the bundle at build time, from the shell or from `apps/mobile/.env.local` (development) and `apps/mobile/.env.production` (release builds). `.env.example` lists them.

| Variable | Development | Release build |
|---|---|---|
| `EXPO_PUBLIC_API_URL` | Optional, defaults to `http://localhost:4000` | Required, https only. Without it the app shows the "Finly is temporarily unavailable" banner and sends no requests, instead of silently calling localhost |
| `EXPO_PUBLIC_LOG_LEVEL` | Defaults to `debug` | Defaults to `info` |
| `EXPO_PUBLIC_GOOGLE_*_CLIENT_ID` | Optional | Optional |

The version shown in Akun and served at `/health.json` is the `version` of the root `package.json`, passed in by `app.config.js`.

## Web release build

```sh
EXPO_PUBLIC_API_URL=https://finly-api.weaveward.com pnpm --filter @finly/mobile build:web
```

`build:web` runs three steps:

1. `scripts/web-build.mjs check` stops the build when `EXPO_PUBLIC_API_URL` is unset, not https, or not allowed by the Content-Security-Policy in `public/_headers`, and when the root `package.json` has no `version`
2. `expo export --platform web --output-dir dist --clear` writes the static single-page app to `dist/`. `--clear` drops Metro's cache, which would otherwise keep values inlined by an earlier build
3. `scripts/web-build.mjs health` writes `dist/health.json` with the service name, status and version

Everything in `public/` is copied into `dist/`: `index.html`, the web manifest and icons, `_headers` and `robots.txt`.

## Deploy to Cloudflare

The web app is served by Cloudflare Workers Static Assets, configured in `apps/mobile/wrangler.jsonc` (next to the app rather than at the repository root, so the config, the `dist/` it points at and the `_headers` it serves live together). It is an assets-only Worker: no script, `dist/` as the assets directory and the single-page-application fallback, so every route serves `index.html`.

From the repository root, after the build above (or both at once with `make web-deploy`):

```sh
pnpm dlx wrangler@4.149.0 deploy --config apps/mobile/wrangler.jsonc
```

- Wrangler resolves `assets.directory` against the config file, so this runs from the root like every other command (`docs/operations/deployment.md` has the full procedure and the GitHub Actions alternative)
- The custom domain is `finly.weaveward.com`, which needs the `weaveward.com` zone on the same Cloudflare account. `workers_dev` and preview URLs are off, so the domain is the only way in
- The API is not served by Cloudflare. It runs on a DigitalOcean host and is reached at `finly-api.weaveward.com` through a Cloudflare Tunnel; its `CORS_ORIGINS` must include `https://finly.weaveward.com`
- Until the API has a real OTP provider it only runs in development mode, where any phone number signs in with a fixed code. Keep both hostnames behind Cloudflare Access until then

## Headers and indexing

`public/_headers` applies to every response: `nosniff`, `Referrer-Policy`, `X-Frame-Options: DENY`, `Permissions-Policy` (camera for receipt and QR scanning only), HSTS, `X-Robots-Tag: noindex, nofollow` and a Content-Security-Policy that allows scripts from the app's own origin and requests to `https://finly-api.weaveward.com` and `wss://finly-api.weaveward.com`. Hashed bundles and assets are cached for a year; `health.json` is never cached.

The app is private and login-gated, so `public/robots.txt` disallows every crawler as well.

When the API moves to another host, update the CSP; the build check refuses a mismatch. Enabling Google sign-in on the web may need Google's endpoints in the CSP too.

## Errors and logs

- Users see messages from the i18n catalogs, never raw error text. `src/lib/errors.ts` tells apart being offline, an unreachable server, an unavailable service (a gateway or proxy answered 502, 503, 504 or 52x), a server error and a rejected request, and server errors show the request id as a reference
- A banner under each screen title reports when the API cannot be reached and offers a retry; it also re-checks `GET /health` every 30 seconds until the API answers
- A render error anywhere shows a recovery screen (the `ErrorBoundary` exported by `src/app/_layout.tsx`) instead of a blank app
- `src/lib/log.ts` is the only code that writes to the console (ESLint enforces it). Release builds write one JSON line per event with level, event, service, version, env and platform; development writes readable lines. Secret field names are redacted and emails, phone numbers, amounts, long digit runs, tokens and URL credentials are masked. `reportError` is the seam for crash reporting
