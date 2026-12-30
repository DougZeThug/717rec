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
  winner_team_id: null as string | null,
  matches: { team1_id: match.team1_id, team2_id: match.team2_id },
});

const preflight = (route: Route) =>
  route.request().method() === 'OPTIONS' ? route.fulfill(jsonResponse(null, 204)) : null;

/** The league with these matches and recorded games, at 8 PM on the night unless told. */
const setUp = async (
  page: Page,
  matches: unknown[],
  games: ReturnType<typeof gameOf>[],
  now = leagueTime(NIGHT, 20, 0)
) => {
  const league = {
    gamesFail: false,
    /** While set, the answer about the live scores of this match is held back. */
    holds: null as { id: string; until: Promise<void> } | null,
  };
  await page.clock.setFixedTime(new Date(now));
  await stubSupabase(page);
  await page.routeWebSocket(/supabase\.co/, (ws) => ws.close());
  await seedMemberAuth(page, MY_TEAM);
  await mockLeague(page, { matches });
  await page.route(/\/rest\/v1\/games/, async (route) => {
    if (league.gamesFail) return preflight(route) ?? fulfillServerError(route);
    const url = decodeURIComponent(route.request().url());
    if (league.holds && url.includes(league.holds.id)) await league.holds.until;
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

/**
 * 16 hours after its start, an unscored match is owed a score. The Schedule used
 * to call the same match "Up next". The 7:00 match gets there at 11:00 AM on
 * Friday, the 8:30 one at 12:30 PM.
 */
test.describe('a night that is over, with a score missing', () => {
  const MORNING_AFTER = '2026-12-18';
  const owed = (page: Page, title: string) => card(page, title).getByText(/^Score owed/);
  const reportFor = (page: Page, title: string, opponent: string) =>
    card(page, title).getByRole('button', {
      name: new RegExp(`^Report final score, .*${opponent}`),
    });

  for (const { name, path, title } of PAGES) {
    for (const { clock, minute, hour, next, count } of [
      { clock: '15 h 59', hour: 10, minute: 59, next: 'Bag Bandits', count: 0 },
      { clock: '16 h', hour: 11, minute: 0, next: 'Corn Stars', count: 1 },
      { clock: '16 h 01', hour: 11, minute: 1, next: 'Corn Stars', count: 1 },
    ]) {
      test(`${name} at ${clock}`, async ({ page }) => {
        await setUp(page, [early, late], [], leagueTime(MORNING_AFTER, hour, minute));
        await page.goto(path);
        const ticket = card(page, title);
        await expect(ticket.getByRole('link', { name: /^Score match/ }).first()).toBeVisible();
        await expect(owed(page, title)).toHaveCount(count);
        await expect(reportFor(page, title, 'Bag Bandits')).toHaveCount(count);
        await expect(
          ticket.getByRole('link', { name: new RegExp(`^Score match.*${next}`) })
        ).toBeVisible();
        await page.screenshot({ path: join(SHOTS_DIR, `${name}-old-${hour}${minute}.png`) });
      });
    }

    test(`${name}: a sent report, a live match and a decided one stay apart`, async ({ page }) => {
      const third = matchRow(7404, MY_TEAM, OLD_OPPONENT, leagueTime(NIGHT, 21, 0), 3);
      const decided = [1, 2].map((game) => ({
        ...gameOf(20 + game, third),
        game_number: game,
        team1_score: 21,
        team2_score: 10,
        status: 'completed',
        winner_team_id: MY_TEAM.team_id,
      }));
      await setUp(
        page,
        [early, late, third],
        [gameOf(1, late), ...decided],
        leagueTime('2026-12-19', 12, 0)
      );
      await page.route(
        /\/rest\/v1\/score_submissions/,
        (route) => preflight(route) ?? fulfillRows(route, [{ match_id: early.id }])
      );
      await page.goto(path);
      const ticket = card(page, title);
      await expect(ticket.getByText(/^Sent for review/)).toContainText('Bag Bandits');
      await expect(ticket.getByRole('link', { name: /^Resume live.*Corn Stars/ })).toBeVisible();
      await expect(ticket.getByText(/^2–0 · Awaiting confirmation/)).toContainText('Hole Hunters');
      await expect(ticket.getByText('Up next')).toHaveCount(0);
      await ticket.screenshot({ path: join(SHOTS_DIR, `${name}-old-mixed.png`) });
    });
  }

  test('the Schedule and Home say the same words about last week', async ({ page }) => {
    const says: string[][] = [];
    await setUp(page, [old], []);
    for (const { path, title } of [
      { path: '/', title: 'Your matches' },
      { path: `/schedule?date=${LAST_NIGHT}`, title: 'Your night' },
    ]) {
      await page.goto(path);
      await expect(owed(page, title)).toHaveCount(1);
      await expect(card(page, title).getByText('Up next')).toHaveCount(0);
      says.push([
        await owed(page, title).innerText(),
        await reportFor(page, title, 'Hole Hunters').innerText(),
        await card(page, title)
          .getByRole('link', { name: /^Live scoring/ })
          .innerText(),
      ]);
      await page.screenshot({ path: join(SHOTS_DIR, `last-week-${says.length}.png`) });
    }
    expect(says[1]).toEqual(says[0]);

    // Live scoring opens the match, and Back returns to the same old night.
    await card(page, 'Your night')
      .getByRole('link', { name: /^Live scoring/ })
      .click();
    await expect(page).toHaveURL(new RegExp(`/matches/${old.id}/live$`));
    await page.goBack();
    await expect(page).toHaveURL(new RegExp(`/schedule\\?date=${LAST_NIGHT}$`));
    await expect(owed(page, 'Your night')).toHaveCount(1);
  });
});

/** The match decided 2–1 on a phone, and not confirmed by the league. */
const decidedGames = (match: Match) =>
  [MY_TEAM, OLD_OPPONENT, MY_TEAM].map((winner, index) => ({
    ...gameOf(31 + index, match),
    game_number: index + 1,
    team1_score: winner === MY_TEAM ? 21 : 12,
    team2_score: winner === MY_TEAM ? 12 : 21,
    status: 'completed',
    winner_team_id: winner.team_id as string | null,
  }));

test.describe('a result that arrives late takes no new report', () => {
  const reports = (page: Page) => page.getByRole('button', { name: /^Report final/ });
  /** Counts what reaches the league, and answers one match by its id. */
  const watchReports = async (page: Page) => {
    const sent: string[] = [];
    await page.route(/\/functions\/v1\/submit-score-report/, (route) => {
      if (route.request().method() === 'POST') sent.push(route.request().postData() ?? '');
      return preflight(route) ?? route.fulfill(jsonResponse({ success: true }));
    });
    await page.route(
      new RegExp(`/rest/v1/matches\\?.*[?&]id=eq\\.${old.id}`),
      (route) => preflight(route) ?? fulfillRows(route, [old])
    );
    return sent;
  };

  for (const { name, path, title } of [
    { name: 'Home', path: '/', title: 'Your matches' },
    { name: 'Schedule', path: `/schedule?date=${LAST_NIGHT}`, title: 'Your night' },
  ]) {
    test(`${name}: no report is offered while the check is out`, async ({ page }) => {
      const league = await setUp(page, [old], decidedGames(old));
      let answer: () => void = () => undefined;
      league.holds = { id: old.id, until: new Promise((resolve) => (answer = resolve)) };
      await page.goto(path);
      const ticket = card(page, title);
      await expect(ticket.getByText(/^Checking score/)).toBeVisible();
      await expect(reports(page)).toHaveCount(0);
      await expect(ticket.getByText(/^Score owed/)).toHaveCount(0);
      await page.screenshot({ path: join(SHOTS_DIR, `${name}-checking.png`) });
      answer();
      await expect(ticket.getByText(/^2–1 · Awaiting confirmation/)).toBeVisible();
      await expect(reports(page)).toHaveCount(0);
    });

    test(`${name}: an open report keeps its text and is not sent`, async ({ page }) => {
      const games: ReturnType<typeof gameOf>[] = [];
      await setUp(page, [old], games);
      const sent = await watchReports(page);
      await page.goto(path);
      await reports(page).click();
      const form = page.getByRole('dialog', { name: 'Report Match Score' });
      await form.getByLabel(/Your Name/).fill('Pat Reporter');
      await form.getByLabel(/Score Report/).fill('Rail Riders won 2-0.');
      // The other team's phone finishes the match now.
      games.push(...decidedGames(old));
      await form.getByLabel(/Your Name/).press('Enter');

      await expect(form.getByRole('alert')).toContainText('already has a result');
      await expect(form.getByLabel(/Score Report/)).toHaveValue('Rail Riders won 2-0.');
      await expect(form.getByRole('button', { name: 'Submit Report' })).toHaveCount(0);
      await expect(form.getByRole('link', { name: 'View games' })).toHaveAttribute(
        'href',
        `/matches/${old.id}/live`
      );
      expect(sent).toEqual([]);
      await page.screenshot({ path: join(SHOTS_DIR, `${name}-report-stopped.png`) });
    });
  }
});

/**
 * On a small phone the tab bar covers the lower part of the page. Before the
 * first match and between two matches, a player must see at once who is next,
 * when, how they get a board, and the way to score.
 */
test.describe('the next match on one small screen, without a scroll', () => {
  for (const { name, path, title } of PAGES) {
    for (const [width, height] of [
      [320, 568],
      [390, 844],
    ]) {
      for (const [moment, matches, hour] of [
        ['before play', [early, late], 18],
        ['between matches', [won(early), late], 20],
      ] as const) {
        test(`${name}, ${width} px, ${moment}`, async ({ page }) => {
          await page.setViewportSize({ width, height });
          await setUp(page, [...matches], [], leagueTime(NIGHT, hour, 0));
          await page.goto(path);
          const ticket = card(page, title);
          const action = ticket.locator('a.bg-paper-orange');
          await expect(action).toHaveCount(1);
          const next = matches[0] === early ? 'Bag Bandits' : 'Corn Stars';
          const bar = await page.getByRole('navigation').last().boundingBox();
          const limit = bar && bar.y > height / 2 ? bar.y : height;
          await page.screenshot({
            path: join(SHOTS_DIR, `${name}-${width}-${moment.replace(' ', '-')}.png`),
          });
          for (const part of [
            ticket.getByText('the league tells you at Marion Court'),
            ticket.getByText(next, { exact: true }),
            ticket.getByText(matches[0] === early ? '7:00' : '8:30'),
            action,
          ]) {
            const box = await part.boundingBox();
            expect.soft((box?.y ?? 9999) + (box?.height ?? 0)).toBeLessThanOrEqual(limit);
          }
        });
      }
    }

    test(`${name}, 320 px at 200% text: no control stays under the tab bar`, async ({ page }) => {
      await page.setViewportSize({ width: 320, height: 568 });
      await setUp(page, [won(early), late], []);
      await page.goto(path);
      const ticket = card(page, title);
      await expect(ticket.locator('a.bg-paper-orange')).toHaveCount(1);
      await page.addStyleTag({ content: 'html { font-size: 200% !important; }' });
      const bar = await page.getByRole('navigation').last().boundingBox();
      for (const control of await ticket.locator('a, button').all()) {
        await control.focus();
        // The page glides to it.
        await expect
          .poll(async () => {
            const box = await control.boundingBox();
            return (box?.y ?? 9999) + (box?.height ?? 0);
          })
          .toBeLessThanOrEqual(bar?.y ?? 0);
      }
      await page.screenshot({ path: join(SHOTS_DIR, `${name}-320-large-text.png`) });
    });
  }
});
