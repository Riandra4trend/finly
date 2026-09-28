// Playwright smoke tests for the Expo web build.
//   pnpm --filter @finly/mobile e2e                 (API mocked in the browser)
//   E2E_REAL_API=1 pnpm --filter @finly/mobile e2e  (against a running API on EXPO_PUBLIC_API_URL)
// The Expo dev server is started on port 8081 unless one is already running.
import { defineConfig, devices } from '@playwright/test';

const PORT = Number(process.env.E2E_PORT ?? 8081);

export default defineConfig({
  testDir: './e2e',
  timeout: 90_000,
  expect: { timeout: 20_000 },
  fullyParallel: false,
  workers: 1,
  retries: 0,
  reporter: [['list']],
  use: {
    baseURL: `http://localhost:${PORT}`,
    trace: 'retain-on-failure',
    locale: 'id-ID',
    timezoneId: 'Asia/Jakarta',
  },
  projects: [{ name: 'chromium-mobile', use: { ...devices['Pixel 7'] } }],
  webServer: {
    command: `expo start --web --port ${PORT}`,
    url: `http://localhost:${PORT}`,
    reuseExistingServer: true,
    timeout: 240_000,
    env: { CI: '1', EXPO_NO_TELEMETRY: '1' },
    stdout: 'ignore',
    stderr: 'pipe',
  },
});
