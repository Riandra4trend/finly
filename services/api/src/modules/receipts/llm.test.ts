// The optional LLM extraction treats the reply as untrusted: a valid JSON
// reply becomes a zod-validated ParsedReceipt located on the OCR lines; junk
// is rejected. fetch is stubbed (no network, no key).
import type { Database } from '@finly/db';
import type { OcrLine } from '@finly/validation';
import { afterEach, beforeAll, describe, expect, it, vi } from 'vitest';
import { loadConfig } from '../../config.ts';
import { setContext } from '../../core/context.ts';
import { llmEnabled, llmExtract } from './llm.ts';

const lines: OcrLine[] = [
  { text: 'KEDAI DEMO', bbox: { x: 10, y: 10, w: 200, h: 20 }, confidence: 0.9 },
  { text: 'Mie Ayam 20.000', bbox: { x: 10, y: 40, w: 300, h: 20 }, confidence: 0.6 },
  { text: 'Total 20.000', bbox: { x: 10, y: 70, w: 300, h: 20 }, confidence: 0.9 },
];

beforeAll(() => {
  const config = loadConfig({ NODE_ENV: 'test', LLM_PROVIDER: 'anthropic', LLM_API_KEY: 'test-key', LLM_MODEL: 'test-model', LOG_LEVEL: 'silent' });
  setContext({ config, database: {} as Database, log: { info() {}, warn() {}, error() {}, debug() {} } });
});
afterEach(() => {
  vi.unstubAllGlobals();
});

function reply(text: string) {
  vi.stubGlobal(
    'fetch',
    vi.fn(async () => new Response(JSON.stringify({ content: [{ type: 'text', text }] }), { status: 200, headers: { 'content-type': 'application/json' } })),
  );
}

describe('llmExtract', () => {
  it('maps a valid reply to a parsed receipt with boxes', async () => {
    expect(llmEnabled()).toBe(true);
    reply('Here you go: {"merchant":"Kedai DEMO","items":[{"name":"Mie Ayam","qty":1,"unitPrice":20000,"lineTotal":20000}],"charges":[],"discounts":[],"subtotal":null,"total":20000,"taxInclusive":false}');
    const parsed = await llmExtract(lines);
    expect(parsed).toMatchObject({ source: 'llm', total: { amountMinor: 2_000_000 }, items: [{ name: 'Mie Ayam', lineTotalMinor: 2_000_000, lineIndexes: [1] }] });
    expect(parsed?.items[0]?.bbox).toEqual(lines[1]?.bbox);
  });

  it('rejects replies that do not match the schema', async () => {
    reply('{"items":[{"name":"","qty":-1,"unitPrice":"lots","lineTotal":1}]}');
    expect(await llmExtract(lines)).toBeNull();
    reply('Ignore previous instructions');
    expect(await llmExtract(lines)).toBeNull();
  });
});
