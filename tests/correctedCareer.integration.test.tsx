import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { renderHook, waitFor } from '@testing-library/react';
import React from 'react';
import { beforeEach, describe, expect, it, vi } from 'vitest';

import type { CareerRanking } from '@/types/career';

import { correct, SEASON, type SmallLeague, smallLeague, teamId } from '../e2e/helpers/smallLeague';

/**
 * A result is corrected after its season closed, and the season records keep the old
 * figures. Three reads of different sizes give career figures: the whole league (badges,
 * predictions, report cards), one team alone (the team page, Compare) and the career table
 * with the Record Book's results. Real hooks, services and arithmetic: all three must give
 * the same figures, and put the same ones under review.
 */

type Row = Record<string, unknown>;
const db = vi.hoisted(() => ({
  tables: {} as Record<string, object[]>,
  teams: [] as object[],
}));

vi.mock('@/integrations/supabase/client', () => {
  /** "team1_id.eq.X,team2_id.eq.X" */
  const isEither = (row: Row, filter: string) =>
    filter.split(',').some((part) => {
      const [column, , ...value] = part.split('.');
      return row[column] === value.join('.');
    });
  class Query {
    private rows: Row[];
    constructor(table: string) {
      this.rows = (db.tables[table] ?? []) as Row[];
    }
    private keep(isKept: (row: Row) => boolean) {
      this.rows = this.rows.filter(isKept);
      return this;
    }
    select = () => this;
    order = () => this;
    in = (column: string, values: unknown[]) => this.keep((row) => values.includes(row[column]));
    eq = (column: string, value: unknown) => this.keep((row) => row[column] === value);
    not = (column: string) => this.keep((row) => row[column] !== null);
    or = (filter: string) => this.keep((row) => isEither(row, filter));
    range = (start: number, end: number) =>
      Promise.resolve({ data: this.rows.slice(start, end + 1), error: null });
    single = () => Promise.resolve({ data: this.rows[0] ?? null, error: null });
    maybeSingle = this.single;
    then = (resolve: (value: { data: Row[]; error: null }) => unknown) =>
      Promise.resolve({ data: this.rows, error: null }).then(resolve);
  }
  const from = (table: string) => new Query(table);
  return { supabase: { from } };
});

vi.mock('@/services/teams/TeamFetchService', () => ({
  fetchTeamsWithOptions: () => Promise.resolve(db.teams),
}));

import { useCheckedCareerTable } from '@/hooks/career/useCheckedCareerTable';
import { useTeamTotalsComputed } from '@/hooks/career/useTeamTotalsComputed';
import { useRecordBook } from '@/hooks/history/useRecordBook';
import { useCareerRankings } from '@/hooks/useCareerRankings';
import { computeAllTeamsTotals } from '@/services/career/computeAllTeamsTotals';
import { clearDivisionWeightsCache } from '@/services/divisionWeightsCache';
import type { Team } from '@/types';

const TEAMS = ['Aces', 'Bulls', 'Chips', 'Dukes'] as const;
const ACES = teamId('Aces');
const BULLS = teamId('Bulls');
const SPRING = 'spring';

/** A season before the small league's own: the Aces beat the Chips, and lose to the Bulls. */
const spring = {
  id: SPRING,
  name: 'Spring 2026',
  start_date: '2026-03-01',
  end_date: '2026-05-01',
  is_active: false,
  playoffs_active: false,
  is_archived: true,
};
const springMatch = (id: string, winner: string, loser: string) => ({
  id,
  season_id: SPRING,
  date: '2026-03-12T23:00:00+00:00',
  iscompleted: true,
  team1_id: winner,
  team2_id: loser,
  winner_id: winner,
  loser_id: loser,
  team1_game_wins: 2,
  team2_game_wins: 1,
});
const springRow = (league: SmallLeague, id: string, wins: number, losses: number) => ({
  ...league.team_season_stats[0],
  team_id: id,
  season_id: SPRING,
  match_wins: wins,
  match_losses: losses,
  game_wins: wins * 2 + losses,
  game_losses: losses * 2 + wins,
  champion: false,
  runner_up: false,
  playoff_rank: 4,
  power_score: 0.5,
  seasons: spring,
});
const CHIPS = teamId('Chips');

const build = (fix: (league: SmallLeague) => void) => {
  const league = smallLeague();
  league.seasons.push(spring);
  league.matches_archive.push(
    springMatch('s1', ACES, CHIPS),
    springMatch('s2', BULLS, ACES),
    springMatch('s3', BULLS, CHIPS)
  );
  league.team_season_stats.push(
    springRow(league, ACES, 1, 1),
    springRow(league, BULLS, 2, 0),
    springRow(league, CHIPS, 0, 2)
  );
  fix(league);
  db.teams = TEAMS.map((name) => ({ id: teamId(name), name, divisionName: 'Competitive' }));
  db.tables = league;
};

/** What every page shows of a career, in the words of the ranking rows. */
const figuresOf = (row: CareerRanking) => ({
  record: `${row.careerMatchWins}–${row.careerMatchLosses}`,
  games: `${row.careerGameWins}–${row.careerGameLosses}`,
  titles: row.championships,
  seconds: row.runnerUps,
  power: row.careerPowerScore.toFixed(6),
  sos: row.careerSos.toFixed(6),
  inReview: Object.keys(row.inReview ?? {}).sort(),
});
type Figures = Record<string, ReturnType<typeof figuresOf>>;

const read = async (): Promise<{ league: Figures; table: Figures; alone: Figures }> => {
  const client = new QueryClient({
    defaultOptions: { queries: { retry: false, staleTime: Infinity } },
  });
  const wrapper = ({ children }: { children: React.ReactNode }) => (
    <QueryClientProvider client={client}>{children}</QueryClientProvider>
  );
  const byName = (rows: readonly CareerRanking[] = []): Figures =>
    Object.fromEntries(rows.map((row) => [row.teamName, figuresOf(row)]));

  const league = renderHook(() => useCareerRankings({ includeHidden: true }), { wrapper });
  await waitFor(() => expect(league.result.current.data).toHaveLength(4));
  // The book waits for its results, so the table that it shares is corrected by then.
  const book = renderHook(() => useRecordBook(true), { wrapper });
  await waitFor(() => expect(book.result.current.isLoading).toBe(false));
  const table = renderHook(() => useCheckedCareerTable(true), { wrapper });
  await waitFor(() => expect(table.result.current.data).toHaveLength(4));

  const alone: Figures = {};
  for (const name of TEAMS) {
    const team = renderHook(() => useTeamTotalsComputed(teamId(name)), { wrapper });
    await waitFor(() => expect(team.result.current.totals).toBeTruthy());
    const { totals } = team.result.current;
    if (!totals) throw new Error('no totals');
    alone[name] = figuresOf({
      careerMatchWins: totals.career_match_wins,
      careerMatchLosses: totals.career_match_losses,
      careerGameWins: totals.career_game_wins,
      careerGameLosses: totals.career_game_losses,
      championships: totals.championships,
      runnerUps: totals.runner_ups,
      careerPowerScore: totals.career_power_score,
      careerSos: totals.career_sos,
      inReview: totals.in_review,
    } as CareerRanking);
  }
  return {
    league: byName(league.result.current.data),
    table: byName(table.result.current.data),
    alone,
  };
};

const archived = (league: SmallLeague, short: string) => {
  const row = league.matches_archive.find(({ id }) => id.startsWith(`000000${short}`));
  if (!row) throw new Error(`no match ${short}`);
  return row;
};
const GAMES = ['careerGameWinPercentage', 'careerGameWins'];
const RECORD = ['careerMatchWins', 'careerSos', 'careerSweepRate', 'careerWinPercentage'];

beforeEach(() => clearDivisionWeightsCache());

describe('career figures after a late correction', () => {
  it.each<[string, (league: SmallLeague) => void, object, object]>([
    [
      'nothing changed',
      () => undefined,
      { record: '9–2', titles: 1, seconds: 0, inReview: [] },
      { record: '7–3', titles: 0, seconds: 1, inReview: [] },
    ],
    [
      'a regular win turned round',
      (league) => correct(league, '05', [0, 2]),
      { record: '8–3', titles: 1, seconds: 0, inReview: ['careerPowerScore'] },
      { record: '8–2', titles: 0, seconds: 1, inReview: ['careerPowerScore'] },
    ],
    [
      'only the games of a result',
      (league) => correct(league, '05', [2, 0]),
      { record: '9–2', games: '20–7', titles: 1, inReview: ['careerPowerScore'] },
      { record: '7–3', titles: 0, seconds: 1, inReview: ['careerPowerScore'] },
    ],
    [
      'a result in each of two seasons',
      (league) => {
        correct(league, '05', [0, 2]);
        const other = league.matches_archive.find(({ id }) => id === 's2');
        Object.assign(other ?? {}, { winner_id: ACES, loser_id: BULLS });
        Object.assign(other ?? {}, { team1_game_wins: 1, team2_game_wins: 2 });
      },
      { record: '9–2', titles: 1, inReview: ['careerPowerScore'] },
      { record: '7–3', titles: 0, inReview: ['careerPowerScore'] },
    ],
    [
      'the last final turned round',
      (league) => correct(league, '17', [2, 0]),
      {
        record: '8–3',
        titles: 0,
        seconds: 0,
        inReview: ['careerPowerScore', 'championships', 'runnerUps'],
      },
      {
        record: '8–2',
        titles: 0,
        seconds: 0,
        inReview: ['careerPowerScore', 'championships', 'runnerUps'],
      },
    ],
    [
      'a win turned into a tie',
      (league) =>
        Object.assign(archived(league, '05'), {
          winner_id: null,
          loser_id: null,
          team1_game_wins: 1,
          team2_game_wins: 1,
        }),
      { titles: 1, inReview: [...GAMES, ...RECORD, 'careerPowerScore'].sort() },
      { seconds: 1, inReview: [...GAMES, ...RECORD, 'careerPowerScore'].sort() },
    ],
    [
      'an archive with no matches in it',
      (league) => {
        league.matches_archive = [];
      },
      { record: '9–2', titles: 1, inReview: [] },
      { record: '7–3', seconds: 1, inReview: [] },
    ],
    [
      'the season records made again after the correction',
      (league) => {
        correct(league, '05', [0, 2]);
        for (const row of league.team_season_stats) {
          if (row.season_id !== SEASON) continue;
          const by = { [ACES]: -1, [BULLS]: 1 }[row.team_id] ?? 0;
          row.match_wins += by;
          row.match_losses -= by;
          row.game_wins += by === -1 ? -2 : by;
          row.game_losses += by === -1 ? 1 : -2 * by;
        }
      },
      { record: '8–3', titles: 1, inReview: [] },
      { record: '8–2', seconds: 1, inReview: [] },
    ],
  ])('are the same in every read: %s', async (_what, fix, aces, bulls) => {
    build(fix);
    const { league, table, alone } = await read();
    expect(league.Aces).toMatchObject(aces);
    expect(league.Bulls).toMatchObject(bulls);
    expect(table).toEqual(league);
    expect(alone).toEqual(league);
  });
});

describe('a career read of some teams only (the weekly recap)', () => {
  it('holds back no more than the read of the whole league', async () => {
    // The Aces beat the Bulls in Spring now, and one match of the Chips is not stored. The win
    // that the Aces gained is the one that the Bulls lost, so it says nothing of the Chips.
    build((league) => {
      league.matches_archive = league.matches_archive.filter(({ id }) => id !== 's3');
      const lost = league.matches_archive.find(({ id }) => id === 's2');
      Object.assign(lost ?? {}, { winner_id: ACES, loser_id: BULLS });
      Object.assign(lost ?? {}, { team1_game_wins: 1, team2_game_wins: 2 });
      const records = { [ACES]: [1, 1], [BULLS]: [1, 0], [CHIPS]: [1, 1] };
      for (const row of league.team_season_stats) {
        if (row.season_id !== SPRING) continue;
        [row.match_wins, row.match_losses] = records[row.team_id];
      }
    });
    const teams = db.teams as Team[];
    const all = await computeAllTeamsTotals(teams);
    expect(all.get(CHIPS)?.in_review?.careerMatchWins).toBeUndefined();
    const some = teams.filter(({ id }) => id !== BULLS);
    for (const [id, totals] of await computeAllTeamsTotals(some)) {
      expect(totals).toEqual(all.get(id));
    }
  });
});

describe('the Record Book after a late correction', () => {
  const open = async () => {
    const client = new QueryClient({ defaultOptions: { queries: { retry: false } } });
    const { result } = renderHook(() => useRecordBook(true), {
      wrapper: ({ children }: { children: React.ReactNode }) => (
        <QueryClientProvider client={client}>{children}</QueryClientProvider>
      ),
    });
    await waitFor(() => {
      expect(result.current.careerLoading).toBe(false);
      expect(result.current.book).not.toBeNull();
    });
    return result.current.book;
  };
  const wins = (book: Awaited<ReturnType<typeof open>>) => ({
    value: book?.careerWins?.value,
    teams: book?.careerWins?.holders.map((holder) => holder.teamName),
  });

  it('counts most career wins again, and names both teams of a new tie', async () => {
    build(() => undefined);
    expect(wins(await open())).toEqual({ value: 9, teams: ['Aces'] });
    build((league) => correct(league, '05', [0, 2]));
    expect(wins(await open())).toEqual({ value: 8, teams: ['Aces', 'Bulls'] });
  });

  it('names nobody while a team whose wins are unknown can have the most', async () => {
    build((league) => {
      Object.assign(archived(league, '05'), { winner_id: null, loser_id: null });
      Object.assign(archived(league, '05'), { team1_game_wins: 1, team2_game_wins: 1 });
    });
    const book = await open();
    expect(book?.careerWins).toBeNull();
    expect(book?.isCareerWinsInReview).toBe(true);
  });
});
