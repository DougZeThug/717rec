import { describe, expect, it } from 'vitest';

import type { SeasonBreakdown } from '@/types/teamAdvancedStats';

import { lastSeasonFinish, pickLastSeason } from '../lastSeason';

const season = (overrides: Partial<SeasonBreakdown> = {}): SeasonBreakdown =>
  ({
    seasonId: 's',
    seasonName: 'Fall 2026',
    matchWins: 3,
    matchLosses: 5,
    powerScore: 40,
    playoffRank: null,
    isChampion: false,
    isRunnerUp: false,
    ...overrides,
  }) as SeasonBreakdown;

describe('pickLastSeason', () => {
  it('takes the newest season with a result', () => {
    const blank = season({ seasonId: 'new', matchWins: 0, matchLosses: 0, powerScore: null });
    const last = season({ seasonId: 'last' });
    expect(pickLastSeason([blank, last, season({ seasonId: 'old' })])).toBe(last);
  });

  it('counts a season of only ties (it has a stored score)', () => {
    const ties = season({ seasonId: 'ties', matchWins: 0, matchLosses: 0, powerScore: 30 });
    expect(pickLastSeason([ties])).toBe(ties);
  });

  it('is null for a team with no season result', () => {
    expect(pickLastSeason([])).toBeNull();
    expect(pickLastSeason([season({ matchWins: 0, matchLosses: 0, powerScore: null })])).toBeNull();
  });
});

describe('lastSeasonFinish', () => {
  it('reads the stored flags first, then the playoff place', () => {
    expect(lastSeasonFinish(season({ isChampion: true }))).toBe('Champion');
    expect(lastSeasonFinish(season({ isRunnerUp: true }))).toBe('Runner-up');
    // A season whose flags were not stored still reads its playoff place.
    expect(lastSeasonFinish(season({ playoffRank: 1 }))).toBe('Champion');
    expect(lastSeasonFinish(season({ playoffRank: 2 }))).toBe('Runner-up');
    expect(lastSeasonFinish(season({ playoffRank: 3 }))).toBe('Third place');
    expect(lastSeasonFinish(season({ playoffRank: 5 }))).toBe('5th in the playoffs');
    expect(lastSeasonFinish(season())).toBeNull();
  });
});
