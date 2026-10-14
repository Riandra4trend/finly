import { describe, expect, it } from 'vitest';

import { barRatios, CHANGE_TONE, changeText, changeTone, shareText } from './format';

describe('report formatting', () => {
  it('shows whole percents from 10 % and one decimal below, in the locale', (): void => {
    expect(shareText(5233, 'id')).toBe('52%');
    expect(shareText(860, 'id')).toBe('8,6%');
    expect(shareText(860, 'en')).toBe('8.6%');
    expect(shareText(700, 'id')).toBe('7%');
    expect(shareText(0, 'id')).toBe('0%');
  });

  it('signs the change and judges it by kind', (): void => {
    expect(changeText(6)).toBe('+6%');
    expect(changeText(-12)).toBe('-12%');
    expect(changeTone('expense', 6)).toBe(CHANGE_TONE.BAD);
    expect(changeTone('expense', -6)).toBe(CHANGE_TONE.GOOD);
    expect(changeTone('income', 20)).toBe(CHANGE_TONE.GOOD);
    expect(changeTone('income', null)).toBe(CHANGE_TONE.NEUTRAL);
  });

  it('scales bars to the largest share', (): void => {
    expect(barRatios([5200, 2600, 0])).toEqual([1, 0.5, 0]);
    expect(barRatios([10_000, 1])[1]).toBe(0.04);
    expect(barRatios([])).toEqual([]);
  });
});
