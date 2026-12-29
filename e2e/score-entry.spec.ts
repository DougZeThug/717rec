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
 * Score entry in a real browser, against a made-up match kept in memory here.
 * Nothing reaches a real backend.
 *
 * jsdom has no layout, so this is where "nothing moves" is proved: the second
 * grid and Save Round are measured before and after every tap.
 */

const SHOTS_DIR = process.env.SCORE_SHOTS ?? '/tmp/shots/score-entry';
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
  saves: number;
  deletes: number;
  /** Every write to the games table: the end of a game is one of these. */
  gameWrites: Row[];
  /** The next save answers with this error once. */
  failNext: { code: string; status: number } | null;
}

const preflight = (route: Route) =>
  route.request().method() === 'OPTIONS' ? route.fulfill(jsonResponse(null, 204)) : null;

const savedRound = (roundNumber: number, team1: number, team2: number): Row => ({
  id: uuid(900 + roundNumber),
  match_id: match.id,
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
});

const openMatch = async (
  page: Page,
  { names = Promise.resolve(), rounds = [] }: { names?: Promise<void>; rounds?: Row[] } = {}
): Promise<League> => {
  const league: League = { rounds, saves: 0, deletes: 0, gameWrites: [], failNext: null };
  await stubSupabase(page);
  await page.routeWebSocket(/supabase\.co/, (ws) => ws.close());
  await seedMemberAuth(page, HOME);
  await mockLeague(page);
  await page.route(
    /\/rest\/v1\/matches/,
    (route) => preflight(route) ?? fulfillRows(route, [match])
  );
  await page.route(/\/rest\/v1\/games/, (route) => {
    if (route.request().method() === 'PATCH') {
      league.gameWrites.push(route.request().postDataJSON() as Row);
    }
    return (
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
          ...league.gameWrites.at(-1),
        },
      ])
    );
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
      league.saves++;
      if (league.failNext) {
        const { code, status } = league.failNext;
        league.failNext = null;
        return route.fulfill(
          jsonResponse({ code, message: 'no', details: null, hint: null }, status)
        );
      }
      const sent = route.request().postDataJSON() as Row;
      const row = {
        ...savedRound(
          Number(sent.round_number),
          Number(sent.team1_score),
          Number(sent.team2_score)
        ),
        ...sent,
        id: crypto.randomUUID(),
      };
      league.rounds.push(row);
      return fulfillRows(route, [row]);
    }
    const params = new URL(route.request().url()).searchParams;
    if (
      method === 'GET' &&
      params.get('order') === 'round_number.desc' &&
      params.get('limit') === '1'
    ) {
      return fulfillRows(route, league.rounds.slice(-1));
    }
    if (method === 'DELETE') {
      league.deletes++;
      const last = league.rounds.at(-1);
      // A corrected row must never match its predecessor's delete predicate.
      const matched =
        last &&
        ['game_id', 'id', 'round_number', 'team1_score', 'team2_score'].every(
          (key) => params.get(key) === `eq.${last[key]}`
        );
      return fulfillRows(route, matched ? league.rounds.splice(-1) : []);
    }
    return preflight(route) ?? fulfillRows(route, league.rounds);
  });
  await page.goto(`/matches/${match.id}/live`);
  await expect(page.getByRole('button', { name: /^(Save Round|End Game 1)$/ })).toBeVisible({
    timeout: 20_000,
  });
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
const rapidSave = (page: Page) =>
  save(page).evaluate((button: HTMLButtonElement) => {
    button.click();
    button.click();
  });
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
    test(`nothing moves through a whole round: ${size.name} ${theme}`, async ({
      page,
      context,
    }) => {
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

      // A 3 and a 4 ask the same question, in the same box.
      for (const score of [3, 4]) {
        await tap(page, HOME.name, score);
        await expect(page.getByText(`${HOME.name}: ${score} points`)).toBeVisible();
        expect(await positions(page)).toEqual(before);
        await pause(page);
        await page.getByRole('button', { name: 'Change points' }).click();
        expect(await positions(page)).toEqual(before);
        await pause(page);
      }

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
      // The bags are still open, so the round is not settled: no result yet.
      await expect(preview(page)).toHaveCount(0);
      await pause(page);
      await page.getByRole('button', { name: '1 in / 1 on' }).click();
      await expect(preview(page)).toHaveText(/Rail Riders\s*\+2/);
      await expect(save(page)).toBeEnabled();
      expect(await positions(page)).toEqual(before);
      await shot('3-chosen');

      await context.setOffline(true);
      await expect(status(page)).toHaveText(/No signal/);
      expect(await positions(page)).toEqual(before);
      await context.setOffline(false);
      await expect(status(page)).toHaveText(/on this phone only/);
      expect(await positions(page)).toEqual(before);

      await choice.getByRole('button', { name: 'Change points' }).click();
      await expect(grid(page, HOME.name)).toBeVisible();
      expect(await positions(page)).toEqual(before);
      // Corrected to the longer name's round, then to a wash.
      await pause(page);
      await tap(page, HOME.name, 2);
      await page.getByRole('button', { name: 'Change points' }).click();
      await pause(page);
      await tap(page, AWAY.name, 12);
      await expect(preview(page)).toHaveText(/Burning Holes & Taking Souls\s*\+10/);
      expect(await positions(page)).toEqual(before);
      // The whole name is there: nothing is cut or hidden under Save Round.
      expect(
        await preview(page).evaluate((line) => {
          const name = line.firstElementChild;
          const box = line.parentElement?.parentElement?.getBoundingClientRect();
          const text = line.getBoundingClientRect();
          return (
            name !== null &&
            box !== undefined &&
            name.scrollHeight <= name.clientHeight + 1 &&
            text.top >= box.top - 1 &&
            text.bottom <= box.bottom + 1
          );
        })
      ).toBe(true);
      await shot('4-long-name');
      await tap(page, AWAY.name, 2);
      await expect(preview(page)).toHaveText('Wash');
      expect(await positions(page)).toEqual(before);
      await shot('5-wash');
      const overflow = () =>
        page.evaluate(() => document.documentElement.scrollWidth - window.innerWidth);
      expect(await overflow()).toBeLessThanOrEqual(0);
    });
  }
}

test('player names that load late move nothing', async ({ page }) => {
  await page.setViewportSize({ width: 360, height: 740 });
  let sendNames: () => void = () => undefined;
  const names = new Promise<void>((resolve) => {
    sendNames = resolve;
  });
  await openMatch(page, { names });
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
  await choice.getByRole('button', { name: 'Change points' }).click();
  await pause(page);
  await tap(page, HOME.name, 2);
  await tap(page, AWAY.name, 12);
  await expect(preview(page)).toHaveText(/\+10/);
  expect(await positions(page)).toEqual(before);
  await save(page).scrollIntoViewIfNeeded();
  await page.screenshot({ path: join(SHOTS_DIR, '320-text-200-result.png') });
});

/**
 * The exact edges of the double-tap guard (useSameSpotGuard): under 600 ms and
 * within 24 px is the tail of a double tap, anything else is a choice.
 *
 * The browser is told when each tap happened, so a slow test machine cannot
 * move a tap over the edge.
 */
test.describe('two quick taps', () => {
  test.use({ viewport: { width: 390, height: 844 } });

  const answer = (page: Page) => page.getByRole('button', { name: '2 in / 0 on' });
  const centreOf = async (page: Page, name: string, team = HOME.name) => {
    const box = await grid(page, team).getByRole('button', { name, exact: true }).boundingBox();
    if (!box) throw new Error(`no ${name} button`);
    return { x: Math.round(box.x + box.width / 2), y: Math.round(box.y + box.height / 2) };
  };
  /** Taps the 6, then a second point `after` ms later by the browser's clock. */
  const tapSixThen = async (page: Page, second: { dx: number; dy: number; after: number }) => {
    await grid(page, HOME.name).evaluate((box) =>
      box.scrollIntoView({ block: 'center', behavior: 'instant' })
    );
    const six = await centreOf(page, '6');
    const client = await page.context().newCDPSession(page);
    const start = Date.now() / 1000;
    const press = async (x: number, y: number, timestamp: number) => {
      for (const type of ['mousePressed', 'mouseReleased'] as const) {
        await client.send('Input.dispatchMouseEvent', {
          type,
          x,
          y,
          button: 'left',
          clickCount: 1,
          timestamp,
        });
      }
    };
    await press(six.x, six.y, start);
    await expect(answer(page)).toBeVisible();
    const point = { x: six.x + second.dx, y: six.y + second.dy };
    expect(
      await page.evaluate(
        ({ x, y }) => document.elementFromPoint(x, y)?.closest('button')?.textContent,
        point
      )
    ).toBe('2 in / 0 on');
    await press(point.x, point.y, start + second.after / 1000);
  };

  // "2 in / 0 on" lies over the 6. So a scorer who really means it, and is this
  // fast, in this spot, must tap again: the first test is that lost tap.
  for (const [title, second, counts] of [
    ['same spot, just under 600 ms: dropped', { dx: 0, dy: 0, after: 597 }, false],
    ['same spot, just over 600 ms: counts', { dx: 0, dy: 0, after: 603 }, true],
    ['24 px to the side, at once: dropped', { dx: 24, dy: 0, after: 150 }, false],
    ['25 px to the side, at once: counts', { dx: 25, dy: 0, after: 150 }, true],
  ] as const) {
    test(title, async ({ page }) => {
      await openMatch(page);
      await tapSixThen(page, second);
      await expect(answer(page)).toHaveAttribute('aria-pressed', String(counts));
      // A dropped tap costs one more tap, and never leaves a wrong answer.
      await expect(
        page.getByRole('group', { name: /Rail Riders: 6 points/ }).locator('[aria-pressed="true"]')
      ).toHaveCount(counts ? 1 : 0);
      if (!counts) {
        await answer(page).click();
        await expect(answer(page)).toHaveAttribute('aria-pressed', 'true');
      }
    });
  }

  for (const size of SIZES) {
    test(`a fast 6, then the middle of "2 in / 0 on": ${size.name}`, async ({ page }) => {
      await page.setViewportSize(size);
      await openMatch(page);
      await tap(page, HOME.name, 6);
      await answer(page).click();
      await expect(answer(page)).toHaveAttribute('aria-pressed', 'true');
    });
  }
});

for (const enlarged of [false, true]) {
  test(`End Game stays put through reconnect at 320px and ${enlarged ? '200%' : '100%'} text`, async ({
    page,
    context,
  }) => {
    await page.setViewportSize({ width: 320, height: 568 });
    await page.emulateMedia({ reducedMotion: 'reduce' });
    await openMatch(page, { rounds: [savedRound(1, 12, 0)] });
    if (enlarged)
      await page.evaluate(() => {
        document.documentElement.style.fontSize = '200%';
      });
    await tap(page, HOME.name, 9);
    await tap(page, AWAY.name, 0);
    await context.setOffline(true);
    await expect(status(page)).toHaveText(/No signal/);
    await rapidSave(page);
    const end = page.getByRole('button', { name: 'End Game 1' });
    await expect(end).toBeDisabled();
    await expect(page.getByText(/waiting for a signal/i)).toBeVisible();
    await end.scrollIntoViewIfNeeded();
    const measure = () =>
      end.evaluate((el) => {
        const rect = el.getBoundingClientRect();
        return [rect.x, rect.y + window.scrollY, rect.width, rect.height];
      });
    const before = await measure();
    const size = enlarged ? '200' : '100';
    await page.screenshot({ path: join(SHOTS_DIR, `320-offline-${size}.png`) });
    const announcement = page.getByRole('status').filter({ hasText: /won 21–0/ });
    await expect(announcement).toHaveCount(0);
    await context.setOffline(false);
    await expect(end).toBeEnabled({ timeout: 15_000 });
    await expect(announcement).toHaveCount(1);
    await expect(announcement).toHaveText('Game 1. Rail Riders won 21–0. Next, set up Game 2.');
    expect(await measure()).toEqual(before);
    await page.screenshot({ path: join(SHOTS_DIR, `320-online-${size}.png`) });
    await end.focus();
    await page.keyboard.press('Enter');
    const dialog = page.getByRole('alertdialog');
    await expect(dialog).toHaveAccessibleDescription('Next, set up Game 2.');
    expect(await dialog.evaluate((box) => box.scrollWidth - box.clientWidth)).toBe(0);
    for (const button of await dialog.getByRole('button').all()) {
      expect(await button.evaluate((box) => box.scrollWidth - box.clientWidth)).toBe(0);
    }
    await page.screenshot({
      path: join(SHOTS_DIR, `320-end-game-${size}.png`),
    });
    await page.keyboard.press('Escape');
    await expect(end).toBeFocused();
  });
}

test('ending a game: winner first, one request for a double press, team order saved', async ({
  page,
}) => {
  await page.setViewportSize({ width: 320, height: 568 });
  const league = await openMatch(page, {
    rounds: [savedRound(1, 12, 0), savedRound(2, 5, 0), savedRound(3, 0, 12), savedRound(4, 0, 9)],
  });
  const result = `${AWAY.name} won 21–17.`;
  await expect(page.getByText(`Game 1: ${result}`)).toBeVisible();

  await page.getByRole('button', { name: 'End Game 1' }).click();
  const question = page.getByRole('alertdialog', { name: `End Game 1? ${result}` });
  await expect(question).toBeVisible();
  // The question fades in; a picture taken half way shows two texts at once.
  await question.evaluate((box) => Promise.all(box.getAnimations().map((fade) => fade.finished)));
  await page.screenshot({ path: join(SHOTS_DIR, '320-end-game.png') });
  await question.getByRole('button', { name: 'Keep scoring' }).click();
  await expect(question).toHaveCount(0);
  expect(league.gameWrites).toHaveLength(0);

  await page.getByRole('button', { name: 'End Game 1' }).click();
  await question.getByRole('button', { name: 'End game' }).dblclick();
  await expect.poll(() => league.gameWrites.length).toBe(1);
  await page.waitForTimeout(500);
  expect(league.gameWrites).toHaveLength(1);
  expect(league.gameWrites[0]).toMatchObject({
    team1_score: 17,
    team2_score: 21,
    winner_team_id: AWAY.team_id,
  });
});

test.describe('one round, start to finish', () => {
  test.use({ viewport: { width: 390, height: 844 }, hasTouch: true });

  test('the second half of a double tap picks nothing', async ({ page }) => {
    await openMatch(page);
    // Clear of the bottom bar: these taps go to a point, not to a button.
    await grid(page, HOME.name).evaluate((box) =>
      box.scrollIntoView({ block: 'center', behavior: 'instant' })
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
    await rapidSave(page);
    await expect(status(page)).toHaveText(/1 round held, not sent/);
    await expect(page.getByText('Round 2', { exact: true })).toBeVisible();
    expect(league.rounds).toHaveLength(0);
    await context.setOffline(false);
    await expect(status(page)).toHaveText('Round 1 saved to the league.', { timeout: 15_000 });
    expect(league.rounds).toHaveLength(1);
    expect(league.saves).toBe(1);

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

  for (const replace of [false, true]) {
    test(`Undo across two scorers after ${replace ? 'a replacement' : 'a fourth round'}`, async ({
      page,
      browser,
      baseURL,
    }) => {
      const rounds = [1, 2, 3].map((n) => savedRound(n, 8, 5));
      const first = await openMatch(page, { rounds });
      const other = await browser.newPage({ baseURL, viewport: { width: 360, height: 740 } });
      try {
        await openMatch(other, { rounds });
        await page.getByRole('button', { name: 'Undo last round' }).click();
        await expect(page.getByRole('alertdialog')).toContainText('round 3 (8–5)');
        const dialog = page.getByRole('alertdialog');
        await dialog.evaluate((box) =>
          Promise.all(box.getAnimations().map((fade) => fade.finished))
        );
        await page.screenshot({ path: join(SHOTS_DIR, 'undo-confirm.png') });
        if (replace) {
          await other.getByRole('button', { name: 'Undo last round' }).click();
          await other.getByRole('button', { name: 'Undo round' }).click();
          await expect(other.getByText('Round 3', { exact: true })).toBeVisible();
        }
        await tap(other, HOME.name, 8);
        await tap(other, AWAY.name, 5);
        await rapidSave(other);
        await expect(status(other)).toHaveText(`Round ${replace ? 3 : 4} saved to the league.`);
        const latestId = rounds.at(-1)?.id;
        await page.getByRole('button', { name: 'Undo round' }).click();
        await expect(page.getByText('Could not undo round').first()).toBeVisible();
        await expect(page.getByRole('button', { name: 'Undo last round' })).toBeEnabled();
        await page.screenshot({
          path: join(SHOTS_DIR, replace ? 'undo-replaced.png' : 'undo-new-round.png'),
        });
        expect(first.deletes).toBe(0);
        expect(rounds.at(-1)?.id).toBe(latestId);
      } finally {
        await other.close();
      }
    });
  }

  test('30 rounds across two scorers, including washes, a correction and rapid saves', async ({
    page,
    browser,
    baseURL,
  }) => {
    test.setTimeout(120_000);
    const first = await openMatch(page);
    const other = await browser.newPage({
      baseURL,
      hasTouch: true,
      viewport: { width: 320, height: 568 },
    });
    try {
      const second = await openMatch(other, { rounds: first.rounds });
      const turns = [
        [1, 1],
        [2, 1],
        [7, 8],
        [5, 5],
        [0, 0],
      ] as const;
      for (let n = 1; n <= 30; n++) {
        const scorer = (n - 1) % 10 < 5 ? page : other;
        if (n > 1 && (n - 1) % 5 === 0) await scorer.reload();
        await expect(scorer.getByText(`Round ${n}`, { exact: true })).toBeVisible();
        const [home, away] = turns[(n - 1) % turns.length];
        for (const points of n === 7 ? [5, home] : [home]) {
          await tap(scorer, HOME.name, points);
          await tap(scorer, AWAY.name, away);
          if (points === away) await expect(preview(scorer)).toHaveText(/Wash/);
          await rapidSave(scorer);
          await expect(status(scorer)).toHaveText(`Round ${n} saved to the league.`);
          if (points !== home) {
            await scorer.getByRole('button', { name: 'Undo last round' }).click();
            await scorer.getByRole('button', { name: 'Undo round' }).click();
            await expect(status(scorer)).toHaveText('');
          }
        }
        expect(first.rounds).toHaveLength(n);
        expect(first.rounds[n - 1]).toMatchObject({
          round_number: n,
          team1_score: home,
          team2_score: away,
        });
      }
      expect(first.saves + second.saves).toBe(31);
      expect(first.deletes + second.deletes).toBe(1);
    } finally {
      await other.close();
    }
  });

  test('another scorer saved the round first: the taps clear, nothing is written twice', async ({
    page,
  }) => {
    const league = await openMatch(page);
    await tap(page, HOME.name, 8);
    await tap(page, AWAY.name, 0);
    league.rounds.push(savedRound(1, 1, 0));
    league.failNext = { code: '23505', status: 409 };
    await save(page).click();
    await expect(page.getByText('Round 2', { exact: true })).toBeVisible();
    await expect(page.locator('[aria-pressed="true"].paper-score-btn')).toHaveCount(0);
    await expect(status(page)).toHaveText('');
    expect(league.rounds).toHaveLength(1);
  });
});
