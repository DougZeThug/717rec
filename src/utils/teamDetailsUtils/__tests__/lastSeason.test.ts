import { describe, expect, it } from 'vitest';

import type { LeagueSeasonResult, SeasonBreakdown } from '@/types/teamAdvancedStats';

import {
  hasCurrentResults,
  isTiesOnly,
  lastSeasonByTeam,
  lastSeasonFinish,
  pickLastSeason,
} from '../lastSeason';

const season = (overrides: Partial<SeasonBreakdown> = {}): SeasonBreakdown =>
  ({
    seasonId: 's',
    seasonName: 'Fall 2026',
    matchWins: 3,
    matchLosses: 5,
    gameWins: 8,
    gameLosses: 11,
    powerScore: 40,
    playoffRank: null,
    isChampion: false,
    isRunnerUp: false,
    ...overrides,
  }) as SeasonBreakdown;

/** A season row with no result: a season that has just begun. */
const blankSeason = { matchWins: 0, matchLosses: 0, gameWins: 0, gameLosses: 0, powerScore: null };

describe('pickLastSeason', () => {
  const blankSeason = {
    matchWins: 0,
    matchLosses: 0,
    gameWins: 0,
    gameLosses: 0,
    powerScore: null,
  };

  it('takes the newest season with a result', () => {
    const blank = season({ seasonId: 'new', ...blankSeason });
    const last = season({ seasonId: 'last' });
    expect(pickLastSeason([blank, last, season({ seasonId: 'old' })])).toBe(last);
  });

  // The SQL stores no Power Score for a season without a match won or lost,
  // so a season of only ties is found by its game counts.
  it('counts a season of only ties by its games (it has no stored score)', () => {
    const ties = season({ ...blankSeason, seasonId: 'ties', gameWins: 2, gameLosses: 2 });
    expect(pickLastSeason([ties, season({ seasonId: 'old' })])).toBe(ties);
    expect(isTiesOnly(ties)).toBe(true);
    expect(isTiesOnly(season())).toBe(false);
  });

  it('still counts a season with a stored score and no match won or lost', () => {
    const scored = season({ ...blankSeason, seasonId: 'scored', powerScore: 30 });
    expect(pickLastSeason([scored])).toBe(scored);
  });

  it('is null for a team with no season result (a tie stored with no games is skipped)', () => {
    expect(pickLastSeason([])).toBeNull();
    expect(pickLastSeason([season(blankSeason)])).toBeNull();
  });
});

describe('lastSeasonByTeam', () => {
  const row = (
    teamId: string,
    seasonId: string,
    seasonStartDate: string | null,
    overrides: Partial<SeasonBreakdown> = {}
  ): LeagueSeasonResult =>
    ({
      ...season({ seasonId, seasonName: seasonId, ...overrides }),
      teamId,
      seasonStartDate,
      isOver: true,
    }) as LeagueSeasonResult;

  it("picks each team's newest season from rows in no date order", () => {
    // Read order is season id, then team id: not newest first.
    const rows = [
      row('a', 'fall-2025', '2025-09-01'),
      row('b', 'fall-2025', '2025-09-01'),
      row('a', 'fall-2026', '2026-09-01', { matchWins: 12, matchLosses: 4 }),
      row('a', 'spring-2026', '2026-03-01'),
      row('b', 'spring-2026', '2026-03-01', { matchWins: 9, matchLosses: 7 }),
    ];

    const last = lastSeasonByTeam(rows);

    expect(last.get('a')).toMatchObject({ seasonId: 'fall-2026', matchWins: 12, matchLosses: 4 });
    expect(last.get('b')).toMatchObject({ seasonId: 'spring-2026', matchWins: 9, matchLosses: 7 });
  });

  it('skips a blank newest season and takes a ties-only one', () => {
    const rows = [
      row('a', 'old', '2025-09-01'),
      row('a', 'new', '2026-09-01', blankSeason),
      row('b', 'old', '2025-09-01'),
      row('b', 'ties', '2026-09-01', { ...blankSeason, gameWins: 1, gameLosses: 1 }),
    ];

    const last = lastSeasonByTeam(rows);

    expect(last.get('a')?.seasonId).toBe('old');
    expect(last.get('b')?.seasonId).toBe('ties');
  });

  it('has no entry for a team with no season result', () => {
    const last = lastSeasonByTeam([row('new-team', 'fall-2026', '2026-09-01', blankSeason)]);
    expect(last.has('new-team')).toBe(false);
    expect(lastSeasonByTeam([]).size).toBe(0);
  });

  it('breaks a start-date tie by season id, whatever the read order', () => {
    const x = row('a', 'x', '2026-09-01');
    const y = row('a', 'y', '2026-09-01');
    expect(lastSeasonByTeam([x, y]).get('a')?.seasonId).toBe('x');
    expect(lastSeasonByTeam([y, x]).get('a')?.seasonId).toBe('x');
  });
});

describe('hasCurrentResults', () => {
  it('is true for a match won or lost, or a current Power Score', () => {
    expect(hasCurrentResults({ wins: 1, losses: 0, power_score: null })).toBe(true);
    expect(hasCurrentResults({ wins: 0, losses: 2 })).toBe(true);
    expect(hasCurrentResults({ wins: 0, losses: 0, power_score: 0 })).toBe(true);
  });

  it('is false with no match won or lost and no Power Score (the off-season)', () => {
    expect(hasCurrentResults({ wins: 0, losses: 0, power_score: null })).toBe(false);
    expect(hasCurrentResults({})).toBe(false);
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
