import { describe, expect, it } from 'vitest';

import { hasNoGamesYet, rankingHasNoGames, teamHasNoGames, teamsHaveNoGames } from '../noGamesYet';

const fresh = { wins: 0, losses: 0, gamesWon: 0, gamesLost: 0, powerScore: null };

describe('rankingHasNoGames', () => {
  it('is true for a team at 0-0 with no Power Score', () => {
    expect(rankingHasNoGames(fresh)).toBe(true);
  });

  it('is false once the team has won or lost a match', () => {
    expect(rankingHasNoGames({ ...fresh, wins: 1, gamesWon: 2, powerScore: 61.2 })).toBe(false);
    expect(rankingHasNoGames({ ...fresh, losses: 1, gamesLost: 2, powerScore: 12 })).toBe(false);
  });

  // A tie is a completed match with no winner: W-L stays 0-0, but the team
  // has played, has games and has a Power Score.
  it('is false for a team whose only match was a tie', () => {
    expect(rankingHasNoGames({ ...fresh, gamesWon: 1, gamesLost: 1, powerScore: 40 })).toBe(false);
  });

  it('is false when only a Power Score is stored', () => {
    expect(rankingHasNoGames({ ...fresh, powerScore: 0 })).toBe(false);
  });

  it('is false when only game counts are stored', () => {
    expect(rankingHasNoGames({ ...fresh, gamesLost: 1 })).toBe(false);
  });
});

describe('hasNoGamesYet', () => {
  it('is true when no team in the rows has played', () => {
    expect(hasNoGamesYet([fresh, fresh, fresh])).toBe(true);
  });

  // Mid-season a team that has not played yet still shows its zeros: one
  // played team is enough for the rows to show.
  it('is false as soon as one team has played', () => {
    expect(hasNoGamesYet([fresh, { ...fresh, wins: 1, gamesWon: 2, powerScore: 70 }])).toBe(false);
  });

  it('is true for no rows at all (nothing to show)', () => {
    expect(hasNoGamesYet([])).toBe(true);
  });
});

describe('teamHasNoGames', () => {
  it('is true for a team with zeros and no Power Score', () => {
    expect(
      teamHasNoGames({ wins: 0, losses: 0, game_wins: 0, game_losses: 0, power_score: null })
    ).toBe(true);
  });

  it('reads missing counts as zero', () => {
    expect(teamHasNoGames({})).toBe(true);
  });

  it('is false for a team that has played', () => {
    expect(
      teamHasNoGames({ wins: 2, losses: 1, game_wins: 5, game_losses: 3, power_score: 55 })
    ).toBe(false);
  });

  it('is false for a team with a tie only', () => {
    expect(
      teamHasNoGames({ wins: 0, losses: 0, game_wins: 1, game_losses: 1, power_score: 40 })
    ).toBe(false);
  });
});

describe('teamsHaveNoGames', () => {
  const fresh = { wins: 0, losses: 0, game_wins: 0, game_losses: 0, power_score: null };

  it('is true when there are teams and none has played', () => {
    expect(teamsHaveNoGames([fresh, fresh])).toBe(true);
  });

  it('is false when one team has played', () => {
    expect(teamsHaveNoGames([fresh, { ...fresh, wins: 1, game_wins: 2, power_score: 61 }])).toBe(
      false
    );
  });

  it('is false while the teams have not arrived, or when there are none', () => {
    expect(teamsHaveNoGames(undefined)).toBe(false);
    expect(teamsHaveNoGames([])).toBe(false);
  });
});
