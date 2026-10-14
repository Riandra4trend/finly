// ESLint for the Expo app: Expo's recommended flat config plus Finly rules.
const { defineConfig } = require('eslint/config');
const expoConfig = require('eslint-config-expo/flat');

module.exports = defineConfig([
  expoConfig,
  {
    ignores: ['dist/*', '.expo/*', 'web-build/*', 'playwright-report/*', 'test-results/*'],
  },
  {
    rules: {
      // ADR-021: navigate with expo-router only (full hrefs, Redirect).
      'no-restricted-imports': [
        'error',
        {
          patterns: [{ group: ['@react-navigation/*'], message: 'Import navigation APIs from expo-router (ADR-021).' }],
        },
      ],
      // Logs must never carry amounts, names or captured text; log through src/lib/log.ts (log, reportError),
      // which writes structured lines with the secrets and personal data scrubbed.
      'no-console': 'error',
    },
  },
  {
    // The structured logger is the one place that writes to the console.
    files: ['src/lib/log.ts'],
    rules: { 'no-console': 'off' },
  },
]);
