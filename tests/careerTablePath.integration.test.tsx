import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { renderHook, waitFor } from '@testing-library/react';
import React from 'react';
import { beforeEach, describe, expect, it, vi } from 'vitest';

import { clearRealDivisionOverridesCache } from '@/services/divisions/RealDivisionService';
import { clearDivisionWeightsCache } from '@/services/divisionWeightsCache';
import type { Team } from '@/types';
import type { CareerRanking } from '@/types/career';
import { formatPowerScore } from '@/utils/powerScore/formatPowerScore';

/**
 * The Standings career table reads less than the full career read: no archived
 * matches, no archived divisions, no real division of dropped-out teams and no
 * opponent division on each match. Those feed only sweep, clutch and division
 * records, which the table does not show.
 *
 * The oracle: both paths, through the real hook, services and calculations,
 * over the same league, must give the same rows in the same order for every
 * field the table shows. The Supabase mock keeps only the columns a read
 * selects and pages for real, so a column the table path forgot, or a page it
 * did not ask for, changes a number and fails here.
 */

type Row = Record<string, unknown>;

const db = vi.hoisted(() => ({
  tables: {} as Record<string, Record<string, unknown>[]>,
  reads: [] as { table: string; columns: string }[],
  pages: {} as Record<string, number>,
  teams: [] as unknown[],
  teamListReads: 0,
}));

/** The top-level keys a select string asks for: `a, b:c!d(e), f(g)` → a, b, f. */
const selectedKeys = (columns: string): string[] => {
  const parts: string[] = [];
  let depth = 0;
  let current = '';
  for (const ch of columns) {
    if (ch === '(') depth++;
    if (ch === ')') depth--;
    if (ch === ',' && depth === 0) {
      parts.push(current);
      current = '';
    } else {
      current += ch;
    }
  }
  parts.push(current);
  return parts
    .map((part) => part.trim())
    .filter(Boolean)
    .map((part) => {
      const head = part.split('(')[0];
      return (head.includes(':') ? head.split(':')[0] : head.split('!')[0]).trim();
    });
};

vi.mock('@/integrations/supabase/client', () => {
  const from = (table: string) => ({
    select: (columns: string) => {
      db.reads.push({ table, columns });
      const keys = selectedKeys(columns);
      const filters: ((row: Row) => boolean)[] = [];
      const rows = () =>
        (db.tables[table] ?? [])
          .filter((row) => filters.every((keep) => keep(row)))
          .map((row) => Object.fromEntries(keys.map((key) => [key, row[key] ?? null])));
      const chain = {
        in: (column: string, values: unknown[]) => {
          filters.push((row) => values.includes(row[column]));
          return chain;
        },
        eq: (column: string, value: unknown) => {
          filters.push((row) => row[column] === value);
          return chain;
        },
        // Only `.not(column, 'is', null)` is used.
        not: (column: string) => {
          filters.push((row) => row[column] != null);
          return chain;
        },
        ilike: (column: string, pattern: string) => {
          const needle = pattern.replaceAll('%', '').toLowerCase();
          filters.push((row) =>
            String(row[column] ?? '')
              .toLowerCase()
              .includes(needle)
          );
          return chain;
        },
        // The fixtures are already in each read's order.
        order: () => chain,
        range: (start: number, end: number) => {
          db.pages[table] = (db.pages[table] ?? 0) + 1;
          return Promise.resolve({ data: rows().slice(start, end + 1), error: null });
        },
        maybeSingle: () => Promise.resolve({ data: rows()[0] ?? null, error: null }),
        then: (
          resolve: (value: { data: Row[]; error: null }) => unknown,
          reject?: (reason: unknown) => unknown
        ) => Promise.resolve({ data: rows(), error: null }).then(resolve, reject),
      };
      return chain;
    },
  });
  return { supabase: { from } };
});

vi.mock('@/services/teams/TeamFetchService', () => ({
  fetchTeamsWithOptions: () => {
    db.teamListReads++;
    return Promise.resolve(db.teams);
  },
}));

vi.mock('@/utils/logger', () => ({
  cacheLog: vi.fn(),
  debugLog: vi.fn(),
  errorLog: vi.fn(),
  teamLog: vi.fn(),
  warnLog: vi.fn(),
}));

import { useCareerRankings } from '@/hooks/useCareerRankings';
import { computeCareerTableTotals } from '@/services/career/computeAllTeamsTotals';

// ─── The league ──────────────────────────────────────────────────────────────

const SEASONS = {
  // Only its archived matches are left, no season records.
  S0: { name: 'Fall 2024', start_date: '2024-09-01' },
  S1: { name: 'Spring 2025', start_date: '2025-03-01' },
  S2: { name: 'Fall 2025', start_date: '2025-09-01' },
  S8: { name: 'Summer 2026', start_date: '2026-06-01' },
  S9: { name: 'Fall 2026', start_date: '2026-09-01' },
} as const;
type SeasonId = keyof typeof SEASONS;

const team = (id: string, name: string, divisionName: string, now: Partial<Team> = {}): Team =>
  ({
    id,
    name,
    divisionName,
    logoUrl: `${id}.png`,
    imageUrl: null,
    wins: 0,
    losses: 0,
    game_wins: 0,
    game_losses: 0,
    power_score: null,
    career_power_score: null,
    ...now,
  }) as unknown as Team;

const seasonRow = (
  teamId: string,
  seasonId: SeasonId,
  w: number,
  l: number,
  gw: number,
  gl: number,
  sos: number,
  division: string,
  extra: Row = {}
): Row => ({
  team_id: teamId,
  season_id: seasonId,
  match_wins: w,
  match_losses: l,
  game_wins: gw,
  game_losses: gl,
  champion: false,
  runner_up: false,
  playoff_rank: null,
  sos,
  division_name: division,
  power_score: (w / Math.max(1, w + l)) * 0.8,
  career_power_score: (w / Math.max(1, w + l)) * 0.75,
  seasons: SEASONS[seasonId],
  ...extra,
});

const DIVISION_ID: Record<string, string> = {
  Competitive: 'd-comp',
  Intermediate: 'd-int',
  Recreational: 'd-rec',
  Hidden: 'd-hid',
};
const DIVISIONS = [
  { id: 'd-comp', name: 'Competitive', display_division: 'Competitive', division_weight: 1 },
  { id: 'd-int', name: 'Intermediate', display_division: 'Intermediate', division_weight: 0.7 },
  { id: 'd-rec', name: 'Recreational', display_division: 'Recreational', division_weight: 0.35 },
  { id: 'd-hid', name: 'Hidden', display_division: 'Hidden', division_weight: 0.6 },
];
const weightOf = (division: string) =>
  DIVISIONS.find((d) => d.name === division)?.division_weight ?? null;

/** The other team, or nobody for a tie or an unplayed match. */
const loserOf = (winner: string | null, t1: string, t2: string | null) => {
  if (winner === null) return null;
  return winner === t1 ? t2 : t1;
};

/** A completed match; a tie when `winner` is null. */
const match = (
  id: number,
  seasonId: SeasonId,
  t1: string,
  t2: string,
  winner: string | null,
  g1: number,
  g2: number,
  divisionOf: (teamId: string) => string,
  completed = true
): Row => ({
  id: `m${String(id).padStart(5, '0')}`,
  season_id: seasonId,
  team1_id: t1,
  team2_id: t2,
  winner_id: winner,
  loser_id: loserOf(winner, t1, t2),
  team1_game_wins: g1,
  team2_game_wins: g2,
  iscompleted: completed,
  team1: { id: t1, divisions: { name: divisionOf(t1) } },
  team2: { id: t2, divisions: { name: divisionOf(t2) } },
});

let playoffSeq = 0;
const playoff = (
  bracket: string,
  t1: string,
  t2: string | null,
  winner: string | null,
  s1 = 2,
  s2 = 1
) => ({
  id: `p${String(++playoffSeq).padStart(5, '0')}`,
  bracket_id: bracket,
  team1_id: t1,
  team2_id: t2,
  winner_id: winner,
  loser_id: loserOf(winner, t1, t2),
  team1_score: s1,
  team2_score: s2,
});

/**
 * A, B, C: ordinary teams. H ("Ghosts"): dropped out, Hidden now, with history
 * and one season stored as Hidden (so the full read asks the rating view).
 * I: an inactive champion (title in 2025, nothing since). N: new, no seasons
 * (SOS 0.5). T1 and T2: two teams with the very same history, so the same
 * career Power Score. U: a playoff run only in a division with no known
 * weight, so its playoff bonus and cap use its CURRENT division weight. Z: a
 * deleted team whose season row is still there.
 */
const buildLeague = ({ activeSeason }: { activeSeason: SeasonId | null }) => {
  const inSeason = activeSeason !== null;
  const now = (w: number, l: number, gw: number, gl: number, ps: number): Partial<Team> =>
    inSeason
      ? {
          wins: w,
          losses: l,
          game_wins: gw,
          game_losses: gl,
          power_score: ps,
          career_power_score: ps - 2,
        }
      : {};
  const teams = [
    team('A', 'Aces', 'Competitive', now(6, 2, 13, 6, 71.4)),
    team('B', 'Bag Daddies', 'Intermediate', now(4, 4, 9, 9, 52.6)),
    team('C', 'Corn Stars', 'Recreational', now(2, 6, 6, 12, 33.1)),
    team('H', 'Ghosts', 'Hidden'),
    team('I', 'Inactive Champs', 'Recreational'),
    team('N', 'New Kids', 'Intermediate'),
    team('T1', 'Twin One', 'Intermediate'),
    team('T2', 'Twin Two', 'Intermediate'),
    team('U', 'Unrated Runners', 'Competitive'),
  ];
  const divisionOf = (id: string) =>
    (teams.find((t) => t.id === id)?.divisionName as string) ?? 'Recreational';

  const teamSeasonStats = [
    seasonRow('A', 'S1', 7, 3, 15, 8, 0.82, 'Competitive', { playoff_rank: 2, runner_up: true }),
    seasonRow('A', 'S2', 8, 2, 17, 6, 0.79, 'Competitive', { playoff_rank: 1, champion: true }),
    seasonRow('A', 'S8', 6, 4, 13, 10, 0.81, 'Competitive', { playoff_rank: 3 }),
    seasonRow('B', 'S1', 5, 5, 11, 11, 0.6, 'Intermediate'),
    seasonRow('B', 'S8', 7, 3, 15, 7, 0.62, 'Intermediate', { playoff_rank: 1, champion: true }),
    seasonRow('C', 'S2', 3, 7, 8, 15, 0.41, 'Recreational'),
    seasonRow('C', 'S8', 4, 6, 9, 13, 0.4, 'Recreational'),
    seasonRow('H', 'S1', 2, 8, 5, 16, 0.5, 'Competitive'),
    seasonRow('H', 'S8', 1, 3, 2, 6, 0.55, 'Hidden'),
    seasonRow('I', 'S1', 9, 1, 18, 4, 0.9, 'Competitive', { playoff_rank: 1, champion: true }),
    seasonRow('I', 'S2', 8, 2, 16, 5, 0.88, 'Competitive', { playoff_rank: 2, runner_up: true }),
    seasonRow('T1', 'S2', 5, 5, 10, 10, 0.65, 'Intermediate'),
    seasonRow('T2', 'S2', 5, 5, 10, 10, 0.65, 'Intermediate'),
    seasonRow('U', 'S2', 6, 4, 12, 9, 0.7, 'Mystery League', { playoff_rank: 2, runner_up: true }),
    seasonRow('Z', 'S1', 3, 7, 7, 14, 0.5, 'Recreational'),
  ];
  // In season, the current season's stored rows are stale on purpose: the live
  // numbers come from the teams list and the matches table.
  if (inSeason) {
    teamSeasonStats.push(seasonRow('A', 'S9', 1, 0, 2, 0, 0.8, 'Competitive'));
  }
  teamSeasonStats.sort(
    (x, y) =>
      String(x.season_id).localeCompare(String(y.season_id)) ||
      String(x.team_id).localeCompare(String(y.team_id))
  );

  // `matches`: in season, more than one page of completed matches (paging),
  // with ties and unfinished rows. Off-season, one leftover completed row from
  // last season and one unfinished row.
  const matches: Row[] = [];
  if (inSeason) {
    const pairs = [
      ['A', 'B'],
      ['B', 'C'],
      ['C', 'A'],
      ['A', 'H'],
    ];
    for (let i = 0; i < 1150; i++) {
      const [t1, t2] = pairs[i % pairs.length];
      if (i % 13 === 0) matches.push(match(i, 'S9', t1, t2, null, 1, 1, divisionOf));
      else if (i % 3 === 0) matches.push(match(i, 'S9', t1, t2, t2, 1, 2, divisionOf));
      else matches.push(match(i, 'S9', t1, t2, t1, 2, i % 2, divisionOf));
    }
    matches.push(match(1150, 'S9', 'A', 'C', null, 0, 0, divisionOf, false));
  } else {
    matches.push(match(1, 'S8', 'A', 'B', 'B', 1, 2, divisionOf));
    matches.push(match(2, 'S8', 'B', 'C', null, 0, 0, divisionOf, false));
  }

  // Archived matches: more than one page, full read only. They hold sweeps and
  // game-3 wins, so the full read's sweep and clutch figures are not 0. No season
  // record counts them, so they deny none (correctedCareer.integration.test.tsx).
  const matchesArchive: Row[] = [];
  for (let i = 0; i < 1680; i++) {
    const [t1, t2] = i % 2 === 0 ? ['A', 'B'] : ['I', 'H'];
    const sweep = i % 4 === 0;
    matchesArchive.push({
      ...match(i, 'S0', t1, t2, t1, 2, sweep ? 0 : 1, divisionOf),
      team1: undefined,
      team2: undefined,
    });
  }

  const teamDetailsArchive = ['A', 'B', 'C', 'H', 'I'].flatMap((id) =>
    (['S1', 'S2'] as const).map((season) => ({
      team_id: id,
      season_id: season,
      divisionname: id === 'H' ? 'Hidden' : divisionOf(id),
    }))
  );

  playoffSeq = 0;
  const playoffMatches = [
    // Competitive brackets (weight 1.0, at or over 0.89)
    playoff('B1', 'I', 'A', 'I', 2, 0),
    playoff('B1', 'A', 'H', 'A', 2, 1),
    playoff('B2', 'A', 'I', 'A', 2, 1),
    playoff('B2', 'I', 'H', 'I', 2, 0),
    // A Recreational bracket (0.35)
    playoff('B3', 'C', 'B', 'B', 1, 2),
    playoff('B3', 'U', 'C', 'U', 2, 0),
    playoff('B3', 'B', 'U', 'U', 1, 2),
    playoff('B3', 'U', 'B', 'B', 1, 2),
    playoff('B8', 'B', 'A', 'B', 2, 1),
    // A bye: a winner, one empty slot. It is in no record.
    playoff('B1', 'A', null, 'A', 0, 0),
    // Not played yet: no winner
    playoff('B8', 'C', 'B', null, 0, 0),
    ...(inSeason ? [playoff('B9', 'A', 'B', 'A', 2, 0), playoff('B9', 'C', 'A', 'A', 1, 2)] : []),
  ];

  const brackets = [
    {
      id: 'B1',
      season_id: 'S1',
      divisions: { division_weight: 1, display_division: 'Competitive' },
    },
    {
      id: 'B2',
      season_id: 'S2',
      divisions: { division_weight: 1, display_division: 'Competitive' },
    },
    {
      id: 'B3',
      season_id: 'S2',
      divisions: { division_weight: 0.35, display_division: 'Recreational' },
    },
    {
      id: 'B8',
      season_id: 'S8',
      divisions: { division_weight: 0.7, display_division: 'Intermediate' },
    },
    {
      id: 'B9',
      season_id: 'S9',
      divisions: { division_weight: 1, display_division: 'Competitive' },
    },
  ];

  db.teams = teams;
  db.tables = {
    teams: teams.map((t) => ({
      id: t.id,
      divisions: { division_weight: weightOf(t.divisionName as string) },
    })),
    team_season_stats: teamSeasonStats,
    matches,
    matches_archive: matchesArchive,
    team_details_archive: teamDetailsArchive,
    playoff_matches: playoffMatches,
    brackets,
    seasons: (Object.keys(SEASONS) as SeasonId[]).map((id) => ({
      id,
      is_active: id === activeSeason,
    })),
    divisions: DIVISIONS,
    v_power_score_team_matches_rated: [
      {
        opponent_id: 'H',
        season_id: 'S8',
        opp_division_id: DIVISION_ID.Competitive,
        resolved_by: 'snapshot',
        match_date: '2026-06-10',
        match_id: 'x1',
        source: 'regular',
        team_id: 'A',
      },
    ],
  };
};

// ─── Running both paths ──────────────────────────────────────────────────────

const freshClient = () =>
  new QueryClient({ defaultOptions: { queries: { retry: false, gcTime: Infinity } } });

const readRows = async (options: Parameters<typeof useCareerRankings>[0]) => {
  const client = freshClient();
  const wrapper = ({ children }: { children: React.ReactNode }) => (
    <QueryClientProvider client={client}>{children}</QueryClientProvider>
  );
  const { result } = renderHook(() => useCareerRankings(options), { wrapper });
  await waitFor(() => expect(result.current.data).toBeDefined(), { timeout: 5000 });
  expect(result.current.error).toBeNull();
  return result.current.data as CareerRanking[];
};

/** Every field the career table, its phone cards and its CSV show, as shown. */
const shown = (rows: CareerRanking[]) =>
  rows.map((r, index) => ({
    rank: index + 1,
    teamId: r.teamId,
    teamName: r.teamName,
    logo: r.imageUrl || r.logoUrl,
    divisionName: r.divisionName,
    power: r.careerPowerScore,
    powerShown: formatPowerScore(r.careerPowerScore),
    powerCsv: r.careerPowerScore.toFixed(2),
    record: `${r.careerMatchWins}-${r.careerMatchLosses}`,
    winPct: r.careerWinPercentage,
    winPctShown: (r.careerWinPercentage * 100).toFixed(1),
    games: `${r.careerGameWins}-${r.careerGameLosses}`,
    gameWinPct: r.careerGameWinPercentage,
    gameWinPctShown: (r.careerGameWinPercentage * 100).toFixed(1),
    playoff: `${r.careerPlayoffWins}-${r.careerPlayoffLosses}`,
    playoffWinPct: r.careerPlayoffWinPercentage,
    titles: r.championships,
    runnerUps: r.runnerUps,
    sos: r.careerSos,
    sosShown: r.careerSos.toFixed(3),
    playoffFinishes: r.playoffFinishes,
  }));

/**
 * The rows with the fields only the full read can work out taken away, and the note that
 * only the table's rows carry (seasonRecords, for useCheckedCareerTable).
 */
const withoutSweepAndClutch = (rows: CareerRanking[]) =>
  rows.map(
    ({
      careerSweepRate: _s,
      careerClutchWinPct: _c,
      careerClutchGame3s: _g,
      seasonRecords: _r,
      ...rest
    }) => rest
  );

const tablesRead = (from: number) => db.reads.slice(from).map((read) => read.table);

beforeEach(() => {
  db.reads = [];
  db.pages = {};
  db.teamListReads = 0;
  clearDivisionWeightsCache();
  clearRealDivisionOverridesCache();
});

describe.each([
  { label: 'off-season (no active season, a leftover row in matches)', activeSeason: null },
  { label: 'in season (more than one page of matches, playoffs live)', activeSeason: 'S9' },
] as const)('career table path, $label', ({ activeSeason }) => {
  beforeEach(() => buildLeague({ activeSeason }));

  it.each([true, false])(
    'shows the same rows, in the same order, as the full read (includeHidden %s)',
    async (includeHidden) => {
      const full = await readRows({ includeHidden });
      const fullReads = db.reads.length;
      const table = await readRows({ includeHidden, tableOnly: true });

      expect(shown(table)).toEqual(shown(full));
      // Everything but sweep and clutch, raw values included.
      expect(withoutSweepAndClutch(table)).toEqual(withoutSweepAndClutch(full));
      // The fixture really exercises what the table path leaves out.
      expect(full.some((r) => r.careerSweepRate > 0 || r.careerClutchGame3s > 0)).toBe(true);
      expect(table.every((r) => r.careerSweepRate === 0 && r.careerClutchGame3s === 0)).toBe(true);
      // The cases the fixture is built for.
      const byId = new Map(table.map((r) => [r.teamId, r]));
      expect(byId.get('N')?.careerSos).toBe(0.5);
      expect(byId.get('I')?.championships).toBe(1);
      expect(byId.get('T1')?.careerPowerScore).toBe(byId.get('T2')?.careerPowerScore);
      expect(byId.has('Z')).toBe(false);
      expect(byId.has('H')).toBe(includeHidden);
      // Two played wins, plus two more in the live playoffs. The bye is not one.
      expect(byId.get('A')?.careerPlayoffWins).toBe(activeSeason ? 4 : 2);
      expect(byId.get('U')?.runnerUps).toBe(1);

      // The full read asks for what the table does not show; the table path does not.
      expect(tablesRead(0).slice(0, fullReads)).toEqual(
        expect.arrayContaining([
          'matches_archive',
          'team_details_archive',
          'v_power_score_team_matches_rated',
        ])
      );
      const tableReads = tablesRead(fullReads);
      expect(tableReads).not.toContain('matches_archive');
      expect(tableReads).not.toContain('team_details_archive');
      expect(tableReads).not.toContain('v_power_score_team_matches_rated');
      const tableMatchSelect = db.reads.slice(fullReads).find((read) => read.table === 'matches');
      expect(tableMatchSelect?.columns).not.toContain('divisions');
    }
  );

  it('asks for the team list once, through the shared teams query', async () => {
    await readRows({ includeHidden: true, tableOnly: true });

    expect(db.teamListReads).toBe(1);
  });
});

describe('career table path, paging', () => {
  beforeEach(() => buildLeague({ activeSeason: 'S9' }));

  it('reads every page of matches (1,150 completed rows)', async () => {
    await readRows({ includeHidden: true, tableOnly: true });

    expect(db.pages.matches).toBe(2);
  });
});

describe('computeCareerTableTotals', () => {
  beforeEach(() => buildLeague({ activeSeason: null }));

  // Off-season the reads start after the small seasons read, not after the
  // teams read: none of them needs the team ids.
  it('starts its reads before the team list arrives', async () => {
    let listTeams: (teams: Team[]) => void = () => undefined;
    const teamList = new Promise<Team[]>((resolve) => {
      listTeams = resolve;
    });

    const pending = computeCareerTableTotals(teamList);
    await Promise.resolve();

    // (brackets too, unless an earlier test left them in the 5-minute cache)
    expect(tablesRead(0)).toEqual(
      expect.arrayContaining([
        'teams',
        'team_season_stats',
        'matches',
        'playoff_matches',
        'seasons',
        'divisions',
      ])
    );

    listTeams(db.teams as Team[]);
    const { teams, totals } = await pending;
    expect(teams).toBe(db.teams);
    expect([...totals.keys()]).toEqual((db.teams as Team[]).map((t) => t.id));
  });
});
