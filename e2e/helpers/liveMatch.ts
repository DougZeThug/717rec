import type { Page, Route } from '@playwright/test';
import { expect } from '@playwright/test';

import {
  fulfillRows,
  leagueDay,
  leagueTime,
  matchRow,
  mockLeague,
  seedMemberAuth,
  teamNamed,
  uuid,
} from './leagueMocks';
import { type Realtime, serveRealtime } from './realtime';
import { jsonResponse, stubSupabase } from './supabaseMocks';

/**
 * One live match kept in memory, with Game 1 in progress and one or more pages
 * that score it. Nothing reaches a real backend.
 */

export const HOME = teamNamed('Rail Riders');
export const AWAY = { ...teamNamed('Bag Bandits'), name: 'Burning Holes & Taking Souls' };
export const MATCH_ID = matchRow(600, HOME, AWAY, leagueTime(leagueDay(0), 19, 0), 1).id;

export type Row = Record<string, unknown>;

/** What the league answers with when it refuses a write. */
interface Refusal {
  code: string;
  status: number;
}

export interface League {
  rounds: Row[];
  games: Row[];
  /** Every request that would change a round, in order. */
  roundWrites: { method: string; url: URL }[];
  /** Every write to the games table: the end of a game is one of these. */
  gameWrites: Row[];
  /** The next save answers with this error once. */
  failNext: Refusal | null;
  /** Holds back the answer to a save, a delete or a read of rounds. */
  hold: (method: string) => Promise<void> | undefined;
  /** The other phone: changes the match, and tells this page about it. */
  live: Realtime;
}

const preflight = (route: Route) =>
  route.request().method() === 'OPTIONS' ? route.fulfill(jsonResponse(null, 204)) : null;

/** A game as the league stores it. Game 1 is in progress unless a test says otherwise. */
export const storedGame = (gameNumber: number, overrides: Row = {}): Row => ({
  id: uuid(699 + gameNumber),
  match_id: MATCH_ID,
  game_number: gameNumber,
  team1_score: 0,
  team2_score: 0,
  status: 'in_progress',
  winner_team_id: null,
  started_at: '2026-01-01T00:00:00Z',
  completed_at: null,
  created_at: '2026-01-01T00:00:00Z',
  updated_at: '2026-01-01T00:00:00Z',
  ...overrides,
});

export const GAME_ID = uuid(700);

export const savedRound = (
  roundNumber: number,
  team1: number,
  team2: number,
  overrides: Row = {}
): Row => ({
  id: uuid(900 + roundNumber),
  match_id: MATCH_ID,
  game_id: GAME_ID,
  round_number: roundNumber,
  team1_score: team1,
  team2_score: team2,
  net_points: Math.abs(team1 - team2),
  winner_team: [2, null, 1][Math.sign(team1 - team2) + 1],
  ...Object.fromEntries(
    ['team1', 'team2'].flatMap((side) =>
      ['in', 'on', 'off'].map((bags) => [`${side}_bags_${bags}`, null])
    )
  ),
  created_at: '2026-01-01T00:00:00Z',
  ...overrides,
});

/** The rows a request asks for: its `column=eq.value` filters, its order and its limit. */
const matching = (rows: Row[], url: URL): Row[] => {
  const filters = [...url.searchParams].filter(([, value]) => value.startsWith('eq.'));
  const found = rows.filter((row) =>
    filters.every(([column, value]) => String(row[column]) === value.slice(3))
  );
  if (url.searchParams.get('order')?.startsWith('round_number.desc')) {
    found.sort((a, b) => Number(b.round_number) - Number(a.round_number));
  }
  return found.slice(0, Number(url.searchParams.get('limit') ?? found.length));
};

interface MatchOptions {
  /** Resolves when the player names may load. */
  names?: Promise<void>;
  rounds?: Row[];
  games?: Row[];
  /** Other names for the two teams. */
  teamNames?: [string, string];
  /** Keep the live connection open, so that `league.live` can report changes. */
  isLive?: boolean;
}

export const openMatch = async (
  page: Page,
  {
    names = Promise.resolve(),
    rounds = [],
    games = [storedGame(1)],
    teamNames = [HOME.name, AWAY.name],
    isLive = false,
  }: MatchOptions = {}
): Promise<League> => {
  await stubSupabase(page);
  let live: Realtime = { send: () => undefined };
  if (isLive) live = await serveRealtime(page);
  else await page.routeWebSocket(/supabase\.co/, (ws) => ws.close());
  const league: League = {
    rounds,
    games,
    roundWrites: [],
    gameWrites: [],
    failNext: null,
    hold: () => undefined,
    live,
  };
  const match = {
    ...matchRow(600, HOME, AWAY, leagueTime(leagueDay(0), 19, 0), 1),
    best_of: 3,
    team1: { id: HOME.team_id, name: teamNames[0], logo_url: null, image_url: null },
    team2: { id: AWAY.team_id, name: teamNames[1], logo_url: null, image_url: null },
  };
  await seedMemberAuth(page, HOME);
  await mockLeague(page);
  await page.route(
    /\/rest\/v1\/matches/,
    (route) => preflight(route) ?? fulfillRows(route, [match])
  );
  await page.route(/\/rest\/v1\/games/, (route) => {
    const url = new URL(route.request().url());
    const found = matching(league.games, url);
    if (route.request().method() === 'PATCH') {
      const change = route.request().postDataJSON() as Row;
      league.gameWrites.push(change);
      for (const game of found) Object.assign(game, change);
    }
    return preflight(route) ?? fulfillRows(route, found);
  });
  const players = [HOME, HOME, AWAY, AWAY].map((team, index) => ({
    id: uuid(800 + index),
    team_id: team.team_id,
    display_name: ['Alex', 'Sam', 'Jo', 'Chris'][index],
    profile_id: null,
    is_active: true,
    created_at: '2026-01-01T00:00:00Z',
  }));
  await page.route(/\/rest\/v1\/team_players/, async (route) => {
    const url = route.request().url();
    await names;
    return (
      preflight(route) ??
      fulfillRows(
        route,
        players.filter((player) => url.includes(player.team_id))
      )
    );
  });
  await page.route(
    /\/rest\/v1\/game_players/,
    (route) =>
      preflight(route) ??
      fulfillRows(
        route,
        league.games.flatMap((game, gameIndex) =>
          players.map((player, index) => ({
            id: uuid(850 + gameIndex * 4 + index),
            game_id: game.id,
            team_id: player.team_id,
            player_id: player.id,
            slot: (index % 2) + 1,
            created_at: '2026-01-01T00:00:00Z',
          }))
        )
      )
  );
  await page.route(/\/rest\/v1\/match_rounds/, async (route) => {
    const method = route.request().method();
    if (method === 'OPTIONS') return preflight(route);
    const url = new URL(route.request().url());
    if (method !== 'GET') league.roundWrites.push({ method, url });
    await league.hold(method);
    if (method === 'POST') {
      if (league.failNext) {
        const { code, status } = league.failNext;
        league.failNext = null;
        return route.fulfill(
          jsonResponse({ code, message: 'no', details: null, hint: null }, status)
        );
      }
      const sent = route.request().postDataJSON() as Row;
      // The database keeps one row for a round number of a game.
      if (
        matching(
          league.rounds,
          new URL(
            `${url.origin}?round_number=eq.${String(sent.round_number)}&game_id=eq.${String(sent.game_id)}`
          )
        ).length
      ) {
        return route.fulfill(
          jsonResponse({ code: '23505', message: 'duplicate', details: null, hint: null }, 409)
        );
      }
      const row = {
        ...savedRound(
          Number(sent.round_number),
          Number(sent.team1_score),
          Number(sent.team2_score)
        ),
        ...sent,
      };
      league.rounds.push(row);
      return fulfillRows(route, [row]);
    }
    const found = matching(league.rounds, url);
    if (method === 'DELETE') {
      league.rounds = league.rounds.filter((row) => !found.includes(row));
    }
    return fulfillRows(
      route,
      found.map((row) => ({
        ...row,
        game: { status: league.games.find(({ id }) => id === row.game_id)?.status },
      }))
    );
  });
  await page.goto(`/matches/${MATCH_ID}/live`);
  await expect(
    page.getByRole('button', { name: /^(Save Round|End Game \d|Reopen Game \d .*)$/ })
  ).toBeVisible({
    timeout: 20_000,
  });
  return league;
};

export const grid = (page: Page, team: string) =>
  page.getByRole('group', { name: `${team} round score`, exact: true });
export const tap = (page: Page, team: string, score: number) =>
  grid(page, team)
    .getByRole('button', { name: String(score), exact: true })
    .click();
