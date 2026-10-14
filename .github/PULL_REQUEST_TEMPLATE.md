## Type

<!-- one: new feat | refactor | fix | chore -->

- [ ] New feature / Refactor / Bug fix / Chore

## Summary

<!-- One short paragraph: what this PR does and why. Keep it concise; this is what appears in reports. -->

## Changelog

<!-- Human-readable, one verb-leading bullet per line. No implementation detail. For reporting. -->

- Added ...
- Refactored ...
- Fixed ...

## Migration / Env

<!-- Schema, env vars, or infra changes required. Write "None" if not applicable. -->

- [ ] Database schema change
  - [ ] It only adds tables or columns, which the schema bootstrap applies at start; a removal follows [schema changes](../docs/operations/deployment.md#schema-changes)
- [ ] New or renamed env vars (documented in `services/api/.env.example` or `apps/mobile/.env.example`, and added to `globalPassThroughEnv` in `turbo.json` when a turbo task reads them)
- [ ] Infra / config change (`docs/operations/deployment.md` updated)
- [ ] None

Notes: ...

## Breaking Changes / Feature Impact

<!-- Behavior that changes for existing users/callers, or a new capability unlocked. Write "None" if not applicable. -->

- None

## Version

<!-- Every PR bumps the root package.json version: patch for fix/chore/docs, minor for feature/refactor, major for breaking. It is what the API serves at /health and the web build at /health.json. -->

- [ ] Root `package.json` version bumped: `0.0.0` -> `0.0.0`

## Verification

- [ ] `pnpm verify` passes (typecheck, lint, test and build in every package)
- [ ] `pnpm --filter @finly/i18n check` passes (id and en have the same keys, and every problem code has a message)

## Follow-up

<!-- Anything intentionally out of scope. Write "None" if not applicable. -->
