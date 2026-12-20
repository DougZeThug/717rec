import { describe, expect, it } from 'vitest';

import {
  formatNightRecord,
  formatTeamMatchResult,
  type MatchResultInput,
  readMatchResult,
  readNightRecord,
  readTeamMatchResult,
} from '../matchResult';

const final = (overrides: Partial<MatchResultInput> = {}): MatchResultInput => ({
  iscompleted: true,
  team1Id: 'a',
  team2Id: 'b',
  winnerId: 'a',
  team1_game_wins: 2,
  team2_game_wins: 1,
  ...overrides,
});

const printedFor = (match: MatchResultInput, teamId: string) => {
  const result = readTeamMatchResult(match, teamId);
  return result ? formatTeamMatchResult(result) : null;
};

describe('readMatchResult', () => {
  it('returns null for a match that is not finished', () => {
    expect(readMatchResult(final({ iscompleted: false }))).toBeNull();
    expect(readMatchResult(final({ iscompleted: null }))).toBeNull();
  });

  it('reads a decided match with valid game counts', () => {
    expect(readMatchResult(final())).toEqual({
      winnerSide: 'team1',
      isTie: false,
      games: { team1: 2, team2: 1 },
    });
    expect(
      readMatchResult(final({ winnerId: 'b', team1_game_wins: 0, team2_game_wins: 2 }))
    ).toEqual({ winnerSide: 'team2', isTie: false, games: { team1: 0, team2: 2 } });
  });

  it.each([
    ['null counts', { team1_game_wins: null, team2_game_wins: null }],
    ['one count missing', { team2_game_wins: null }],
    ['0–0 under a winner', { team1_game_wins: 0, team2_game_wins: 0 }],
    ['level counts under a winner', { team1_game_wins: 1, team2_game_wins: 1 }],
    ['counts that contradict the winner', { team1_game_wins: 1, team2_game_wins: 2 }],
  ])('hides %s but keeps the recorded winner', (_case, overrides) => {
    expect(readMatchResult(final(overrides))).toEqual({
      winnerSide: 'team1',
      isTie: false,
      games: null,
    });
  });

  it('reads a completed match with no winner as a tie', () => {
    expect(
      readMatchResult(final({ winnerId: null, team1_game_wins: 1, team2_game_wins: 1 }))
    ).toEqual({ winnerSide: null, isTie: true, games: { team1: 1, team2: 1 } });
  });

  it('hides tie counts that are not level, or missing', () => {
    expect(
      readMatchResult(final({ winnerId: null, team1_game_wins: 2, team2_game_wins: 1 }))?.games
    ).toBeNull();
    expect(
      readMatchResult(final({ winnerId: undefined, team1_game_wins: null, team2_game_wins: null }))
        ?.games
    ).toBeNull();
  });
});

describe('readTeamMatchResult and formatTeamMatchResult', () => {
  it('returns null for a match that is not finished', () => {
    expect(readTeamMatchResult(final({ iscompleted: false }), 'a')).toBeNull();
  });

  it('prints a win and a loss from each side', () => {
    expect(printedFor(final(), 'a')).toEqual({
      printed: 'W 2–1',
      score: '2–1',
      spoken: 'Win, 2 to 1',
    });
    expect(printedFor(final(), 'b')).toEqual({
      printed: 'L 1–2',
      score: '1–2',
      spoken: 'Loss, 1 to 2',
    });
  });

  it('prints FINAL when the counts are missing', () => {
    const match = final({ team1_game_wins: null, team2_game_wins: null });
    expect(printedFor(match, 'a')).toEqual({
      printed: 'W · FINAL',
      score: 'FINAL',
      spoken: 'Win, final, game score not recorded',
    });
    expect(printedFor(match, 'b')).toEqual({
      printed: 'L · FINAL',
      score: 'FINAL',
      spoken: 'Loss, final, game score not recorded',
    });
  });

  it('never takes the winner from the counts', () => {
    // The counts say b won; the recorded winner is a.
    const match = final({ team1_game_wins: 0, team2_game_wins: 2 });
    expect(printedFor(match, 'a')?.printed).toBe('W · FINAL');
    expect(printedFor(match, 'b')?.printed).toBe('L · FINAL');
  });

  it('prints a tie with and without counts', () => {
    expect(
      printedFor(final({ winnerId: null, team1_game_wins: 1, team2_game_wins: 1 }), 'b')
    ).toEqual({ printed: 'T 1–1', score: '1–1', spoken: 'Tie, 1 to 1' });
    expect(
      printedFor(final({ winnerId: null, team1_game_wins: null, team2_game_wins: null }), 'a')
    ).toEqual({
      printed: 'T · FINAL',
      score: 'FINAL',
      spoken: 'Tie, final, game score not recorded',
    });
  });
});

describe('readNightRecord and formatNightRecord', () => {
  it('counts wins and losses from the recorded winner', () => {
    const night = [final(), final({ winnerId: 'b', team1_game_wins: 1, team2_game_wins: 2 })];

    expect(readNightRecord(night, 'a')).toEqual({ wins: 1, losses: 1, ties: 0 });
    expect(formatNightRecord(readNightRecord(night, 'a'))).toEqual({
      printed: '1-1',
      spoken: '1 win, 1 loss',
    });
  });

  it('prints ties last, as wins-losses-ties', () => {
    const night = [final(), final({ winnerId: null, team1_game_wins: 1, team2_game_wins: 1 })];

    expect(formatNightRecord(readNightRecord(night, 'b'))).toEqual({
      printed: '0-1-1',
      spoken: '0 wins, 1 loss, 1 tie',
    });
    expect(formatNightRecord(readNightRecord(night, 'a')).printed).toBe('1-0-1');
  });

  it('leaves out a match that is not final, whatever its counts say', () => {
    const night = [final(), final({ iscompleted: false, winnerId: null })];

    expect(readNightRecord(night, 'a')).toEqual({ wins: 1, losses: 0, ties: 0 });
  });

  it('takes the winner from winnerId, not from game counts', () => {
    const night = [final({ team1_game_wins: 0, team2_game_wins: 2 })];

    expect(formatNightRecord(readNightRecord(night, 'a')).printed).toBe('1-0');
  });
});
