// Capture seed step: disabled, unverified sources for registry banks without a
// verified package; the DEMO capture sources (Bank DEMO, Dompet DEMO) and a
// few pending DEMO captures in Andi's Review Inbox, parsed from the DEMO
// fixtures with the same pipeline the phone runs. Idempotent: sources upsert
// by code and captures use fixed client ids (a replay is a duplicate).
import { users } from '@finly/db';
import { DEMO_FIXTURES, parseCapture, renderDemoText, toCandidateInput } from '@finly/parsers';
import { CaptureCandidateInput } from '@finly/validation';
import { eq } from 'drizzle-orm';
import { db } from '../core/db.ts';
import { defineSeed } from '../core/module.ts';
import { ingestCandidates } from '../modules/captures/ingest.ts';
import { demoAllowed, ensureDemoSources, ensureUnverifiedSources, registryForParsing } from '../modules/captures/lib.ts';

const SEEDED: readonly { fixture: string; clientId: string; hoursAgo: number }[] = [
  { fixture: 'wallet_qris', clientId: '0199a000-0000-7000-8000-00000000c001', hoursAgo: 2 },
  { fixture: 'unknown_format', clientId: '0199a000-0000-7000-8000-00000000c002', hoursAgo: 26 },
];

export default defineSeed({
  name: 'capture',
  async run() {
    await ensureUnverifiedSources(db);
    if (!demoAllowed()) return;
    await ensureDemoSources(db);
    const [andi] = await db.select({ id: users.id }).from(users).where(eq(users.username, 'andi')).limit(1);
    if (!andi) return;
    const registry = await registryForParsing();
    const inputs = [];
    for (const s of SEEDED) {
      const f = DEMO_FIXTURES.find((x) => x.id === s.fixture);
      if (!f) continue;
      const at = new Date(Date.now() - s.hoursAgo * 3_600_000);
      const text = renderDemoText(f.text, at);
      const out = parseCapture({ text, title: f.title, channel: f.channel, sourceCode: f.sourceCode || null, receivedAt: at.toISOString() }, registry);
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
