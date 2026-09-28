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
      // Logs must never carry amounts, names or captured text; use console.warn/error with ids only.
      'no-console': ['warn', { allow: ['warn', 'error'] }],
    },
  },
]);
