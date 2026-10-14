import { existsSync, readFileSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { parseEnv } from 'node:util';

const APP_DIR = fileURLToPath(new URL('..', import.meta.url));
const ROOT_PACKAGE = fileURLToPath(new URL('../../../package.json', import.meta.url));
const HEADERS_FILE = join(APP_DIR, 'public', '_headers');
const DIST_DIR = join(APP_DIR, 'dist');
const HEALTH_FILE = join(DIST_DIR, 'health.json');
const API_URL_KEY = 'EXPO_PUBLIC_API_URL';
const ENV_FILES = ['.env.production.local', '.env.local', '.env.production', '.env'];
const SECURE_PROTOCOL = 'https:';
const SOCKET_PROTOCOL = 'wss:';
const CSP_HEADER = 'content-security-policy:';
const SERVICE = 'finly-web';
const STATUS_OK = 'ok';
const COMMAND = { CHECK: 'check', HEALTH: 'health' };
const PREFIX = 'web build:';
const EXAMPLE_URL = 'https://finly-api.weaveward.com';

const fail = (message) => {
  console.error(`${PREFIX} ${message}`);
  process.exit(1);
};

const envFileValue = (key) =>
  ENV_FILES.map((file) => join(APP_DIR, file))
    .filter((path) => existsSync(path))
    .map((path) => parseEnv(readFileSync(path, 'utf8'))[key])
    .find((value) => value !== undefined);

const apiUrlSetting = () => (process.env[API_URL_KEY] ?? envFileValue(API_URL_KEY) ?? '').trim();

const parseUrl = (value) => {
  try {
    return new URL(value);
  } catch {
    return null;
  }
};

const workspaceVersion = () => {
  const { version } = JSON.parse(readFileSync(ROOT_PACKAGE, 'utf8'));
  return typeof version === 'string' && version !== '' ? version : null;
};

const contentSecurityPolicy = () =>
  readFileSync(HEADERS_FILE, 'utf8')
    .split(/\r?\n/)
    .map((line) => line.trim())
    .find((line) => line.toLowerCase().startsWith(CSP_HEADER)) ?? '';

const checkApiUrl = () => {
  const value = apiUrlSetting();
  if (value === '') {
    fail(`${API_URL_KEY} is not set. Set it to the https origin of the API, for example ${EXAMPLE_URL}, in the shell or apps/mobile/.env.production.`);
  }
  const url = parseUrl(value);
  if (url === null) fail(`${API_URL_KEY} is not a valid URL: "${value}".`);
  if (url.protocol !== SECURE_PROTOCOL) fail(`${API_URL_KEY} must use https, got "${value}". Browsers block plain http calls from an https page.`);
  const policy = contentSecurityPolicy();
  const missing = [`${SECURE_PROTOCOL}//${url.host}`, `${SOCKET_PROTOCOL}//${url.host}`].filter((source) => !policy.includes(source));
  if (missing.length > 0) fail(`the Content-Security-Policy in apps/mobile/public/_headers does not allow ${missing.join(' and ')}. Add them to connect-src (and img-src for the https origin).`);
  return url.origin;
};

const check = () => {
  const origin = checkApiUrl();
  const version = workspaceVersion();
  if (version === null) fail('the root package.json has no "version". The web build serves it at /health.json; add it (and bump it with every change).');
  console.log(`${PREFIX} API ${origin}, version ${version}`);
};

const health = () => {
  if (!existsSync(DIST_DIR)) fail('apps/mobile/dist does not exist. Run expo export first.');
  const version = workspaceVersion();
  if (version === null) fail('the root package.json has no "version".');
  writeFileSync(HEALTH_FILE, `${JSON.stringify({ service: SERVICE, status: STATUS_OK, version }, null, 2)}\n`);
  console.log(`${PREFIX} wrote dist/health.json (version ${version})`);
};

const command = process.argv[2];
if (command === COMMAND.CHECK) check();
else if (command === COMMAND.HEALTH) health();
else fail(`unknown command "${command ?? ''}". Use "${COMMAND.CHECK}" before expo export or "${COMMAND.HEALTH}" after it.`);
