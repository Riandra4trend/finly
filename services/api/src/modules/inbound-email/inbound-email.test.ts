// Critical tests (capture-channels): email sender allowlist and unverified
// handling. Mail to unknown addresses or from unknown sender domains is
// dropped without a trace; mail from an allowlisted (DEMO) domain without an
// aligned DKIM pass is kept as "unverified" and never auto-confirmed.
import { generateKeyPairSync } from 'node:crypto';
import { captureCandidates, emailForwardingSetups, inboundEmails } from '@finly/db';
import type { CaptureCandidateInput } from '@finly/validation';
import { eq } from 'drizzle-orm';
import { dkimSign } from 'mailauth';
import { afterAll, beforeAll, beforeEach, describe, expect, it } from 'vitest';
import { purgeExpiredRawEmails } from '../../jobs/inbound-email-retention.ts';
import { createTestApp, type TestApp, type TestUser } from '../../test/helpers.ts';
import { setDnsResolverForTest } from './authenticate.ts';
import { demoMail } from './fixtures.ts';
import { setIngestForTest } from './ingest.ts';
import { resetServerRegistryCache } from './registry.ts';
import { setChannelSettingsForTest } from './settings.ts';
import { ensureDemoSources } from '../captures/lib.ts';

const SECRET = 'test-inbound-secret-0123456789';

function makeKey() {
  const { privateKey, publicKey } = generateKeyPairSync('rsa', { modulusLength: 2048 });
  return {
    privateKey: privateKey.export({ type: 'pkcs8', format: 'pem' }).toString(),
    txt: `v=DKIM1; k=rsa; p=${publicKey.export({ type: 'spki', format: 'der' }).toString('base64')}`,
  };
}

const bankKey = makeKey();
const attackerKey = makeKey();
const DNS: Record<string, string> = {
  'sel._domainkey.demo-bank.example': bankKey.txt,
  'sel._domainkey.attacker.example': attackerKey.txt,
};

async function sign(raw: string, domain: string, privateKey: string): Promise<string> {
  const key = { signingDomain: domain, selector: 'sel', privateKey };
  // mailauth signs with signatureData; its typings also require the top-level fields.
  const result = await dkimSign(raw, { ...key, signatureData: [key] });
  expect(result.signatures).toContain('DKIM-Signature');
  expect(result.errors).toEqual([]);
  return result.signatures + raw;
}

describe('inbound email: sender allowlist and verification', () => {
  let t: TestApp;
  let andi: TestUser;
  let address: string;
  const calls: { userId: string; inputs: readonly CaptureCandidateInput[]; verified: boolean | undefined; autoConfirm: boolean | undefined }[] = [];

  beforeAll(async () => {
    t = await createTestApp();
    setChannelSettingsForTest({ webhookSecret: SECRET });
    setDnsResolverForTest(async (name, type) => {
      const record = type === 'TXT' ? DNS[name.toLowerCase()] : undefined;
      if (!record) throw Object.assign(new Error('not found'), { code: 'ENOTFOUND' });
      return [[record]];
    });
    setIngestForTest(async (userId, inputs, options) => {
      calls.push({ userId, inputs, verified: options.verified, autoConfirm: options.autoConfirm });
      return inputs.map((c) => ({ clientId: c.clientId, candidateId: c.clientId, status: 'created' as const, dedupeGroupId: null }));
    });
    await ensureDemoSources(t.database.db);
    resetServerRegistryCache();
    andi = await t.createUser({ displayName: 'Andi' });
    const res = await t.app.inject({ method: 'GET', url: '/v1/capture/email', headers: andi.headers });
    expect(res.statusCode).toBe(200);
    address = res.json().address;
    expect(address).toMatch(/^[a-z2-7]{16}@inbound\.finly\.local$/);
    expect(res.json().allowedSenders.map((s: { sourceCode: string }) => s.sourceCode)).toContain('demo_bank');
  });

  afterAll(async () => {
    setIngestForTest(null);
    setDnsResolverForTest(null);
    setChannelSettingsForTest({});
    await t.close();
  });

  beforeEach(() => {
    calls.length = 0;
  });

  const deliver = (raw: string, headers: Record<string, string> = {}) =>
    t.app.inject({
      method: 'POST',
      url: '/webhooks/inbound-email',
      headers: { 'content-type': 'message/rfc822', 'x-finly-inbound-secret': SECRET, ...headers },
      payload: raw,
    });

  const storedCount = async () => (await t.database.db.select({ id: inboundEmails.id }).from(inboundEmails)).length;

  it('rejects webhook calls without the shared secret', async () => {
    const res = await t.app.inject({ method: 'POST', url: '/webhooks/inbound-email', headers: { 'content-type': 'message/rfc822' }, payload: demoMail({ to: address }) });
    expect(res.statusCode).toBe(401);
    expect(await storedCount()).toBe(0);
  });

  it('drops mail from a sender domain that is not on the registry allowlist, storing nothing', async () => {
    const before = await storedCount();
    const res = await deliver(demoMail({ to: address, from: 'promo@unknown-shop.example' }));
    expect(res.statusCode).toBe(202);
    expect(res.json()).toMatchObject({ outcome: 'dropped', reason: 'sender_not_allowed' });
    expect(await storedCount()).toBe(before);
    expect(calls).toHaveLength(0);
  });

  it('drops mail from a lookalike domain that only ends with the allowed name', async () => {
    const res = await deliver(demoMail({ to: address, from: 'notifikasi@evil-demo-bank.example' }));
    expect(res.json()).toMatchObject({ outcome: 'dropped', reason: 'sender_not_allowed' });
    expect(calls).toHaveLength(0);
  });

  it('drops mail to an address that does not exist or was rotated', async () => {
    const res = await deliver(demoMail({ to: 'aaaaaaaaaaaaaaaa@inbound.finly.local' }));
    expect(res.json()).toMatchObject({ outcome: 'dropped', reason: 'unknown_recipient' });
    expect(calls).toHaveLength(0);
  });

  it('keeps allowlisted mail without DKIM as unverified: parsed, never auto-confirmed, raw encrypted with a 7-day deadline', async () => {
    const res = await deliver(demoMail({ to: address }));
    expect(res.json()).toMatchObject({ outcome: 'accepted', verified: false, status: 'parsed' });
    expect(calls).toHaveLength(1);
    expect(calls[0]).toMatchObject({ userId: andi.id, verified: false, autoConfirm: false });
    const candidate = calls[0]!.inputs[0]!;
    expect(candidate).toMatchObject({ channel: 'email', sourceCode: 'demo_bank', direction: 'out', amountMinor: 12_500_000, reference: 'DMB12345678', accountHint: '1234' });
    const [row] = await t.database.db.select().from(inboundEmails).where(eq(inboundEmails.id, res.json().emailId));
    expect(row?.verified).toBe(false);
    expect(row?.rawEnc).toMatch(/^v1\./);
    expect(row?.rawEnc).not.toContain('KOPI');
    const days = (row!.rawExpiresAt!.getTime() - row!.receivedAt.getTime()) / 86_400_000;
    expect(days).toBeCloseTo(7, 5);
  });

  it('marks mail verified only when DKIM passes for the From domain', async () => {
    const signed = await sign(demoMail({ to: address }), 'demo-bank.example', bankKey.privateKey);
    const res = await deliver(signed);
    expect(res.json()).toMatchObject({ outcome: 'accepted', verified: true });
    expect(calls[0]).toMatchObject({ verified: true, autoConfirm: true });
  });

  it('does not trust a valid DKIM signature of another domain (not aligned)', async () => {
    const signed = await sign(demoMail({ to: address }), 'attacker.example', attackerKey.privateKey);
    const res = await deliver(signed);
    expect(res.json()).toMatchObject({ outcome: 'accepted', verified: false });
    expect(calls[0]).toMatchObject({ verified: false, autoConfirm: false });
  });

  it('treats a tampered signed mail as unverified', async () => {
    const signed = await sign(demoMail({ to: address }), 'demo-bank.example', bankKey.privateKey);
    const res = await deliver(signed.replace('125,000.00', '925,000.00'));
    expect(res.json()).toMatchObject({ outcome: 'accepted', verified: false });
  });

  it('processes a re-delivered message once', async () => {
    const raw = demoMail({ to: address, messageId: 'same-message-1' });
    expect((await deliver(raw)).json().outcome).toBe('accepted');
    expect((await deliver(raw)).json().outcome).toBe('duplicate');
    expect(calls).toHaveLength(1);
  });

  it('accepts the Amazon SES (SNS action) shape with base64 content', async () => {
    const raw = demoMail({ to: 'someone@else.example' });
    const message = { notificationType: 'Received', receipt: { recipients: [address], action: { type: 'SNS', encoding: 'BASE64' } }, content: Buffer.from(raw).toString('base64') };
    const res = await t.app.inject({
      method: 'POST',
      url: `/webhooks/inbound-email/ses?token=${SECRET}`,
      headers: { 'content-type': 'text/plain; charset=UTF-8' },
      payload: JSON.stringify({ Type: 'Notification', Message: JSON.stringify(message) }),
    });
    expect(res.statusCode).toBe(202);
    expect(res.json()).toMatchObject({ outcome: 'accepted', verified: false });
  });

  it('stops accepting mail at the old address after rotation', async () => {
    const old = address;
    const res = await t.app.inject({ method: 'POST', url: '/v1/capture/email/rotate', headers: andi.headers });
    address = res.json().address;
    expect(address).not.toBe(old);
    expect((await deliver(demoMail({ to: old }))).json()).toMatchObject({ outcome: 'dropped', reason: 'unknown_recipient' });
    expect((await deliver(demoMail({ to: address }))).json()).toMatchObject({ outcome: 'accepted' });
  });

  it('purges the raw email after its retention deadline', async () => {
    const res = await deliver(demoMail({ to: address }));
    const id = res.json().emailId as string;
    await t.database.db.update(inboundEmails).set({ rawExpiresAt: new Date(Date.now() - 1000) }).where(eq(inboundEmails.id, id));
    expect(await purgeExpiredRawEmails()).toBeGreaterThanOrEqual(1);
    const [row] = await t.database.db.select().from(inboundEmails).where(eq(inboundEmails.id, id));
    expect(row?.rawEnc).toBeNull();
    expect(row?.rawPurgedAt).not.toBeNull();
  });

  it('end to end with the capture pipeline: unverified mail becomes a pending, unverified candidate', async () => {
    setIngestForTest(null);
    try {
      const res = await deliver(demoMail({ to: address, messageId: 'e2e-pipeline-1' }));
      expect(res.json()).toMatchObject({ outcome: 'accepted', verified: false, status: 'parsed' });
      const candidateId = res.json().results[0].candidateId as string;
      const [row] = await t.database.db.select().from(captureCandidates).where(eq(captureCandidates.id, candidateId));
      expect(row).toMatchObject({ userId: andi.id, channel: 'email', verified: false, status: 'pending', amountMinor: 12_500_000, direction: 'out' });
    } finally {
      setIngestForTest(async (userId, inputs, options) => {
        calls.push({ userId, inputs, verified: options.verified, autoConfirm: options.autoConfirm });
        return inputs.map((c) => ({ clientId: c.clientId, candidateId: c.clientId, status: 'created' as const, dedupeGroupId: null }));
      });
    }
  });

  describe('forwarding confirmation (flagged)', () => {
    const confirmationMail = (to: string) =>
      demoMail({ to, from: 'confirm@forwarding.demo-mail.example', subject: 'Konfirmasi penerusan DEMO #482913577', body: 'Kode konfirmasi: 482913577\r\nBuka https://confirm.demo-mail.example/c?x=1 atau https://phish.example/x' });

    it('with the flag off, confirmation mail is dropped like any unknown sender and the route is disabled', async () => {
      setChannelSettingsForTest({ webhookSecret: SECRET, confirmationDetection: false });
      expect((await deliver(confirmationMail(address))).json()).toMatchObject({ outcome: 'dropped', reason: 'sender_not_allowed' });
      const res = await t.app.inject({ method: 'GET', url: '/v1/capture/email/confirmation', headers: andi.headers });
      expect(res.statusCode).toBe(403);
      expect(res.json().code).toBe('feature_disabled');
    });

    it('with the flag on, needs DKIM for the configured sender and shows only allowlisted links', async () => {
      setChannelSettingsForTest({
        webhookSecret: SECRET,
        confirmationDetection: true,
        confirmationSenders: ['forwarding.demo-mail.example'],
        confirmationLinkHosts: ['confirm.demo-mail.example'],
      });
      DNS['sel._domainkey.forwarding.demo-mail.example'] = bankKey.txt;
      expect((await deliver(confirmationMail(address))).json()).toMatchObject({ outcome: 'dropped', reason: 'confirmation_unverified' });
      const signed = await sign(confirmationMail(address), 'forwarding.demo-mail.example', bankKey.privateKey);
      expect((await deliver(signed)).json()).toMatchObject({ outcome: 'confirmation' });
      expect(calls).toHaveLength(0);
      const res = await t.app.inject({ method: 'GET', url: '/v1/capture/email/confirmation', headers: andi.headers });
      expect(res.json()).toMatchObject({ code: '482913577', link: 'https://confirm.demo-mail.example/c?x=1' });
      const [row] = await t.database.db.select().from(emailForwardingSetups).where(eq(emailForwardingSetups.userId, andi.id));
      expect(row?.confirmationCode).not.toContain('482913577');
      setChannelSettingsForTest({ webhookSecret: SECRET });
    });
  });
});
