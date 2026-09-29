#!/usr/bin/env node
// TypeScript 7.0.2 for fast `--noEmit` checks only (ADR-003, ADR-070).
// Both compilers publish a bin named `tsc`, and pnpm links the higher version
// when a package depends on both, so TypeScript 7 gets its own command here and
// `tsc` in every other package stays the authoritative TypeScript 6.0.x.
import { createRequire } from 'node:module';
import { pathToFileURL } from 'node:url';

const require = createRequire(import.meta.url);
const manifest = pathToFileURL(require.resolve('typescript-7/package.json'));
await import(new URL('bin/tsc', manifest).href);
