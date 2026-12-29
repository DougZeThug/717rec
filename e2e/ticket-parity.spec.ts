import { mkdirSync } from 'node:fs';
import { join } from 'node:path';

import type { Page, Route } from '@playwright/test';
import { expect, test } from '@playwright/test';

import {
  fulfillRows,
  fulfillServerError,
  LEAGUE_TIME_ZONE,
  leagueTime,
  matchRow,
  mockLeague,
  seedMemberAuth,
  teamNamed,
  uuid,
} from './helpers/leagueMocks';
import { jsonResponse, stubSupabase } from './helpers/supabaseMocks';

/**
 * A member's own matches are on two pages: "Your matches" on Home and "Your
 * night" on the Schedule. The same match must say and open the same thing on
 * both. Every request is answered here; nothing reaches a real backend.
 */

const SHOTS_DIR = process.env.TICKET_SHOTS ?? '/tmp/shots/ticket';
mkdirSync(SHOTS_DIR, { recursive: true });

const MY_TEAM = teamNamed('Rail Riders');
const OPPONENT = teamNamed('Bag Bandits');
const LATE_OPPONENT = teamNamed('Corn Stars');
const OLD_OPPONENT = teamNamed('Hole Hunters');
const NIGHT = '2026-12-17';
const LAST_NIGHT = '2026-12-10';

const early = matchRow(7401, MY_TEAM, OPPONENT, leagueTime(NIGHT, 19, 0), 1);
const late = matchRow(7402, LATE_OPPONENT, MY_TEAM, leagueTime(NIGHT, 20, 30), 2);
const old = matchRow(7403, MY_TEAM, OLD_OPPONENT, leagueTime(LAST_NIGHT, 19, 0), 1);
type Match = typeof early;

/** The match as saved: the member's team won it 2–1. */
const won = (match: Match) => ({
  ...match,
  iscompleted: true,
  winner_id: MY_TEAM.team_id,
  loser_id: match.team1_id === MY_TEAM.team_id ? match.team2_id : match.team1_id,
  team1_game_wins: match.team1_id === MY_TEAM.team_id ? 2 : 1,
  team2_game_wins: match.team1_id === MY_TEAM.team_id ? 1 : 2,
});

/** One recorded game, started and not over. */
const gameOf = (id: number, match: Match) => ({
  id: uuid(id),
  match_id: match.id,
  game_number: 1,
  team1_score: 0,
  team2_score: 0,
  status: 'in_progress',
  winner_team_id: null,
  matches: { team1_id: match.team1_id, team2_id: match.team2_id },
});

const preflight = (route: Route) =>
  route.request().method() === 'OPTIONS' ? route.fulfill(jsonResponse(null, 204)) : null;

/** The league at 8 PM on the night, with these matches and recorded games. */
const setUp = async (page: Page, matches: unknown[], games: ReturnType<typeof gameOf>[]) => {
  const league = { gamesFail: false };
  await page.clock.setFixedTime(new Date(leagueTime(NIGHT, 20, 0)));
  await stubSupabase(page);
  await page.routeWebSocket(/supabase\.co/, (ws) => ws.close());
  await seedMemberAuth(page, MY_TEAM);
  await mockLeague(page, { matches });
  await page.route(/\/rest\/v1\/games/, (route) => {
    if (league.gamesFail) return preflight(route) ?? fulfillServerError(route);
    const url = decodeURIComponent(route.request().url());
    return (
      preflight(route) ??
      fulfillRows(
        route,
        games.filter((game) => url.includes(game.match_id))
      )
    );
  });
  return league;
};

const PAGES = [
  { name: 'Home', path: '/', title: 'Your matches' },
  { name: 'Schedule', path: `/schedule?date=${NIGHT}`, title: 'Your night' },
];
const card = (page: Page, title: string) =>
  page.locator('section').filter({ has: page.getByRole('heading', { name: title, exact: true }) });

test.use({ timezoneId: LEAGUE_TIME_ZONE, viewport: { width: 390, height: 844 } });

for (const { name, path, title } of PAGES) {
  test.describe(name, () => {
    test('a final with recorded games opens them; a final without stays plain', async ({
      page,
    }) => {
      await setUp(page, [won(early), won(late)], [gameOf(1, early)]);
      await page.goto(path);
      const ticket = card(page, title);
      await expect(ticket.getByText('W 2–1')).toHaveCount(2);

      const games = ticket.getByRole('link', { name: /View games/ });
      await expect(games).toHaveCount(1);
      await expect(games).toHaveAccessibleName(/View games, Rail Riders vs Bag Bandits$/);
      await games.click();
      await expect(page).toHaveURL(new RegExp(`/matches/${early.id}/live$`));

      // Back: the same page, the same night, and the focus on the link pressed.
      await page.goBack();
      await expect(page).toHaveURL((url) => `${url.pathname}${url.search}` === path);
      await expect(games).toBeFocused();
    });

    test('a failed live check says so, names no next match, and tries again', async ({ page }) => {
      const league = await setUp(page, [early, late], []);
      league.gamesFail = true;
      await page.goto(path);
      const ticket = card(page, title);
      await expect(ticket.getByText(/Live scores couldn’t be checked/)).toBeVisible({
        timeout: 20_000,
      });
      await expect(ticket.getByText('Up next')).toHaveCount(0);
      await expect(ticket.locator('a.bg-paper-orange')).toHaveCount(0);
      await page.screenshot({ path: join(SHOTS_DIR, `${name}-check-failed.png`) });

      league.gamesFail = false;
      await ticket.getByRole('button', { name: 'Try again' }).click();
      await expect(ticket.getByText('Up next')).toHaveCount(1);
      await expect(ticket.getByText(/Live scores couldn’t be checked/)).toHaveCount(0);
      await expect(ticket.getByText('Board not listed')).toBeVisible();
      await page.screenshot({ path: join(SHOTS_DIR, name + '-next.png') });
    });
  });
}

test('during a live match, an old report waits quietly beside it', async ({ page }) => {
  await setUp(page, [early, late, old], [gameOf(1, early)]);
  await page.goto('/');
  const ticket = card(page, 'Your matches');
  await expect(
    ticket.getByRole('link', { name: 'Resume live scoring, Rail Riders vs Bag Bandits' })
  ).toHaveClass(/bg-paper-orange/);
  const report = ticket.getByRole('button', { name: /^Report final score/ });
  await expect(report).toBeVisible();
  await ticket.screenshot({ path: join(SHOTS_DIR, 'old-report-beside-live.png') });
  // One filled button: Resume. The report is an outline, as large to tap.
  const fill = await report.evaluate((button) => getComputedStyle(button).backgroundColor);
  const resume = await ticket
    .getByRole('link', { name: /^Resume live scoring/ })
    .evaluate((link) => getComputedStyle(link).backgroundColor);
  expect(fill).not.toBe(resume);
  expect((await report.boundingBox())?.height).toBeGreaterThanOrEqual(36);
});

test('a prior night keeps the report and the date through Back', async ({ page }) => {
  await setUp(page, [early, late, old], []);
  await page.goto('/schedule?date=' + LAST_NIGHT);
  const ticket = card(page, 'Your night');
  await expect(ticket.getByText(/Score owed/)).toBeVisible();
  await expect(ticket.getByText(/Up next/)).toHaveCount(0);
  await expect(ticket.getByRole('button', { name: /Report final/ })).toBeVisible();
  await page.screenshot({ path: join(SHOTS_DIR, 'old-night.png') });
  await ticket.getByRole('link', { name: /Live scoring/ }).click();
  await expect(page).toHaveURL(new RegExp('/matches/' + old.id + '/live'));
  await page.goBack();
  await expect(page).toHaveURL(new RegExp('date=' + LAST_NIGHT));
  await expect(ticket.getByText(/Score owed/)).toBeVisible();
});
