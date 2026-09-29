import { computeSplit, newId } from '@finly/domain';
import { describe, expect, it } from 'vitest';
import { BillDraftInput, billDraftToSplitInput, CircleSettings, normalizePhone, OtpRequestInput } from './index.ts';

describe('boundary schemas', () => {
  it('normalizes Indonesian phone numbers to E.164', () => {
    expect(normalizePhone('0812-3456-7890')).toBe('+6281234567890');
    expect(normalizePhone('+62 812 3456 7890')).toBe('+6281234567890');
    expect(normalizePhone('6281234567890')).toBe('+6281234567890');
    expect(normalizePhone('12345')).toBeNull();
    expect(OtpRequestInput.parse({ channel: 'email', destination: ' Andi@Example.COM ' })).toEqual({ channel: 'email', destination: 'andi@example.com' });
    expect(OtpRequestInput.safeParse({ channel: 'phone', destination: 'abc' }).success).toBe(false);
  });

  it('parses a bill draft with defaults and feeds the split engine', () => {
    const a = newId();
    const b = newId();
    const draft = BillDraftInput.parse({
      title: 'Makan malam',
      occurredAt: '2026-09-28T12:00:00.000Z',
      participants: [
        { id: a, userId: newId() },
        { id: b, guestName: 'Dewi' },
      ],
      items: [{ id: newId(), name: 'Sate', unitPriceMinor: 5_000_000, assignments: [{ participantId: a }, { participantId: b }] }],
      charges: [{ id: newId(), kind: 'tax_pb1', rateBps: 1000 }],
      payers: [{ participantId: a, amountPaidMinor: 5_500_000 }],
    });
    expect(draft.currency).toBe('IDR');
    expect(draft.splitMode).toBe('by_item');
    const res = computeSplit(billDraftToSplitInput(draft));
    expect(res.totalMinor).toBe(5_500_000);
    expect(res.shares.map((s) => s.totalMinor)).toEqual([2_750_000, 2_750_000]);
  });

  it('rejects fractional rupiah and a participant without identity', () => {
    const base = { title: 'x', occurredAt: '2026-09-28T12:00:00.000Z' };
    expect(BillDraftInput.safeParse({ ...base, items: [{ id: newId(), name: 'a', unitPriceMinor: 150 }] }).success).toBe(false);
    expect(BillDraftInput.safeParse({ ...base, participants: [{ id: newId() }] }).success).toBe(false);
  });

  it('fills circle settings defaults', () => {
    expect(CircleSettings.parse({})).toEqual({
      defaultSplitMode: 'by_item',
      roundingUnit: 100,
      whoCanCreateBills: 'all_members',
      selfClaimDefault: false,
      reminderDays: [1, 3, 7],
      simplifyDebts: false,
    });
  });
});
