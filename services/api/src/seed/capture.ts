// Capture seed step: the DEMO capture sources (Bank DEMO, Dompet DEMO) and a
// few pending DEMO captures in Andi's Review Inbox, parsed from the DEMO
// fixtures with the same pipeline the phone runs. Idempotent: sources upsert
// by code and captures use fixed client ids (a replay is a duplicate).
import { users } from '@finly/db';
import { DEMO_FIXTURES, DEMO_TEMPLATES, parseCapture, renderDemoText, toCandidateInput, type RegistrySource } from '@finly/parsers';
import { CaptureCandidateInput } from '@finly/validation';
import { eq } from 'drizzle-orm';
import { db } from '../core/db.ts';
import { defineSeed } from '../core/module.ts';
import { ingestCandidates } from '../modules/captures/ingest.ts';
import { demoAllowed, ensureDemoSources, loadSources } from '../modules/captures/lib.ts';

const SEEDED: readonly { fixture: string; clientId: string; hoursAgo: number }[] = [
  { fixture: 'wallet_qris', clientId: '0199a000-0000-7000-8000-00000000c001', hoursAgo: 2 },
  { fixture: 'unknown_format', clientId: '0199a000-0000-7000-8000-00000000c002', hoursAgo: 26 },
];

export default defineSeed({
  name: 'capture',
  async run() {
    if (!demoAllowed()) return;
    await ensureDemoSources(db);
    const [andi] = await db.select({ id: users.id }).from(users).where(eq(users.username, 'andi')).limit(1);
    if (!andi) return;
    const sources: RegistrySource[] = [...(await loadSources()).values()].map((s) => ({
      code: s.code,
      name: s.name,
      kind: s.kind,
      androidPackages: s.androidPackages,
      emailSenderDomains: [],
      verified: s.verifiedBy.length > 0,
      isDemo: s.isDemo,
      enabled: s.enabled,
    }));
    const inputs = [];
    for (const s of SEEDED) {
      const f = DEMO_FIXTURES.find((x) => x.id === s.fixture);
      if (!f) continue;
      const at = new Date(Date.now() - s.hoursAgo * 3_600_000);
      const text = renderDemoText(f.text, at);
      const out = parseCapture({ text, title: f.title, channel: f.channel, sourceCode: f.sourceCode || null, receivedAt: at.toISOString() }, { sources, templates: [...DEMO_TEMPLATES] });
      if (out.status !== 'parsed') continue;
      const lowConfidence = out.parsed.method === 'heuristic';
      inputs.push(
        CaptureCandidateInput.parse(
          toCandidateInput(out.parsed, { clientId: s.clientId, channel: f.channel, receivedAt: at.toISOString(), sourceCode: f.sourceCode || null, rawText: lowConfidence ? text : null }),
        ),
      );
    }
    if (inputs.length) await ingestCandidates(andi.id, inputs, { autoConfirm: false });
  },
});
