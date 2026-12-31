import type { Page } from '@playwright/test';

import { jsonResponse, stubSupabase } from './supabaseMocks';

/**
 * One closed season of a league that does not exist: four teams, eight regular
 * results and the seven matches of a double elimination bracket with a second final.
 * The Aces lose to the Bulls in the winners' final, and then beat them two times: 8–1.
 * Every page reads the same rows, so a spec can correct a result and compare the pages.
 */

export const SEASON = '0f0f0f0f-0000-4000-8000-000000002026';
const BRACKET = 'b0b0b0b0-0000-4000-8000-000000000001';
const teamIds = {
  Aces: 'a0000000-0000-4000-8000-000000000001',
  Bulls: 'b0000000-0000-4000-8000-000000000002',
  Chips: 'c0000000-0000-4000-8000-000000000003',
  Dukes: 'd0000000-0000-4000-8000-000000000004',
};
type Name = keyof typeof teamIds;
type Games = [number, number];
export const teamId = (name: Name) => teamIds[name];
const names = Object.keys(teamIds) as Name[];

/** 'id: team 1, games, team 2', and the night or the round. */
const REGULAR: [string, Name, Games, Name, string][] = [
  ['01', 'Aces', [2, 0], 'Dukes', '2026-10-01T23:00:00+00:00'],
  ['02', 'Bulls', [2, 1], 'Chips', '2026-10-01T23:30:00+00:00'],
  ['03', 'Aces', [2, 1], 'Chips', '2026-10-08T23:00:00+00:00'],
  ['04', 'Bulls', [2, 0], 'Dukes', '2026-10-08T23:30:00+00:00'],
  ['05', 'Aces', [2, 1], 'Bulls', '2026-10-15T23:00:00+00:00'],
  ['06', 'Chips', [2, 0], 'Dukes', '2026-10-15T23:30:00+00:00'],
  ['07', 'Aces', [2, 0], 'Dukes', '2026-10-22T23:00:00+00:00'],
  ['08', 'Bulls', [2, 0], 'Chips', '2026-10-22T23:30:00+00:00'],
];
const PLAYOFFS: [string, Name, Games, Name, string, number, number][] = [
  ['11', 'Aces', [2, 0], 'Dukes', 'winners', 1, 1],
  ['12', 'Bulls', [2, 0], 'Chips', 'winners', 1, 2],
  ['13', 'Aces', [1, 2], 'Bulls', 'winners', 2, 1],
  ['14', 'Dukes', [0, 2], 'Chips', 'losers', 1, 1],
  ['15', 'Aces', [2, 0], 'Chips', 'losers', 2, 1],
  ['16', 'Bulls', [1, 2], 'Aces', 'finals', 1, 1],
  ['17', 'Bulls', [0, 2], 'Aces', 'finals', 2, 1],
];
const PLACES: Record<Name, number> = { Aces: 1, Bulls: 2, Chips: 3, Dukes: 4 };

const matchId = (short: string) => `000000${short}-0000-4000-8000-000000000000`;
const decide = (one: Name, [us, them]: Games, two: Name) => ({
  team1_id: teamIds[one],
  team2_id: teamIds[two],
  winner_id: teamIds[us > them ? one : two],
  loser_id: teamIds[us > them ? two : one],
});
const season = {
  id: SEASON,
  name: 'Fall 2026',
  start_date: '2026-10-01',
  end_date: '2026-11-19',
  is_active: false,
  playoffs_active: false,
  is_archived: true,
};
const bracket = {
  id: BRACKET,
  season_id: SEASON,
  title: 'Competitive Playoffs',
  format: 'Double Elimination',
  state: 'completed',
  uses_brackets_manager: true,
  wb_champion_id: teamIds.Aces,
  divisions: { name: 'Competitive', display_division: 'Competitive', division_weight: 1 },
  seasons: season,
};

const matches = REGULAR.map(([short, one, games, two, date]) => ({
  id: matchId(short),
  season_id: SEASON,
  date,
  iscompleted: true,
  ...decide(one, games, two),
  team1_game_wins: games[0],
  team2_game_wins: games[1],
}));
const playoffs = PLAYOFFS.map(([short, one, games, two, match_type, round, position]) => ({
  id: matchId(short),
  bracket_id: BRACKET,
  match_type,
  round,
  position,
  ...decide(one, games, two),
  team1_score: games[0],
  team2_score: games[1],
  brackets: bracket,
}));

/** The season records as they were stored on the last night: they never change after it. */
const stats = names.map((name) => {
  const id = teamIds[name];
  const all = [
    ...matches.map((row) => ({ ...row, games: [row.team1_game_wins, row.team2_game_wins] })),
    ...playoffs.map((row) => ({ ...row, games: [row.team1_score, row.team2_score] })),
  ].filter((row) => [row.team1_id, row.team2_id].includes(id));
  const wins = all.filter((row) => row.winner_id === id).length;
  const sum = (side: 0 | 1) =>
    all.reduce((total, row) => total + row.games[row.team1_id === id ? side : 1 - side], 0);
  return {
    team_id: id,
    season_id: SEASON,
    match_wins: wins,
    match_losses: all.length - wins,
    game_wins: sum(0),
    game_losses: sum(1),
    sos: 0.8,
    power_score: { Aces: 0.81, Bulls: 0.74, Chips: 0.55, Dukes: 0.4 }[name],
    champion: PLACES[name] === 1,
    runner_up: PLACES[name] === 2,
    playoff_rank: PLACES[name],
    division_name: 'Competitive',
    seasons: season,
    teams: { id, name, logo_url: null, image_url: null },
  };
});

export const smallLeague = () => ({
  seasons: [season],
  brackets: [bracket],
  team_season_stats: structuredClone(stats),
  matches_archive: structuredClone(matches),
  playoff_matches: structuredClone(playoffs),
  teams: names.map((name) => ({
    id: teamIds[name],
    name,
    logo_url: null,
    image_url: null,
    divisions: { name: 'Competitive', display_division: 'Competitive' },
  })),
  // The seals that the league gave out on the last night.
  team_badge_events: (
    [
      ['Aces', 'competitive_champion'],
      ['Bulls', 'competitive_runner_up'],
    ] as const
  ).map(([name, badge_type]) => ({
    id: `badge-${name}`,
    team_id: teamIds[name],
    badge_type,
    season_id: SEASON,
    awarded_at: '2026-11-19T23:00:00+00:00',
    created_at: '2026-11-19T23:00:00+00:00',
    metadata: { season_name: 'Fall 2026', division_name: 'Competitive' },
    is_active: true,
    seasons: season,
  })),
  participant: names.map((name, index) => ({
    id: index + 1,
    tournament_id: BRACKET,
    team_id: teamIds[name],
    name,
    position: index + 1,
  })),
  v_team_details: names.map((name) => ({
    team_id: teamIds[name],
    name,
    logo_url: null,
    image_url: null,
    // Between two seasons nobody has a result.
    wins: 0,
    losses: 0,
    game_wins: 0,
    game_losses: 0,
    division_id: 'Competitive',
    divisionname: 'Competitive',
    sos: null,
    power_score: null,
    career_power_score: null,
    win_percentage: null,
    game_win_percentage: null,
    players: [],
    created_at: '2025-01-01T00:00:00.000Z',
    close_match_losses: 0,
  })),
});
export type SmallLeague = ReturnType<typeof smallLeague>;

/** The league corrects one stored score. The season records keep their old figures. */
export const correct = (league: SmallLeague, short: string, [one, two]: Games) => {
  const id = matchId(short);
  const regular = league.matches_archive.find((row) => row.id === id);
  const playoff = league.playoff_matches.find((row) => row.id === id);
  if (regular) Object.assign(regular, { team1_game_wins: one, team2_game_wins: two });
  if (playoff) Object.assign(playoff, { team1_score: one, team2_score: two });
  const row = regular ?? playoff;
  if (!row) throw new Error(`no match ${short}`);
  const sides = [row.team1_id, row.team2_id];
  [row.winner_id, row.loser_id] = one > two ? sides : sides.reverse();
};

/** The value of a row under a filter's name: "brackets.season_id" is on the embedded row. */
const valueOf = (row: object, path: string) =>
  path
    .split('.')
    .reduce<unknown>((value, key) => (value as Record<string, unknown> | null)?.[key], row);
const passes = (row: object, path: string, filter: string): boolean => {
  const value = valueOf(row, path);
  if (value === undefined) return true;
  if (filter === 'not.is.null') return value !== null;
  if (filter.startsWith('eq.')) return String(value) === filter.slice(3);
  if (filter.startsWith('in.')) return filter.includes(String(value));
  return true;
};
const isAsked = (row: object, url: URL) =>
  [...url.searchParams].every(([key, filter]) => {
    if (['select', 'order', 'limit', 'offset'].includes(key)) return true;
    if (key !== 'or') return passes(row, key, filter);
    return filter
      .slice(1, -1)
      .split(',')
      .some((part) => {
        const [column, ...rest] = part.split('.');
        return passes(row, column, rest.join('.'));
      });
  });

/** The two reads that the database works out itself, for the series of two teams. */
const meetingsOf = (league: SmallLeague, us: string) =>
  [
    ...league.matches_archive.map((row) => ({
      ...row,
      games: [row.team1_game_wins, row.team2_game_wins],
    })),
    ...league.playoff_matches.map((row) => ({
      ...row,
      date: '2026-11-01T00:00:00+00:00',
      games: [row.team1_score, row.team2_score],
    })),
  ]
    .filter((row) => row.team1_id === us || row.team2_id === us)
    .map((row) => ({ row, side: row.team1_id === us ? 0 : 1 }));
const headToHead = (league: SmallLeague, us: string) =>
  names.flatMap((name) => {
    const met = meetingsOf(league, us).filter(({ row }) =>
      [row.team1_id, row.team2_id].includes(teamIds[name])
    );
    if (teamIds[name] === us || met.length === 0) return [];
    const wins = met.filter(({ row }) => row.winner_id === us).length;
    const games = (own: boolean) =>
      met.reduce((sum, { row, side }) => sum + row.games[own ? side : 1 - side], 0);
    return {
      team_id: us,
      opponent_id: teamIds[name],
      matches_played: met.length,
      wins,
      losses: met.length - wins,
      game_wins: games(true),
      game_losses: games(false),
      // A percentage with one decimal, as the database view gives it: 75, not 0.75.
      win_pct: Math.round((wins / met.length) * 1000) / 10,
      last_played_at: '2026-11-19T23:00:00+00:00',
    };
  });
const nameOf = (id: string) => names.find((name) => teamIds[name] === id);
const matchHistory = (league: SmallLeague, us: string, them: string) =>
  meetingsOf(league, us)
    .filter(({ row }) => [row.team1_id, row.team2_id].includes(them))
    .map(({ row }) => ({
      id: row.id,
      date: row.date,
      location: null,
      team1_id: row.team1_id,
      team2_id: row.team2_id,
      team1_name: nameOf(row.team1_id),
      team2_name: nameOf(row.team2_id),
      team1_score: row.games[0],
      team2_score: row.games[1],
      team1_game_wins: row.games[0],
      team2_game_wins: row.games[1],
      winner_id: row.winner_id,
      winner_name: nameOf(row.winner_id),
    }));

/** Answers every page of the app from the rows of `league`, as they are at that moment. */
export const stubSmallLeague = async (page: Page, league: SmallLeague) => {
  await stubSupabase(page);
  await page.route(/\/rest\/v1\/[a-z_]+\?/, (route) => {
    const request = route.request();
    if (request.method() === 'OPTIONS') return route.fulfill(jsonResponse(null, 204));
    const url = new URL(request.url());
    const table = url.pathname.split('/').pop() ?? '';
    const rows = ((league as Record<string, object[]>)[table] ?? []).filter((row) =>
      isAsked(row, url)
    );
    const isOne = request.headers().accept?.includes('vnd.pgrst.object');
    return route.fulfill(jsonResponse(isOne ? (rows[0] ?? null) : rows));
  });
  await page.route(
    /\/rest\/v1\/rpc\/(get_head_to_head_records|get_opponent_match_history)$/,
    (route) => {
      const request = route.request();
      if (request.method() === 'OPTIONS') return route.fulfill(jsonResponse(null, 204));
      const { p_team_id, p_opponent_id } = request.postDataJSON() as Record<string, string>;
      const rows = p_opponent_id
        ? matchHistory(league, p_team_id, p_opponent_id)
        : headToHead(league, p_team_id);
      return route.fulfill(jsonResponse(rows));
    }
  );
};
