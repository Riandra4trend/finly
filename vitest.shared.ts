import { defineConfig } from 'vitest/config';

// The one vitest configuration for every TypeScript package (ADR-003, ADR-070).
// A package's vitest.config.ts re-exports it, or combines it with mergeConfig
// when the package needs more, such as a DOM environment.
export default defineConfig({
  test: {
    // Only sources and tests, never compiled copies of tests in dist/.
    include: ['{src,test}/**/*.test.{ts,tsx}'],
    environment: 'node',
    // A committed `.only` would silently skip every other test in `pnpm verify`.
    allowOnly: false,
    restoreMocks: true,
    unstubEnvs: true,
    unstubGlobals: true,
  },
});
