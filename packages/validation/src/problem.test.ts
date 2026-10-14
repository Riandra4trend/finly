import { describe, expect, it } from 'vitest';
import { PROBLEM_CODE, problemCodeForStatus } from './index.ts';
import { CAPTURE_PROBLEM_CODE } from './problem-codes-capture.ts';
import { COMMON_PROBLEM_CODE } from './problem-codes-common.ts';
import { IDENTITY_PROBLEM_CODE } from './problem-codes-identity.ts';
import { MONEY_PROBLEM_CODE } from './problem-codes-money.ts';
import { SOCIAL_PROBLEM_CODE } from './problem-codes-social.ts';

const GROUPS = [COMMON_PROBLEM_CODE, IDENTITY_PROBLEM_CODE, MONEY_PROBLEM_CODE, CAPTURE_PROBLEM_CODE, SOCIAL_PROBLEM_CODE];
const SNAKE_CASE = /^[a-z][a-z0-9]*(_[a-z0-9]+)*$/;

describe('problem codes', () => {
  it('names every code by its own value in snake_case', () => {
    for (const [key, code] of Object.entries(PROBLEM_CODE)) {
      expect(code).toMatch(SNAKE_CASE);
      expect(key).toBe(code.toUpperCase());
    }
  });

  it('keeps each code in exactly one group', () => {
    const total = GROUPS.reduce((sum, group) => sum + Object.keys(group).length, 0);
    expect(Object.keys(PROBLEM_CODE)).toHaveLength(total);
  });

  it('uses the names the app translates for the renamed codes', () => {
    expect(PROBLEM_CODE.UNAUTHENTICATED).toBe('unauthenticated');
    expect(PROBLEM_CODE.REQUEST_IN_PROGRESS).toBe('request_in_progress');
    expect(Object.values(PROBLEM_CODE)).not.toContain('unauthorized');
    expect(Object.values(PROBLEM_CODE)).not.toContain('idempotency_in_progress');
  });

  it('falls back by status when a response carries no code', () => {
    expect(problemCodeForStatus(401)).toBe(PROBLEM_CODE.UNAUTHENTICATED);
    expect(problemCodeForStatus(418)).toBe(PROBLEM_CODE.BAD_REQUEST);
    expect(problemCodeForStatus(500)).toBe(PROBLEM_CODE.INTERNAL_ERROR);
    expect(problemCodeForStatus(502)).toBe(PROBLEM_CODE.UNAVAILABLE);
    expect(problemCodeForStatus(522)).toBe(PROBLEM_CODE.UNAVAILABLE);
    expect(problemCodeForStatus(530)).toBe(PROBLEM_CODE.UNAVAILABLE);
    expect(problemCodeForStatus(0)).toBe(PROBLEM_CODE.INTERNAL_ERROR);
  });
});
