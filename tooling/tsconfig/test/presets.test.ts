import { execFile } from 'node:child_process';
import { normalize } from 'node:path';
import { fileURLToPath } from 'node:url';
import { promisify } from 'node:util';
import ts from 'typescript';
import { describe, expect, it } from 'vitest';

const run = promisify(execFile);
const local = (relative: string): string => fileURLToPath(new URL(relative, import.meta.url));

const presets = ['base', 'library', 'node-service'] as const;
const tsc6 = local('../node_modules/typescript/bin/tsc');
const tsc7 = local('../bin/tsc7.js');
const compilers = [
  ['TypeScript 6 (tsc)', tsc6],
  ['TypeScript 7 (tsc7)', tsc7],
] as const;

async function compile(compiler: string, ...args: string[]): Promise<{ code: number; out: string }> {
  try {
    const { stdout } = await run(process.execPath, [compiler, ...args]);
    return { code: 0, out: stdout };
  } catch (error) {
    const { code, stdout } = error as { code: number; stdout: string };
    return { code, out: stdout };
  }
}

describe('compilers', () => {
  it('keeps TypeScript 6.0.x as the resolvable typescript package', () => {
    expect(ts.version).toMatch(/^6\.0\./);
  });

  it('runs TypeScript 7 through tsc7', async () => {
    const { code, out } = await compile(tsc7, '--version');
    expect(code).toBe(0);
    expect(out).toMatch(/^Version 7\./);
  });
});

describe.each(presets)('preset %s', (preset) => {
  const fixture = local(`fixtures/${preset}.tsconfig.json`);

  it('is strict ESM without baseUrl or node10 resolution', () => {
    const parsed = ts.getParsedCommandLineOfConfigFile(fixture, undefined, {
      ...ts.sys,
      onUnRecoverableConfigFileDiagnostic: (diagnostic) => {
        throw new Error(ts.flattenDiagnosticMessageText(diagnostic.messageText, '\n'));
      },
    });
    expect(parsed?.errors).toEqual([]);
    const options = parsed?.options ?? {};
    expect(options.strict).toBe(true);
    expect(options.noUncheckedIndexedAccess).toBe(true);
    expect(options.module).toBe(ts.ModuleKind.NodeNext);
    expect(options.moduleResolution).toBe(ts.ModuleResolutionKind.NodeNext);
    expect(options.verbatimModuleSyntax).toBe(true);
    expect(options.baseUrl).toBeUndefined();
    expect(options.paths).toBeUndefined();
    // ${configDir} resolves against the extending tsconfig, not the preset.
    expect(normalize(options.outDir ?? '')).toBe(local('fixtures/dist'));
  });

  // A cold compiler start can take a few seconds on a busy machine.
  it.each(compilers)('reports the strict errors under %s', { timeout: 30_000 }, async (_name, compiler) => {
    const { code, out } = await compile(compiler, '--noEmit', '--pretty', 'false', '-p', fixture);
    expect(code).not.toBe(0);
    const errors = [...out.matchAll(/error (TS\d+)/g)].map((match) => match[1]).sort();
    expect(errors).toEqual(['TS2322', 'TS7006']);
  });
});
