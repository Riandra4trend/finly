// Verified templates and their samples against the capture sources a running
// database holds: a template whose source code, package or sender domain is
// not one of CAPTURE_SOURCE_SEED's verified identifiers would pass the corpus
// test in @finly/parsers and still never apply in production.
import { CAPTURE_SOURCE_SEED } from '@finly/db';
import { DEMO_SOURCES, DEMO_TEMPLATES, VERIFIED_TEMPLATES } from '@finly/parsers';
import { sourceMismatches, type TVerifiedSource } from '@finly/parsers/corpus';
import { VERIFIED_SAMPLES } from '@finly/parsers/samples';
import { describe, expect, it } from 'vitest';

import { DEMO_EMAIL_SENDERS } from '../inbound-email/registry.ts';

describe('verified templates and samples name real capture sources', () => {
  it('every verified template and sample uses a seeded source and its verified packages and sender domains', () => {
    expect(sourceMismatches(VERIFIED_TEMPLATES, VERIFIED_SAMPLES, CAPTURE_SOURCE_SEED)).toEqual([]);
  });

  it('the DEMO templates belong to the DEMO sources the API registers', () => {
    const demo = DEMO_SOURCES.map(
      (s): TVerifiedSource => ({ code: s.code, androidPackages: [], emailSenderDomains: DEMO_EMAIL_SENDERS.find((d): boolean => d.sourceCode === s.code)?.domains ?? [] }),
    );
    expect(DEMO_TEMPLATES.length).toBeGreaterThan(0);
    expect(sourceMismatches(DEMO_TEMPLATES, [], demo)).toEqual([]);
  });
});
