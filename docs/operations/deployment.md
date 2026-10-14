# Deployment

Finly runs as two pieces on the owner's Cloudflare zone, `weaveward.com`. This is the plan that the configuration in the repository implements; record the date of the first real deploy in `docs/PROGRESS.md`.

| Piece | Hostname | Runs on | Configuration |
|---|---|---|---|
| Web app: the Expo web export, a static single-page app | `finly.weaveward.com` | Cloudflare Workers static assets, an assets-only Worker named `finly-web` | `apps/mobile/wrangler.jsonc`, `apps/mobile/public/_headers`, `apps/mobile/public/robots.txt` |
| API: Fastify, Socket.IO, PGlite and in-process jobs | `finly-api.weaveward.com` | Docker on a DigitalOcean Droplet, reached only through a Cloudflare Tunnel | `services/api/Dockerfile`, `docker-compose.droplet.yml`, `.env.droplet.example` |

## P0: the API stays private until a real OTP provider exists

The API has one OTP provider, `dev`, which gives every phone number and email address the fixed code `DEV_OTP_CODE` (`123456`) and returns it in the response. `NODE_ENV=production` refuses that provider at start (`services/api/src/config.ts`), and no WhatsApp or SMS provider exists yet (ADR-045, GAP-043). A hosted copy therefore runs with `NODE_ENV=development`, which means:

- anyone who reaches the API can sign in to any phone number with `123456`
- an empty database is seeded with the DEMO users at the first start
- like every start in every environment, the start refreshes the reference data: default categories, the bank and e-wallet registry, and the capture sources with their verified packages and sender domains from `CAPTURE_SOURCE_SEED`, so a newly verified identifier applies after the next deploy or restart. It never touches users or their data
- the development secrets would be accepted, so `.env.droplet` has to set real ones
- the development email upload is on unless `INBOUND_DEV_UPLOAD=false`, and the web build shows the `/capture/simulate` screen

So both hostnames stay behind Cloudflare Access, open only to the owner's accounts, and real people and real money stay out of the hosted copy. The API logs `dev_mode_on_public_url` at every start while this holds. Lifting it takes a real OTP provider (ADR-045) and `NODE_ENV=production`, which also refuses the development secrets and `CORS_ORIGINS=*`; only then is Access removed.

## Cloudflare zone

- `weaveward.com` is an active zone on the Cloudflare account that deploys the Worker and owns the tunnel
- Do not create a DNS record for `finly.weaveward.com`: the Worker's custom domain creates the record and its certificate, and it cannot be created over an existing CNAME record for that hostname
- `finly-api.weaveward.com` points at the tunnel: a proxied CNAME to `<tunnel id>.cfargotunnel.com`. Add it by hand in DNS Records if publishing the application on the tunnel (below) did not create it
- The zone may let AI crawlers in for the company site. Finly stays out of every index through Cloudflare Access, `robots.txt` (`Disallow: /`) and the `X-Robots-Tag: noindex, nofollow` header that both the web app and the API send, so the zone's bot settings need no exception for it

## Cloudflare Access

Set this up before the API's first start.

1. In Cloudflare Zero Trust, under Access controls > Applications, add a self-hosted application named Finly with two public hostnames: `finly.weaveward.com` and `finly-api.weaveward.com`
2. Add an Allow policy that includes only the owner's email addresses. The one-time PIN login works without an identity provider; Google as an identity provider is optional
3. Under the application's Advanced settings > Cross-Origin Resource Sharing (CORS) settings, turn on "Bypass options requests to origin" (it replaces any other CORS setting of the application), so a browser's preflight reaches the API, which answers it from `CORS_ORIGINS`
4. Sign in on `https://finly.weaveward.com`, then open `https://finly-api.weaveward.com/health` once in the same browser. Access issues its cookie per hostname, and a request to the API fails until the browser holds the API hostname's own cookie. Repeat when the Access session expires (24 hours by default)

**What this asks of the web client.** A cross-origin `fetch` carries cookies only with `credentials: 'include'`, and Socket.IO's polling transport only with `withCredentials: true`. Without them, every API call from the app is answered by the Access login redirect and the app reports the server as unreachable. Confirm the client sends credentials before relying on Access for the API. The alternative Cloudflare documents is a Worker that adds an Access service token to the requests it forwards to the API host, with a Service Auth policy on the API, so the user signs in once.

## Web app

### Deploy from a workstation

```sh
pnpm install --frozen-lockfile
pnpm dlx wrangler@4.149.0 login
EXPO_PUBLIC_API_URL=https://finly-api.weaveward.com make web-deploy
```

`make web-deploy` runs these two steps, which also work without `make`:

```sh
EXPO_PUBLIC_API_URL=https://finly-api.weaveward.com pnpm --filter @finly/mobile build:web
pnpm dlx wrangler@4.149.0 deploy --config apps/mobile/wrangler.jsonc
```

- `build:web` stops before exporting when `EXPO_PUBLIC_API_URL` is unset, is not https or is not allowed by the Content-Security-Policy in `apps/mobile/public/_headers`, or when the root `package.json` has no `version`. It then runs `expo export --platform web --clear` into `apps/mobile/dist` and writes `dist/health.json` with the service name, status and version
- `EXPO_PUBLIC_*` values are inlined at build time, so changing one means building and deploying again
- Wrangler resolves `assets.directory` against the config file, so the deploy runs from the repository root. It goes through `pnpm dlx` because npm refuses to run in the root, whose `devEngines` names pnpm
- `wrangler.jsonc` turns off `workers_dev` and preview URLs, so the custom domain is the only way in

### Deploy from GitHub Actions

`.github/workflows/deploy-web.yml` runs only when started by hand (Actions > Deploy web > Run workflow). It installs the workspace, then builds and deploys with the commands above, reading these from the `production` environment:

| Name | Kind | Value |
|---|---|---|
| `CLOUDFLARE_API_TOKEN` | Secret | An API token from the "Edit Cloudflare Workers" template, limited to the account and the `weaveward.com` zone. If a run fails on the custom domain, do the first deploy from a workstation with `wrangler login` |
| `CLOUDFLARE_ACCOUNT_ID` | Secret | The Cloudflare account id |
| `EXPO_PUBLIC_API_URL` | Variable, optional | Defaults to `https://finly-api.weaveward.com` |

### What the web app sends

`apps/mobile/public/_headers` applies to every response: `nosniff`, `Referrer-Policy`, `X-Frame-Options: DENY`, a `Permissions-Policy` that allows the camera (receipt and QR scanning) and nothing else, HSTS, `X-Robots-Tag: noindex, nofollow`, and a Content-Security-Policy that allows the app's own origin plus `https://finly-api.weaveward.com` and `wss://finly-api.weaveward.com`. Hashed bundles are cached for a year and `health.json` never. `robots.txt` disallows every crawler. The session tokens live in the browser's localStorage, which is why the CSP stays strict.

Behind Access, `curl https://finly.weaveward.com/health.json` gets the Access login redirect. Check the deploy in a signed-in browser, where `/health.json` shows `{"service":"finly-web","status":"ok","version":"<root version>"}`.

## API

### Why a Droplet

- Cloudflare Workers cannot run the API: it is a Node server with native `sharp`, tesseract.js language data on disk, a PGlite database on disk behind a process lock, stored files on disk, long-lived Socket.IO connections and timer-driven jobs
- Cloudflare Containers start from a fresh disk after sleeping, and DigitalOcean App Platform loses the local filesystem on every deploy and supports no volumes, so the database and every uploaded file would be lost. They become options once the database moves to managed Postgres and files to object storage, which needs an ADR that replaces ADR-020
- A Droplet with an attached Volume keeps the data, and the Cloudflare Tunnel connects outwards from it, so no port is open to the internet

### One-time setup

1. Create a Droplet from a current Ubuntu LTS image in the region closest to the users (Singapore for Indonesia), with at least 2 GB of memory and an SSH key. Attach a DigitalOcean Cloud Firewall that allows inbound SSH only
2. Create a Volume and attach it with automatic formatting and mounting. Its mount point is under `/mnt` (for example `/mnt/volume-sgp1-01`; the Droplet's Volumes page shows the exact path). Give a directory on it to the container's user, `node` with uid 1000: `sudo mkdir -p <mount point>/finly && sudo chown 1000:1000 <mount point>/finly`
3. Install Docker Engine with the Compose plugin from Docker's apt repository, and clone this repository
4. In the Cloudflare dashboard, under Networking > Tunnels, create a tunnel named `finly-api` and copy its token, the long value after `--token` in the installation command it shows; `docker-compose.droplet.yml` runs the connector, so skip the installation itself. On the tunnel's Routes tab, add a published application with the subdomain `finly-api`, the domain `weaveward.com` and the service URL `http://api:4000`
5. In the repository root on the Droplet, create `.env` with `TUNNEL_TOKEN=<the token>` and `FINLY_DATA_HOST_DIR=<mount point>/finly`. Copy `.env.droplet.example` to `.env.droplet` and fill in every empty value; each secret's comment says how to generate it
6. Set up Cloudflare Access (above)

### Deploy and update

```sh
git pull
export FINLY_API_TAG=$(grep -m1 '"version"' package.json | cut -d '"' -f 4)
docker compose -f docker-compose.droplet.yml up -d --build
docker compose -f docker-compose.droplet.yml logs -f api
curl -s http://127.0.0.1:4000/health
```

- Back up the Volume first (Backups below)
- `FINLY_API_TAG` tags each build with the root version, so the previous image stays on the Droplet. To roll back, check out the previous release, export its version as `FINLY_API_TAG` and run `docker compose -f docker-compose.droplet.yml up -d --no-build`
- `GET /health` answers `{"status":"ok","version":"<root version>"}` once the database responds, and 503 `unavailable` otherwise. The image's healthcheck polls it every 30 seconds, and the tunnel starts only once the API is healthy
- The API port is published on `127.0.0.1` only, for checks on the Droplet itself; the tunnel reaches the API over the compose network
- Logs are JSON lines on stdout, which Docker keeps in five files of 10 MB per container. [logging.md](logging.md) says what they contain

### Settings

`.env.droplet.example` holds the values for this deployment, and the image sets `HOST`, `PORT` and `FINLY_DATA_DIR=/data`.

| Variable | Value | Why |
|---|---|---|
| `NODE_ENV` | `development` | The only OTP provider is refused in production (P0 above) |
| `LOG_LEVEL` | `info` | Development mode would default to `debug` |
| `PUBLIC_API_URL` | `https://finly-api.weaveward.com` | Signed file URLs (receipt photos, payment proofs) |
| `PUBLIC_APP_URL` | `https://finly.weaveward.com` | Invite (`/i/<token>`) and guest (`/g/<token>`) links |
| `CORS_ORIGINS` | `https://finly.weaveward.com` | Only the web app may call the API from a browser. `*` is refused in production and logged as `cors_allows_any_origin` elsewhere |
| `TRUST_CF_CONNECTING_IP` | `true` | Only the tunnel reaches the API, so `CF-Connecting-IP` is the client address that the OTP and rate limits count. Keep it on only while that holds |
| `TRUST_PROXY` | `false` | `X-Forwarded-For` stays untrusted |
| `SEED_ON_START` | `false` | The DEMO seed steps do not rerun at every start; an empty database is still seeded with the DEMO users. The reference data is refreshed at every start either way |
| `DB_RESET_ON_DESTRUCTIVE_CHANGE` | `false` | A schema change that removes a table or column stops the start instead of recreating the database (Schema changes below) |
| `INBOUND_DEV_UPLOAD` | `false` | No development email upload |
| `FINLY_JWT_SECRET`, `FINLY_ENCRYPTION_KEY`, `FINLY_BLIND_INDEX_KEY`, `FINLY_FILE_URL_SECRET`, `INBOUND_WEBHOOK_SECRET` | Generated | An empty or malformed value stops the API at start, naming the variable |
| `RECEIPT_AI_*` | Optional | Every receipt photo goes to the configured provider (`services/api/.env.example`) |

The web build needs `EXPO_PUBLIC_API_URL=https://finly-api.weaveward.com`, and optionally `EXPO_PUBLIC_LOG_LEVEL` and the `EXPO_PUBLIC_GOOGLE_*_CLIENT_ID` values (`apps/mobile/.env.example`). When the API moves, change `EXPO_PUBLIC_API_URL`, the CSP in `_headers` and the tunnel's public hostname together; the build refuses a URL the CSP does not allow.

`pnpm dev` runs through turbo, whose strict environment mode passes a variable only when `globalPassThroughEnv` in `turbo.json` lists it (a `services/api/.env` file is read either way). List a new variable there when you add one.

### Schema changes

There are no migration files yet. At every start `@finly/db` compares the schema with the database: added tables and columns are created, and a removed table or column stops the start, or, with `DB_RESET_ON_DESTRUCTIVE_CHANGE=true` (the development default), recreates the database and loses every row. So on the Droplet:

- a change that only adds tables or columns deploys like any other
- a change that removes one loses data. Keep the old table or column until a migration mechanism exists (still to be chosen, see "Pin at build time" in `AGENTS.md`), or, on the private copy, back up and reset on purpose: stop the API, then run `docker compose -f docker-compose.droplet.yml run --rm --no-deps api node src/seed/run.ts --reset`, which deletes the database and the stored files and seeds the DEMO data again
- never run a second container against the Volume while the API runs: PGlite allows one process, and its lock file cannot see a process in another container

### Backups

- The database lives in `pglite/` and the uploaded files in `files/` under `FINLY_DATA_DIR`, both on the Volume
- A consistent copy needs the API stopped: `docker compose -f docker-compose.droplet.yml stop api`, take a snapshot of the Volume (Volumes in the DigitalOcean control panel, or `doctl`), then `docker compose -f docker-compose.droplet.yml start api`. The app shows the API as unavailable meanwhile
- Take one before every deploy and every reset. Droplet backups do not include attached Volumes
- To restore, create a Volume from the snapshot, mount it, point `FINLY_DATA_HOST_DIR` at it and start the stack again

## What is not here

- A production environment: the private copy above is the only hosted one
- An image registry and an automated API deploy: the image is built on the Droplet
- Uptime alerting. A monitor needs an Access service token to reach `/health` through Access
- Rotation of the tunnel token and the secrets, which is manual

## Alternative: the web app on Vercel

`vercel.json` in the repository root still describes a Vercel deployment of the same export, from before the move to Cloudflare:

1. Import the repository in Vercel and keep the Root Directory at the repository root: the app imports `packages/*`, and a Vercel root directory cannot read files outside itself
2. Framework preset: Other. The build settings come from `vercel.json`
3. Node.js: 24.x
4. Environment variables: `ENABLE_EXPERIMENTAL_COREPACK=1` (Vercel supports pnpm 6 to 10 natively; with Corepack it uses the `packageManager` pin, pnpm 12.5.1) and `EXPO_PUBLIC_API_URL`, which is read at build time

Vercel does not read `_headers`, and `vercel.json` sends neither the Content-Security-Policy nor `X-Robots-Tag`, so add both before using it. The API's `CORS_ORIGINS` and `PUBLIC_APP_URL` then name the Vercel domain.

## Sources

Product behaviour described above was checked on 2026-10-12 against:

- Cloudflare Access and CORS (per-hostname cookie, "Bypass options requests to origin", the Worker with a service token): <https://developers.cloudflare.com/cloudflare-one/identity/authorization-cookie/cors/>
- Cloudflare Access session duration (24 hours by default): <https://developers.cloudflare.com/cloudflare-one/identity/users/session-management/>
- Workers custom domains (DNS record and certificate created, no existing CNAME): <https://developers.cloudflare.com/workers/configuration/routing/custom-domains/>
- Creating a tunnel and publishing an application: <https://developers.cloudflare.com/cloudflare-one/connections/connect-networks/get-started/create-remote-tunnel/>
- `cloudflared tunnel run` parameters (`TUNNEL_TOKEN`, `--no-autoupdate`): <https://developers.cloudflare.com/cloudflare-one/connections/connect-networks/configure-tunnels/cloudflared-parameters/run-parameters/>
- API token templates ("Edit Cloudflare Workers"): <https://developers.cloudflare.com/fundamentals/api/reference/template/>
- Cloudflare Containers disk ("All disk is ephemeral by default"): <https://developers.cloudflare.com/containers/platform-details/>
- DigitalOcean App Platform (no volumes, filesystem lost on deploy): <https://docs.digitalocean.com/products/app-platform/details/limits/>
- DigitalOcean backups (volumes not included): <https://docs.digitalocean.com/products/backups/details/limits/>
- DigitalOcean volume mount points: <https://docs.digitalocean.com/products/volumes/how-to/mount/>
- Run locally on 2026-10-12: `pnpm dlx wrangler@4.149.0 deploy --dry-run --config apps/mobile/wrangler.jsonc` from the repository root resolved `assets.directory` to `apps/mobile/dist`, and `npm exec` in the root failed with `EBADDEVENGINES`
