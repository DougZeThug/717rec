import { describe, expect, it } from 'vitest';

import { calculatePlayoffConsistency } from '../calculatePlayoffNarratives';
import { findTiedPlaces, formatPlayoffPlace, playoffRecordBySeason } from '../playoffPlace';
import type { SeasonStats } from '../types';

const match = (winner: string, loser: string | null, bracket: string | null = 'b1') => ({
  winner_id: winner,
  loser_id: loser,
  team1_id: winner,
  team2_id: loser,
  bracket_id: bracket,
});

describe('playoffRecordBySeason', () => {
  const seasons = { b1: 's1', b2: 's2' };

  it('counts wins and losses by season and leaves a bye out', () => {
    const records = playoffRecordBySeason(
      't1',
      [match('t1', 't2'), match('t3', 't1'), match('t1', null), match('t1', 't4', 'b2')],
      seasons
    );
    expect(records.get('s1')).toEqual({ wins: 1, losses: 1 });
    expect(records.get('s2')).toEqual({ wins: 1, losses: 0 });
  });

  it('has no entry for a team that only had a bye, or for an unknown bracket', () => {
    const records = playoffRecordBySeason(
      't1',
      [match('t1', null), match('t1', 't2', 'gone'), match('t1', 't2', null), match('t2', 't3')],
      seasons
    );
    expect(records.size).toBe(0);
  });
});

describe('places', () => {
  it('finds only the places that two or more teams share', () => {
    const rows = [4, 5, 5, null, null, 7].map((playoff_rank) => ({ playoff_rank }));
    expect([...findTiedPlaces(rows)]).toEqual([5]);
  });

  it('writes T for a shared place', () => {
    expect(formatPlayoffPlace(5, true)).toBe('T5');
    expect(formatPlayoffPlace(4, false)).toBe('#4');
  });
});

describe('calculatePlayoffConsistency', () => {
  const season = (season_id: string, playoff_rank: number | null) =>
    ({ season_id, playoff_rank }) as SeasonStats;

  it('counts a season with a playoff match even when its place is empty', () => {
    const result = calculatePlayoffConsistency(
      [season('s1', 2), season('s2', null), season('s3', null), season('s4', null)],
      new Set(['s2'])
    );
    expect(result).toEqual({ seasonsPlayed: 4, seasonsInPlayoffs: 2, playoffRate: 50 });
  });
});
