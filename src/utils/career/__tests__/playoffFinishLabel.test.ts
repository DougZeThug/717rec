import { describe, expect, it } from 'vitest';

import { playoffFinishLabel } from '../playoffFinishLabel';

const finish = (rank: number, champion = false, runner_up = false) => ({
  rank,
  season_name: 'Fall 2026',
  division_name: 'Competitive',
  champion,
  runner_up,
});

describe('playoffFinishLabel', () => {
  it('names a title and a runner-up from the stored flags', () => {
    expect(playoffFinishLabel(finish(1, true))).toBe('Champion');
    expect(playoffFinishLabel(finish(2, false, true))).toBe('Runner-up');
  });

  // The Championships count reads the flag, so the word must too.
  it('lets the flags win over a stored place that disagrees', () => {
    expect(playoffFinishLabel(finish(3, true))).toBe('Champion');
    expect(playoffFinishLabel(finish(1, false, true))).toBe('Runner-up');
    expect(playoffFinishLabel(finish(1))).toBe('1st place');
  });

  it.each([
    [2, '2nd place'],
    [3, '3rd place'],
    [4, '4th place'],
    [11, '11th place'],
    [12, '12th place'],
    [13, '13th place'],
    [21, '21st place'],
    [22, '22nd place'],
  ])('names place %i as "%s"', (rank, label) => {
    expect(playoffFinishLabel(finish(rank))).toBe(label);
  });
});
