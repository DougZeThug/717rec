import { describe, expect, it } from 'vitest';

import { formatSeriesLine } from '../seriesLine';

describe('formatSeriesLine', () => {
  it('says who leads from the member side, decided matches only', () => {
    expect(formatSeriesLine({ myWins: 4, theirWins: 2 })).toEqual({
      printed: 'You lead the series 4–2.',
      spoken: 'You lead the series, 4 wins to 2 losses.',
    });
    // The leader's number comes first.
    expect(formatSeriesLine({ myWins: 1, theirWins: 3 })).toEqual({
      printed: 'They lead the series 3–1.',
      spoken: 'They lead the series, 1 win to 3 losses.',
    });
  });

  it('calls an even series even', () => {
    expect(formatSeriesLine({ myWins: 3, theirWins: 3 })).toEqual({
      printed: 'The series is even, 3–3.',
      spoken: 'The series is even, 3 wins to 3 losses.',
    });
  });

  // The list of tickets says once that ties are left out, not every line.
  it('leaves the ties note off the line', () => {
    expect(formatSeriesLine({ myWins: 4, theirWins: 2 })?.spoken).not.toMatch(/tie/i);
  });

  it('uses the singular for one loss and one win', () => {
    expect(formatSeriesLine({ myWins: 2, theirWins: 1 })?.spoken).toBe(
      'You lead the series, 2 wins to 1 loss.'
    );
    expect(formatSeriesLine({ myWins: 0, theirWins: 3 })?.spoken).toBe(
      'They lead the series, 0 wins to 3 losses.'
    );
  });

  // One or two results do not make a rivalry (MIN_MATCHES = 3).
  it('says nothing below three decided meetings, or with no record', () => {
    expect(formatSeriesLine({ myWins: 2, theirWins: 0 })).toBeNull();
    expect(formatSeriesLine({ myWins: 1, theirWins: 1 })).toBeNull();
    expect(formatSeriesLine({ myWins: 0, theirWins: 0 })).toBeNull();
    // No meetings at all: the head-to-head lookup gives null or undefined.
    for (const noRecord of [null, undefined]) expect(formatSeriesLine(noRecord)).toBeNull();
  });

  it('starts at exactly three decided meetings', () => {
    expect(formatSeriesLine({ myWins: 3, theirWins: 0 })?.printed).toBe('You lead the series 3–0.');
  });
});
