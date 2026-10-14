# Logging

## Where logs go

The API writes newline-delimited JSON to stdout and nothing else. It does not open a connection to a log service, and that is deliberate.

A process that ships its own logs owns delivery: retries, buffering, and what to do when the log service is down. The platform already solves that. It sees stdout for every container, keeps reading while the application is busy, and does not lose the last lines when the process dies. An application that posts its own logs tends to drop exactly the lines written during the incident you are investigating.

So collection is the platform's job. On the Droplet, Docker's `json-file` driver keeps five files of 10 MB per container (`docker-compose.droplet.yml`), and `docker compose -f docker-compose.droplet.yml logs api` reads them. A collector such as Vector, Fluent Bit or a hosted agent can read the same stdout later without any change to the code.

The web app logs to the browser console only, through `apps/mobile/src/lib/log.ts`, and nothing leaves the device. `reportError` is where crash reporting plugs in once Sentry is added (ADR-046).

## Format

The API (`services/api/src/core/logger.ts`, pino) writes one JSON object per line, except in development on an interactive terminal, where it prints readable lines through `pino-pretty`. A container has no terminal, so the Droplet writes JSON even though it runs in development mode.

| Field | Meaning |
|---|---|
| `level` | `fatal`, `error`, `warn`, `info`, `debug` or `trace` |
| `time` | ISO 8601 timestamp |
| `service` | `finly-api` |
| `version` | The root `package.json` version, the same value `GET /health` reports |
| `env` | `NODE_ENV` |
| `msg` | The event name, in snake_case: `request_completed`, `job_failed`, `unhandled_error` |
| `reqId` | On every line written while handling a request: the request id |
| `err` | On a failure: the serialized error (Errors in logs below) |

Context goes in further fields, never into the message. `request_completed` is the one line per request: `req` (`id`, `method` and the route pattern, never the raw URL with its ids and tokens), `res.statusCode` and `responseTime` in milliseconds. Fastify's own request lines are turned off in its favour.

The app's release builds write the same shape with `event` in place of `msg`, `service` set to `finly-app`, `env` set to `development` or `production`, and the `platform`. Development builds print `[finly] <level> <event>` and the fields.

## Request ids

Every request gets an id (`services/api/src/core/request-id.ts`): the `cf-ray` header when Cloudflare is in front, otherwise a well-formed `x-request-id` from the caller, otherwise a random UUID. The API returns it as the `x-request-id` response header and as `traceId` in every error body, and writes it as `reqId` on each line of that request. The app shows it as the reference next to a server error, so a reference a user quotes finds its lines:

```sh
docker compose -f docker-compose.droplet.yml logs api | grep '"reqId":"<reference>"'
```

Behind Cloudflare the id is the Ray ID, which also finds the request in Cloudflare's own logs.

## Level

`LOG_LEVEL` accepts `fatal`, `error`, `warn`, `info`, `debug`, `trace` and `silent`. Unset, it is `info` in production and `debug` everywhere else, so the Droplet, which runs in development mode, sets `info` explicitly. Raise it to `debug` only briefly: debug adds a line per seed step, OCR run and repeated job failure.

The app reads `EXPO_PUBLIC_LOG_LEVEL` (`debug`, `info`, `warn` or `error`) at build time, and defaults to `debug` in development and `info` in release builds.

## Errors in logs

Errors are logged under `err`, and `serializeError` (`services/api/src/core/log.ts`) reduces each one to:

- the name, its code, the Postgres SQLSTATE as `pgCode`, up to 15 stack frames and up to three levels of `cause`
- a message cut to 300 characters, with everything from drizzle's `params:` onwards removed and the rest run through the value scrubber below. A drizzle error message ends with the query's bound parameters, which carry phone numbers, emails, amounts, ciphertext and token hashes

Request bodies and query strings are never logged.

A failure that is caught and not rethrown still writes a line with its cause. `unhandledRejection` and `uncaughtException` write one `fatal` line and exit with code 1, and a shutdown whose close fails writes `shutdown_close_failed` and exits with 1 as well, so the platform restarts the process rather than leaving it half alive.

## Redaction

Two layers, because a field rule cannot see inside a string and a string rule cannot know which field holds a secret.

**Fields.** `REDACT_PATHS` in `services/api/src/core/logger.ts` replaces these with `[redacted]` before a line is written:

| Path | Why |
|---|---|
| `authorization`, `cookie`, `x-step-up-token`, `x-finly-inbound-secret` and `x-installation-id` request headers | Working credentials and a device identifier. The request serializer leaves headers out anyway; this is the second line of defence |
| `accessToken`, `refreshToken`, `stepUpToken`, `token`, `apiKey`, `secret`, `password`, `pin`, `authorization`, `cookie`, `installationId`, at the top level and one level down | Credentials passed in by accident inside an object |
| `email`, `phone`, `destination` | Personal data; an OTP destination is a phone number or an email address |
| `params` | SQL bound parameters |
| `*.code`, unless it is an identifier such as `bill_not_found` | An OTP is a six-digit `code`, while an error code stays readable |

**Values.** `scrubText` in `services/api/src/core/log.ts` masks, inside error messages: credentials inside URLs (`scheme://user:password@host`), secret query parameters (`token`, `sig`, `signature`, `key`, `api_key`, `secret`, `code`, `password`), bearer tokens, JWTs, Expo push tokens, email addresses, rupiah amounts, Indonesian and international phone numbers, and any run of six or more digits, such as an account number.

The app does the same in `apps/mobile/src/lib/logRecord.ts`: a field whose name looks secret (`authorization`, `cookie`, `password`, `secret`, `token`, `api_key`, `credential`, `pin`, `otp`) is replaced, and string values are scrubbed for credentials, JWTs, secret query parameters, emails, amounts and digit runs.

`pnpm turbo run test:scrub` runs the redaction tests (`services/api/src/core/log.test.ts` and `logger.test.ts`), which `pnpm test` includes as well.

Redaction is not a substitute for not logging a secret. It covers the fields and patterns known to carry one, and a new field with a new name is not covered until someone adds it here and in the code.

## Noise

A line that repeats on a timer or a poll is logged at `debug`, logged only when its state changes, or throttled:

- `GET /health`, which the container healthcheck polls every 30 seconds, writes its request lines only at `warn` and above
- a job that keeps failing logs `job_failed` at `error` on the first failure and every 60th after that, at `debug` in between, and `job_recovered` once it succeeds again
- seed steps log `seed_step_started` at `debug` and one `seed_completed` summary at `info`
- the app logs `api_status_changed` only when the API's status changes, and its health probe failures at `debug`

## Deployment warnings

At start, while `PUBLIC_API_URL` is https, the API writes a `warn` line for each risky setting: `dev_mode_on_public_url` when it is not running in production mode, and `cors_allows_any_origin` when `CORS_ORIGINS` is `*`. A configuration it cannot use stops the start with one `fatal` line that names the invalid variables without their values.

## What is not here

- Metrics and tracing: there is no `/metrics` endpoint and no trace propagation. OpenTelemetry is the planned way in (`AGENTS.md`, Observability)
- Crash reporting for the app: `reportError` writes a log line only, until Sentry is added (ADR-046)
- Alerting, which needs the lines queryable somewhere first
