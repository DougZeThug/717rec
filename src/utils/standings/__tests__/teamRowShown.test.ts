import { describe, expect, it } from 'vitest';

import type { Ranking } from '@/types';

import { teamRowShown } from '../teamRowShown';

const row = (teamId: string, divisionName: string, played: boolean): Ranking => ({
  teamId,
  teamName: teamId,
  divisionName,
  wins: played ? 1 : 0,
  losses: 0,
  winPercentage: 0,
  gamesWon: played ? 2 : 0,
  gamesLost: 0,
  gameWinPercentage: 0,
  sos: 0.5,
  powerScore: played ? 60 : null,
  headToHead: {},
  closeMatchLosses: 0,
});

const ROWS = [
  row('played', 'Competitive', true),
  row('beside', 'Competitive', false),
  row('waiting', 'Recreational', false),
];

describe('teamRowShown', () => {
  it('is true for any team in a division that has played', () => {
    expect(teamRowShown(ROWS, 'played', false)).toBe(true);
    expect(teamRowShown(ROWS, 'beside', false)).toBe(true);
  });

  it('is false in a division with no games yet, but true in the all-teams list', () => {
    expect(teamRowShown(ROWS, 'waiting', false)).toBe(false);
    expect(teamRowShown(ROWS, 'waiting', true)).toBe(true);
  });

  it('is false with no team, or a team that is not in the standings', () => {
    expect(teamRowShown(ROWS, null, true)).toBe(false);
    expect(teamRowShown(ROWS, 'somebody-else', true)).toBe(false);
  });
});
