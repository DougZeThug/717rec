import { describe, expect, it } from 'vitest';

import type { ChampionFlag } from '@/services/teamSeasonStats/fetchChampionFlags';
import type { PlayoffBracket } from '@/types/playoffTypes';

import { championCheck, groupArchive, UNKNOWN_SEASON } from '../groupArchive';

const seasons = [
  { id: 's-sum1', name: 'Summer 1 2026', start_date: '2026-05-01' },
  { id: 's-fall', name: 'Fall 2026', start_date: '2026-09-01' },
  { id: 's-spr', name: 'Spring 2026', start_date: '2026-03-01' },
  { id: 's-old', name: 'Old League', start_date: null },
];

// Stored division names are weight tiers; players know the public division.
const divisions = [
  { name: 'Competitive', display_division: 'Competitive' },
  { name: 'Competitive Low', display_division: 'Competitive' },
  { name: 'cuspers', display_division: 'Intermediate' },
  { name: 'Intermediate High', display_division: 'Intermediate' },
  { name: 'Recreational', display_division: 'Recreational' },
  { name: 'Recreational High', display_division: 'Recreational' },
  { name: 'Blank', display_division: null },
];

const bracket = (overrides: Partial<PlayoffBracket> & { id: string }): PlayoffBracket => ({
  format: 'Double Elimination',
  state: 'completed',
  uses_brackets_manager: true,
  division: 'Competitive',
  seasonId: 's-fall',
  ...overrides,
});

const cuzzo = { id: 't-cuzzo', name: "Cuzzo's Clinic", logoUrl: 'cuzzo.png' };
const title = (teamId: string, seasonId: string, runnerUp = false): ChampionFlag => ({
  teamId,
  seasonId,
  runnerUp,
});

const group = (
  brackets: PlayoffBracket[],
  championFlags: ChampionFlag[] | undefined = [],
  inPlaySeasonIds: string[] = []
) => groupArchive(brackets, seasons, { inPlaySeasonIds, championFlags, divisions });

describe('groupArchive', () => {
  it('puts seasons newest first, an undated season after them, and an unknown season last', () => {
    const groups = group([
      bracket({ id: 'b-fall-a' }),
      bracket({ id: 'b-spr', seasonId: 's-spr' }),
      bracket({ id: 'b-gone', seasonId: 's-deleted' }),
      bracket({ id: 'b-fall-b', seasonId: 's-fall' }),
      bracket({ id: 'b-old', seasonId: 's-old' }),
      bracket({ id: 'b-sum1', seasonId: 's-sum1' }),
    ]).map((g) => [g.seasonName, g.rows.map((row) => row.bracketId)]);

    expect(groups).toEqual([
      ['Fall 2026', ['b-fall-a', 'b-fall-b']],
      ['Summer 1 2026', ['b-sum1']],
      ['Spring 2026', ['b-spr']],
      ['Old League', ['b-old']],
      [UNKNOWN_SEASON, ['b-gone']],
    ]);
  });

  it('files a bracket with no season under "Season not recorded"', () => {
    const groups = group([bracket({ id: 'b-x', seasonId: undefined })]);

    expect(groups).toEqual([
      {
        seasonId: null,
        seasonName: 'Season not recorded',
        rows: [expect.objectContaining({ bracketId: 'b-x' })],
      },
    ]);
  });

  it('names each row by its public division, never the stored weight tier', () => {
    const [fall] = group([
      bracket({ id: 'b-rec', division: 'Recreational High', name: 'Rec Fall 2026' }),
      bracket({ id: 'b-comp', division: 'Competitive Low', name: 'Comp Fall 2026' }),
      bracket({ id: 'b-int', division: 'Intermediate High', name: 'Int Fall 2026' }),
    ]);

    // One bracket per division: the division says it all, no title under it.
    expect(fall.rows).toEqual([
      { bracketId: 'b-comp', label: 'Competitive', status: 'final', champion: null },
      { bracketId: 'b-int', label: 'Intermediate', status: 'final', champion: null },
      { bracketId: 'b-rec', label: 'Recreational', status: 'final', champion: null },
    ]);
  });

  // Fall 2025 had two "cuspers" brackets: two rows both reading "CUSPERS".
  it('tells two brackets of one division apart by their titles', () => {
    const [fall] = group([
      bracket({ id: 'b-rec', division: 'Recreational' }),
      bracket({ id: 'b-int2', division: 'cuspers', name: 'Intermediate 2 Fall 2026' }),
      bracket({ id: 'b-comp', division: 'Competitive' }),
      bracket({ id: 'b-int1', division: 'cuspers', name: 'Intermediate 1 Fall 2026' }),
    ]);

    // Each row still opens its own bracket; same-label rows sort by title.
    expect(fall.rows.map((row) => [row.label, row.detail, row.bracketId])).toEqual([
      ['Competitive', undefined, 'b-comp'],
      ['Intermediate', 'Intermediate 1 Fall 2026', 'b-int1'],
      ['Intermediate', 'Intermediate 2 Fall 2026', 'b-int2'],
      ['Recreational', undefined, 'b-rec'],
    ]);
  });

  it('only compares labels within one season', () => {
    const groups = group([
      bracket({ id: 'b-fall', division: 'cuspers', name: 'Int Fall 2026' }),
      bracket({ id: 'b-spr', division: 'cuspers', name: 'Int Spring 2026', seasonId: 's-spr' }),
    ]);

    expect(groups.flatMap((g) => g.rows.map((row) => row.detail))).toEqual([undefined, undefined]);
  });

  it('uses the bracket title when the bracket has no division', () => {
    const [fall] = group([bracket({ id: 'b-1', division: undefined, name: 'Gold Bracket' })]);
    expect(fall.rows[0].label).toBe('Gold Bracket');
  });

  it('uses the bracket title when its division has no public name or is not on record', () => {
    const [fall] = group([
      bracket({ id: 'b-1', division: 'Blank', name: 'Silver Bracket' }),
      bracket({ id: 'b-2', division: 'Gone', name: 'Gold Bracket' }),
      bracket({ id: 'b-3', division: 'Gone', name: undefined }),
    ]);
    expect(fall.rows.map((row) => [row.label, row.detail])).toEqual([
      ['Bracket', undefined],
      ['Gold Bracket', undefined],
      ['Silver Bracket', undefined],
    ]);
  });

  it('says where each bracket stands, never live outside the season being played', () => {
    const rows = group(
      [
        bracket({ id: 'done' }),
        bracket({ id: 'live', state: 'in_progress', seasonId: 's-fall' }),
        bracket({ id: 'next', state: 'pending', seasonId: 's-fall', division: 'Recreational' }),
        bracket({ id: 'stale', state: 'pending', seasonId: 's-spr' }),
        bracket({
          id: 'stale-2',
          state: 'in_progress',
          seasonId: 's-spr',
          division: 'Recreational',
        }),
        bracket({ id: 'legacy', uses_brackets_manager: false, seasonId: 's-old' }),
      ],
      [],
      ['s-fall']
    )
      .flatMap((g) => g.rows)
      .map((row) => [row.bracketId, row.status]);

    expect(rows).toEqual([
      ['done', 'final'],
      ['live', 'live'],
      ['next', 'upcoming'],
      ['stale', 'unfinished'],
      ['stale-2', 'unfinished'],
      ['legacy', 'legacy'],
    ]);
  });
});

describe('the archive champion', () => {
  const championOf = (b: PlayoffBracket, flags: ChampionFlag[] | undefined) =>
    group([b], flags)[0].rows[0].champion;

  it('names the stored winner when the bracket is completed and the title row agrees', () => {
    expect(
      championOf(bracket({ id: 'b', wbChampion: cuzzo }), [title('t-cuzzo', 's-fall')])
    ).toEqual({ name: "Cuzzo's Clinic", logoUrl: 'cuzzo.png' });
  });

  it('names no one while the bracket is not completed', () => {
    for (const state of ['in_progress', 'pending'] as const) {
      expect(
        championOf(bracket({ id: 'b', state, wbChampion: cuzzo }), [title('t-cuzzo', 's-fall')])
      ).toBeNull();
    }
  });

  it('names no one when the bracket stores no winner', () => {
    expect(championOf(bracket({ id: 'b' }), [title('t-cuzzo', 's-fall')])).toBeNull();
  });

  it('names no one when the title row is also flagged runner-up', () => {
    expect(
      championOf(bracket({ id: 'b', wbChampion: cuzzo }), [title('t-cuzzo', 's-fall', true)])
    ).toBeNull();
  });

  it('names no one when the title is for another season', () => {
    expect(
      championOf(bracket({ id: 'b', wbChampion: cuzzo }), [title('t-cuzzo', 's-spr')])
    ).toBeNull();
  });

  it('names no one when the champion check could not be read', () => {
    expect(championOf(bracket({ id: 'b', wbChampion: cuzzo }), undefined)).toBeNull();
  });

  // Double elimination: the top seed can win the winners bracket (stored as
  // wb champion), then lose the final. The title belongs to the other team.
  it('never names a top seed who lost the final', () => {
    const topSeed = { id: 't-seed1', name: 'Top Seed', logoUrl: null };
    expect(
      championOf(bracket({ id: 'b', wbChampion: topSeed }), [title('t-real', 's-fall')])
    ).toBeNull();
  });

  it('keeps the row, without a champion, when the check fails', () => {
    const [fall] = group([bracket({ id: 'b', wbChampion: cuzzo })], undefined);
    expect(fall.rows).toEqual([
      { bracketId: 'b', label: 'Competitive', status: 'final', champion: null },
    ]);
  });

  it('treats two rows for one title, one of them runner-up, as a conflict', () => {
    const check = championCheck([title('t-cuzzo', 's-fall'), title('t-cuzzo', 's-fall', true)]);
    expect(check(bracket({ id: 'b', wbChampion: cuzzo }))).toBeNull();
  });
});
