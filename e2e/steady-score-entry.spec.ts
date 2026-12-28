import { mkdirSync } from 'node:fs';
import { join } from 'node:path';

import type { Page, Route } from '@playwright/test';
import { expect, test } from '@playwright/test';

import {
  fulfillRows,
  leagueDay,
  leagueTime,
  matchRow,
  mockLeague,
  seedMemberAuth,
  teamNamed,
  uuid,
} from './helpers/leagueMocks';
import { jsonResponse, stubSupabase } from './helpers/supabaseMocks';

/**
 * The test version of score entry (`?entry=steady`) in a real browser, against
 * a made-up match kept in memory here. Nothing reaches a real backend.
 *
 * jsdom has no layout, so this is where "nothing moves" is proved: the second
 * grid and Save Round are measured before and after every tap.
 */

const SHOTS_DIR = process.env.STEADY_SHOTS ?? '/tmp/shots/steady';
mkdirSync(SHOTS_DIR, { recursive: true });

const HOME = teamNamed('Rail Riders');
const AWAY = { ...teamNamed('Bag Bandits'), name: 'Burning Holes & Taking Souls' };
const GAME_ID = uuid(700);
const match = {
  ...matchRow(600, HOME, AWAY, leagueTime(leagueDay(0), 19, 0), 1),
  best_of: 3,
  team1: { id: HOME.team_id, name: HOME.name, logo_url: null, image_url: null },
  team2: { id: AWAY.team_id, name: AWAY.name, logo_url: null, image_url: null },
};

type Row = Record<string, unknown>;
interface League {
  rounds: Row[];
  /** The next save answers with this error once. */
  failNext: { code: string; status: number } | null;
}

const preflight = (route: Route) =>
  route.request().method() === 'OPTIONS' ? route.fulfill(jsonResponse(null, 204)) : null;

const openMatch = async (
  page: Page,
  query = '?entry=steady',
  names: Promise<void> = Promise.resolve()
): Promise<League> => {
  const league: League = { rounds: [], failNext: null };
  await stubSupabase(page);
  await page.routeWebSocket(/supabase\.co/, (ws) => ws.close());
  await seedMemberAuth(page, HOME);
  await mockLeague(page);
  await page.route(
    /\/rest\/v1\/matches/,
    (route) => preflight(route) ?? fulfillRows(route, [match])
  );
  await page.route(
    /\/rest\/v1\/games/,
    (route) =>
      preflight(route) ??
      fulfillRows(route, [
        {
          id: GAME_ID,
          match_id: match.id,
          game_number: 1,
          team1_score: 0,
          team2_score: 0,
          status: 'in_progress',
          winner_team_id: null,
          started_at: '2026-01-01T00:00:00Z',
          completed_at: null,
          created_at: '2026-01-01T00:00:00Z',
          updated_at: '2026-01-01T00:00:00Z',
        },
      ])
  );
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
        players.map((player, index) => ({
          id: uuid(850 + index),
          game_id: GAME_ID,
          team_id: player.team_id,
          player_id: player.id,
          slot: (index % 2) + 1,
          created_at: '2026-01-01T00:00:00Z',
        }))
      )
  );
  await page.route(/\/rest\/v1\/match_rounds/, (route) => {
    const method = route.request().method();
    if (method === 'POST') {
      if (league.failNext) {
        const { code, status } = league.failNext;
        league.failNext = null;
        return route.fulfill(
          jsonResponse({ code, message: 'no', details: null, hint: null }, status)
        );
      }
      const sent = route.request().postDataJSON() as Row;
      const net = Number(sent.team1_score) - Number(sent.team2_score);
      const row = {
        ...sent,
        id: uuid(900 + league.rounds.length),
        net_points: Math.abs(net),
        winner_team: [2, null, 1][Math.sign(net) + 1],
        created_at: '2026-01-01T00:00:00Z',
      };
      league.rounds.push(row);
      return fulfillRows(route, [row]);
    }
    if (method === 'DELETE') return fulfillRows(route, league.rounds.splice(-1));
    return preflight(route) ?? fulfillRows(route, league.rounds);
  });
  await page.goto(`/matches/${match.id}/live${query}`);
  await expect(page.getByRole('button', { name: 'Save Round' })).toBeVisible({ timeout: 20_000 });
  return league;
};

const grid = (page: Page, team: string) =>
  page.getByRole('group', { name: `${team} round score`, exact: true });
const tap = (page: Page, team: string, score: number) =>
  grid(page, team)
    .getByRole('button', { name: String(score), exact: true })
    .click();
/** Longer than the double-tap guard, so a scripted tap counts as a new one. */
const pause = (page: Page) => page.waitForTimeout(650);
const save = (page: Page) => page.getByRole('button', { name: 'Save Round' });
const preview = (page: Page) => page.getByTestId('net-preview');
const status = (page: Page) => page.getByTestId('round-status');

/** Where everything under the first grid sits, in page pixels. */
const positions = (page: Page) =>
  page.evaluate(() => {
    const button = [...document.querySelectorAll('button')].find(
      (item) => item.textContent === 'Save Round'
    );
    const panel = button?.parentElement;
    const boxes = panel ? [...panel.querySelectorAll('.relative:has(> [role="group"])')] : [];
    return [...boxes, button].map((item) => {
      const box = item?.getBoundingClientRect();
      return box ? [box.x, box.y + window.scrollY, box.width, box.height].map(Math.round) : null;
    });
  });

const SIZES = [
  { name: '320', width: 320, height: 568 },
  { name: '360', width: 360, height: 740 },
  { name: '390', width: 390, height: 844 },
  { name: 'desktop', width: 1280, height: 900 },
];

for (const size of SIZES) {
  for (const theme of ['light', 'dark']) {
    test(`nothing moves through two bag questions: ${size.name} ${theme}`, async ({ page }) => {
      await page.setViewportSize(size);
      await page.addInitScript((value) => localStorage.setItem('theme', value), theme);
      await openMatch(page);
      const shot = async (step: string) => {
        await save(page).scrollIntoViewIfNeeded();
        await page.screenshot({ path: join(SHOTS_DIR, `${size.name}-${theme}-${step}.png`) });
      };
      const before = await positions(page);
      expect(before).toHaveLength(3);
      expect(before.every(Boolean)).toBe(true);
      expect(before[2]?.[3]).toBeGreaterThanOrEqual(48);
      await shot('1-empty');

      await tap(page, HOME.name, 6);
      const choice = page.getByRole('group', { name: /Rail Riders: 6 points/ });
      await expect(choice).toBeVisible();
      expect(await positions(page)).toEqual(before);
      await expect(save(page)).toBeDisabled();
      // The three controls fit without a scroll inside the box.
      expect(await choice.evaluate((box) => box.scrollHeight - box.clientHeight)).toBe(0);
      for (const button of await choice.getByRole('button').all()) {
        expect((await button.boundingBox())?.height).toBeGreaterThanOrEqual(44);
      }
      await shot('2-awaiting');

      await pause(page);
      await choice.getByRole('button', { name: '2 in / 0 on' }).click();
      expect(await positions(page)).toEqual(before);
      await tap(page, AWAY.name, 4);
      await pause(page);
      await page.getByRole('button', { name: '1 in / 1 on' }).click();
      await expect(preview(page)).toHaveText(/Rail Riders\s*\+2/);
      await expect(save(page)).toBeEnabled();
      expect(await positions(page)).toEqual(before);
      await shot('3-chosen');

      await choice.getByRole('button', { name: 'Change points' }).click();
      await expect(grid(page, HOME.name)).toBeVisible();
      expect(await positions(page)).toEqual(before);
      const overflow = () =>
        page.evaluate(() => document.documentElement.scrollWidth - window.innerWidth);
      expect(await overflow()).toBeLessThanOrEqual(0);
    });
  }
}

for (const [name, query] of [
  ['test page', '?entry=steady'],
  ['normal page', ''],
]) {
  test(`player names that load late move nothing: ${name}`, async ({ page }) => {
    await page.setViewportSize({ width: 360, height: 740 });
    let sendNames: () => void = () => undefined;
    const names = new Promise<void>((resolve) => {
      sendNames = resolve;
    });
    await openMatch(page, query, names);
    await expect(page.getByRole('button', { name: 'Player' })).toHaveCount(4);
    // The connection line above settles first; only the names are tested here.
    await expect(page.getByText(/Live updates: off/)).toBeVisible();
    const saveTop = () =>
      save(page).evaluate((button) => button.getBoundingClientRect().y + window.scrollY);
    const before = await saveTop();
    sendNames();
    await expect(page.getByRole('button', { name: 'Alex' })).toBeVisible();
    expect(await saveTop()).toBe(before);
  });
}

test('text at 200% scrolls inside the box; the buttons keep their size', async ({ page }) => {
  await page.setViewportSize({ width: 320, height: 568 });
  await page.addInitScript(() => {
    addEventListener('DOMContentLoaded', () => {
      document.documentElement.style.fontSize = '200%';
    });
  });
  await openMatch(page);
  const before = await positions(page);
  await tap(page, HOME.name, 6);
  expect(await positions(page)).toEqual(before);
  const choice = page.getByRole('group', { name: /Rail Riders: 6 points/ });
  for (const button of await choice.getByRole('button').all()) {
    await button.scrollIntoViewIfNeeded();
    const box = await button.boundingBox();
    expect(box?.height).toBeGreaterThanOrEqual(44);
    expect(await button.evaluate((item) => item.scrollWidth - item.clientWidth)).toBe(0);
  }
  await page.screenshot({ path: join(SHOTS_DIR, '320-text-200.png') });
});

test.describe('one round, start to finish', () => {
  test.use({ viewport: { width: 390, height: 844 }, hasTouch: true });

  test('the second half of a double tap picks nothing', async ({ page }) => {
    await openMatch(page);
    // Clear of the bottom bar: these taps go to a point, not to a button.
    await save(page).evaluate((button) =>
      button.scrollIntoView({ block: 'center', behavior: 'instant' })
    );
    for (const score of [3, 4, 6]) {
      const box = await grid(page, HOME.name)
        .getByRole('button', { name: String(score), exact: true })
        .boundingBox();
      if (!box) throw new Error('no button');
      const [x, y] = [box.x + box.width / 2, box.y + box.height / 2];
      await page.touchscreen.tap(x, y);
      await page.touchscreen.tap(x, y);
      const choice = page.getByRole('group', { name: new RegExp(`Rail Riders: ${score} points`) });
      await expect(choice).toBeVisible();
      await expect(choice.locator('[aria-pressed="true"]')).toHaveCount(0);
      await pause(page);

      const change = await choice.getByRole('button', { name: 'Change points' }).boundingBox();
      if (!change) throw new Error('no change button');
      const at = [change.x + change.width / 2, change.y + change.height / 2] as const;
      await page.touchscreen.tap(...at);
      await page.touchscreen.tap(...at);
      // Still the number just chosen, not the one under the finger.
      await expect(grid(page, HOME.name).locator('[aria-pressed="true"]')).toHaveText(
        String(score)
      );
      await pause(page);
    }
  });

  test('previews: a wash, 12–0 and 0–12', async ({ page }) => {
    await openMatch(page);
    for (const team of [HOME.name, AWAY.name]) {
      await tap(page, team, 6);
      await pause(page);
      await page
        .getByRole('group', { name: `${team}: 6 points How many in the hole?` })
        .getByRole('button', { name: '1 in / 3 on' })
        .click();
    }
    await expect(preview(page)).toHaveText(/Wash/);
    for (const [home, away, text] of [
      [12, 0, /Rail Riders\s*\+12/],
      [0, 12, /Burning Holes & Taking Souls\s*\+12/],
    ] as const) {
      const change = page.getByRole('button', { name: 'Change points' });
      while ((await change.count()) > 0) await change.first().click();
      await pause(page);
      await tap(page, HOME.name, home);
      await tap(page, AWAY.name, away);
      await expect(preview(page)).toHaveText(text);
    }
  });

  test('keyboard only: the focus waits on the question, never on an answer', async ({ page }) => {
    await openMatch(page);
    await grid(page, HOME.name).getByRole('button', { name: '6', exact: true }).focus();
    await page.keyboard.press('Enter');
    const choice = page.getByRole('group', { name: /Rail Riders: 6 points/ });
    await expect(choice).toBeFocused();
    await page.keyboard.press('Enter');
    await expect(choice.locator('[aria-pressed="true"]')).toHaveCount(0);
    await page.keyboard.press('Tab');
    await page.keyboard.press('Enter');
    await expect(choice.getByRole('button', { name: '1 in / 3 on' })).toHaveAttribute(
      'aria-pressed',
      'true'
    );
    await page.keyboard.press('Tab');
    await page.keyboard.press('Tab');
    await page.keyboard.press('Enter');
    await expect(grid(page, HOME.name)).toBeFocused();
  });

  test('says where the round is: phone, refused, retried, saved, undone', async ({ page }) => {
    const league = await openMatch(page);
    await tap(page, HOME.name, 6);
    await pause(page);
    await page.getByRole('button', { name: '2 in / 0 on' }).click();
    await tap(page, AWAY.name, 5);
    await expect(status(page)).toHaveText(/Round 1 is on this phone only/);

    await page.reload();
    await expect(page.getByRole('button', { name: '2 in / 0 on' })).toHaveAttribute(
      'aria-pressed',
      'true'
    );
    await expect(preview(page)).toHaveText(/\+1/);

    league.failNext = { code: '57014', status: 500 };
    await save(page).click();
    await expect(status(page)).toHaveText(/Round 1 did not save/, { timeout: 15_000 });
    await expect(page.getByRole('button', { name: '2 in / 0 on' })).toHaveAttribute(
      'aria-pressed',
      'true'
    );
    await save(page).click();
    await expect(status(page)).toHaveText('Round 1 saved to the league.');
    expect(league.rounds).toHaveLength(1);
    expect(league.rounds[0]).toMatchObject({
      team1_score: 6,
      team1_bags_in: 2,
      team1_bags_on: 0,
      team1_bags_off: 2,
      team2_score: 5,
    });

    await page.getByRole('button', { name: 'Undo last round' }).click();
    await page.getByRole('button', { name: 'Undo round' }).click();
    await expect(page.getByText('Round 1', { exact: true })).toBeVisible();
    await expect(status(page)).toHaveText('');
    expect(league.rounds).toHaveLength(0);
  });

  test('no signal: the round is held, then sent once', async ({ page, context }) => {
    const league = await openMatch(page);
    await tap(page, HOME.name, 8);
    await tap(page, AWAY.name, 0);
    await context.setOffline(true);
    await expect(status(page)).toHaveText(/No signal/);
    await save(page).click();
    await expect(status(page)).toHaveText(/1 round held, not sent/);
    await expect(page.getByText('Round 2', { exact: true })).toBeVisible();
    expect(league.rounds).toHaveLength(0);
    await context.setOffline(false);
    await expect(status(page)).toHaveText('Round 1 saved to the league.', { timeout: 15_000 });
    expect(league.rounds).toHaveLength(1);

    // Undone, corrected and held again: the old "saved" must not come back.
    await page.getByRole('button', { name: 'Undo last round' }).click();
    await page.getByRole('button', { name: 'Undo round' }).click();
    await expect(page.getByText('Round 1', { exact: true })).toBeVisible();
    await tap(page, HOME.name, 7);
    await tap(page, AWAY.name, 0);
    await context.setOffline(true);
    await save(page).click();
    await expect(status(page)).toHaveText(/^No signal\. 1 round held, not sent/);

    // And refused when it is sent.
    league.failNext = { code: '42501', status: 403 };
    await context.setOffline(false);
    await expect(status(page)).toHaveText('Round 1 did not save. Enter it again.', {
      timeout: 15_000,
    });
    expect(league.rounds).toHaveLength(0);
  });

  test('another scorer saved the round first: the taps clear, nothing is written twice', async ({
    page,
  }) => {
    const league = await openMatch(page);
    await tap(page, HOME.name, 8);
    await tap(page, AWAY.name, 0);
    league.rounds.push({
      id: uuid(950),
      match_id: match.id,
      game_id: GAME_ID,
      round_number: 1,
      team1_score: 1,
      team2_score: 0,
      net_points: 1,
      winner_team: 1,
      created_at: '2026-01-01T00:00:00Z',
    });
    league.failNext = { code: '23505', status: 409 };
    await save(page).click();
    await expect(page.getByText('Round 2', { exact: true })).toBeVisible();
    await expect(page.locator('[aria-pressed="true"].paper-score-btn')).toHaveCount(0);
    await expect(status(page)).toHaveText('');
    expect(league.rounds).toHaveLength(1);
  });

  test('the normal page is unchanged: the question opens under the grid', async ({ page }) => {
    await openMatch(page, '');
    await tap(page, HOME.name, 6);
    await expect(page.getByRole('button', { name: '2 in the hole' })).toBeVisible();
    await expect(grid(page, HOME.name)).toBeVisible();
    await expect(status(page)).toHaveCount(0);
    await save(page).scrollIntoViewIfNeeded();
    await page.screenshot({ path: join(SHOTS_DIR, 'normal-390.png') });
  });
});
