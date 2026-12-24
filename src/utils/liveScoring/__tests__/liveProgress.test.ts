import { describe, expect, it } from 'vitest';

import { formatGameWins, readLiveProgress } from '../liveProgress';

const game = (match_id: string, winner_team_id: string | null, status = 'completed') => ({
  match_id,
  status,
  winner_team_id,
  matches: { team1_id: 'a', team2_id: 'b' },
});

describe('readLiveProgress', () => {
  it('has no entry for a match nobody started', () => {
    expect(readLiveProgress([]).size).toBe(0);
  });

  it('is in play until a side has two games', () => {
    const progress = readLiveProgress([
      game('m1', 'a'),
      game('m1', 'b'),
      game('m1', null, 'in_progress'),
      game('m2', null, 'in_progress'),
    ]);
    expect(progress.get('m1')).toEqual({ isDecided: false, gameWins: { a: 1, b: 1 } });
    expect(progress.get('m2')).toEqual({ isDecided: false, gameWins: {} });
  });

  it('is decided at two games, and does not count a reopened game', () => {
    const progress = readLiveProgress([
      game('m1', 'a'),
      game('m1', 'a'),
      game('m2', 'a'),
      game('m2', 'a', 'in_progress'),
    ]);
    expect(progress.get('m1')?.isDecided).toBe(true);
    expect(progress.get('m2')?.isDecided).toBe(false);
  });
});

describe('readLiveProgress after an admin changed a team', () => {
  it('does not count the games of a team that is no longer in the match', () => {
    const progress = readLiveProgress([game('m1', 'gone'), game('m1', 'gone'), game('m1', 'a')]);
    expect(progress.get('m1')).toEqual({ isDecided: false, gameWins: { a: 1 } });
  });
});

describe('formatGameWins', () => {
  it('prints the first team first, and 0 for a team with no game', () => {
    const progress = { isDecided: true, gameWins: { a: 2 } };
    expect(formatGameWins(progress, 'a', 'b')).toBe('2–0');
    expect(formatGameWins(progress, 'b', 'a')).toBe('0–2');
  });
});
