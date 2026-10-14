// Unit tests for pure modules (money, parsers, formatting) and for native
// adapters with their platform module mocked. Screens are covered by the
// Playwright tests in e2e/. "@/" resolves to src/, as in the app.
import { fileURLToPath } from 'node:url';
import { defineConfig, mergeConfig } from 'vitest/config';

import shared from '../../vitest.shared.ts';

export default mergeConfig(shared, defineConfig({ resolve: { alias: { '@': fileURLToPath(new URL('./src', import.meta.url)) } } }));
