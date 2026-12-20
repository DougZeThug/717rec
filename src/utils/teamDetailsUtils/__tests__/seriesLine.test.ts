import { describe, expect, it } from 'vitest';

import { formatSeriesLine } from '../seriesLine';

describe('formatSeriesLine', () => {
  it('says who leads from the member side, decided matches only', () => {
    expect(formatSeriesLine({ myWins: 4, theirWins: 2 })).toEqual({
      printed: 'Series: you lead 4–2 (decided matches)',
      spoken: 'Series: you lead, 4 wins to 2 losses. Ties are not counted.',
    });
    expect(formatSeriesLine({ myWins: 1, theirWins: 3 })).toEqual({
      printed: 'Series: they lead 3–1 (decided matches)',
      spoken: 'Series: they lead, 1 win to 3 losses. Ties are not counted.',
    });
  });

  it('calls an even series level', () => {
    expect(formatSeriesLine({ myWins: 2, theirWins: 2 })?.printed).toBe(
      'Series: level 2–2 (decided matches)'
    );
  });

  it('uses the singular for one loss and one win', () => {
    expect(formatSeriesLine({ myWins: 2, theirWins: 1 })?.spoken).toBe(
      'Series: you lead, 2 wins to 1 loss. Ties are not counted.'
    );
    expect(formatSeriesLine({ myWins: 0, theirWins: 3 })?.spoken).toBe(
      'Series: they lead, 0 wins to 3 losses. Ties are not counted.'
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
    expect(formatSeriesLine({ myWins: 3, theirWins: 0 })?.printed).toBe(
      'Series: you lead 3–0 (decided matches)'
    );
  });
});
