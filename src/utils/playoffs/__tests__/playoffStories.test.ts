import { describe, expect, it } from 'vitest';

import type { OpponentHistory, PlayoffMatchInfo } from '@/types/headToHead';

import { readPlayoffStories } from '../playoffStories';

type HistoryMatch = OpponentHistory['matches'][number];

const match = (
  id: string,
  matchType: string,
  round: number,
  winner_id: string | null,
  info: Partial<PlayoffMatchInfo> = {}
): HistoryMatch => ({
  id,
  date: '2026-11-20T13:13:49Z',
  team1_id: 'cuzzos',
  team2_id: 'baggers',
  team1_name: 'Cuzzo’s Clinic',
  team2_name: '“T” Baggers',
  team1_score: 2,
  team2_score: 0,
  team1_game_wins: 2,
  team2_game_wins: 0,
  winner_id,
  winner_name: null,
  playoff: {
    seasonId: 's1',
    seasonName: 'Fall 2026',
    matchType,
    round,
    bracketId: 'b1',
    championId: null,
    ...info,
  },
});

const stories = (...matches: HistoryMatch[]) => Object.fromEntries(readPlayoffStories(matches));

describe('readPlayoffStories', () => {
  it('tells the Fall 2026 story: dropped, forced a reset, won the title', () => {
    const champion = { championId: 'cuzzos' };
    expect(
      stories(
        match('reset', 'finals', 2, 'cuzzos', champion),
        match('final', 'finals', 1, 'cuzzos', champion),
        match('w3', 'winners', 3, 'baggers', champion)
      )
    ).toEqual({ reset: 'reset-title', final: 'forced-reset', w3: 'dropped' });
  });

  it('works when the other team won the reset, in any row order, with no stored champion', () => {
    expect(
      stories(match('final', 'finals', 1, 'cuzzos'), match('reset', 'finals', 2, 'baggers'))
    ).toEqual({ final: 'forced-reset', reset: 'reset-title' });
  });

  it('calls one final the title match only for the stored champion, never a reset', () => {
    expect(stories(match('f', 'finals', 1, 'cuzzos', { championId: 'cuzzos' }))).toEqual({
      f: 'title',
    });
    expect(stories(match('f', 'finals', 1, 'cuzzos', { championId: 'baggers' }))).toEqual({});
    expect(stories(match('f', 'finals', 1, 'cuzzos'))).toEqual({});
  });

  // Two older brackets store both finals with the same round number.
  it('claims nothing when two finals share a round number', () => {
    const champion = { championId: 'cuzzos' };
    expect(
      stories(
        match('f1', 'finals', 6, 'cuzzos', champion),
        match('f2', 'finals', 6, 'cuzzos', champion)
      )
    ).toEqual({ f1: 'unclear', f2: 'unclear' });
  });

  it('claims nothing when the stored champion lost the last final', () => {
    const champion = { championId: 'baggers' };
    expect(
      stories(
        match('f1', 'finals', 1, 'cuzzos', champion),
        match('f2', 'finals', 2, 'cuzzos', champion)
      )
    ).toEqual({ f1: 'unclear', f2: 'unclear' });
  });

  it('does not mix two brackets, and ignores a match with no bracket', () => {
    expect(
      stories(
        match('a', 'finals', 2, 'cuzzos', { bracketId: 'b1', championId: 'cuzzos' }),
        match('b', 'finals', 1, 'cuzzos', { bracketId: 'b2' }),
        match('c', 'finals', 1, 'cuzzos', { bracketId: null })
      )
    ).toEqual({ a: 'title' });
  });

  it('says "dropped" only when the teams met again after it', () => {
    expect(stories(match('w1', 'winners', 1, 'baggers'))).toEqual({});
    // An irregular bracket: the loser stayed on the winners side.
    expect(
      stories(match('w5', 'winners', 5, 'baggers'), match('w6', 'winners', 6, 'baggers'))
    ).toEqual({});
    expect(
      stories(match('w1', 'winners', 1, 'baggers'), match('l4', 'losers', 4, 'cuzzos'))
    ).toEqual({ w1: 'dropped' });
  });
});
