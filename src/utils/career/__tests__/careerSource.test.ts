import { describe, expect, it } from 'vitest';

import { careerSource } from '../careerSource';
import type { ArchivedMatchData } from '../types';

const match = (winner_id: string, score: [number, number]): ArchivedMatchData => ({
  winner_id,
  loser_id: winner_id === 'aces' ? 'bulls' : 'aces',
  team1_game_wins: score[0],
  team2_game_wins: score[1],
  team1_id: 'aces',
  team2_id: 'bulls',
  season_id: 'fall',
});
const read = (currentMatches: ArchivedMatchData[], archivedMatches: ArchivedMatchData[]) =>
  careerSource({
    seasonStats: [],
    currentMatches,
    archivedMatches,
    playoffMatches: [],
    bracketSeasonMap: {},
    bracketFormats: {},
    currentSeasonId: null,
  }).regularMatches.map(({ winnerId, games }) => `${winnerId} ${games?.join('-')}`);

describe('careerSource', () => {
  const won = match('aces', [2, 0]);
  const lost = match('bulls', [1, 2]);

  it('counts a match once that is still in the current table after the archive took it', () => {
    expect(read([won], [won, lost])).toEqual(['aces 2-0', 'bulls 1-2']);
  });

  it('keeps every match that only one table has, also a second one with the same score', () => {
    expect(read([lost], [won, won])).toEqual(['bulls 1-2', 'aces 2-0', 'aces 2-0']);
    expect(read([won, won], [won])).toEqual(['aces 2-0', 'aces 2-0']);
  });
});
