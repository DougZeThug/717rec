import { mkdirSync } from 'node:fs';
import { join } from 'node:path';

import type { Page, Route } from '@playwright/test';
import { expect, test } from '@playwright/test';

import {
  fulfillRows,
  LEAGUE_TIME_ZONE,
  leagueDay,
  leagueTime,
  matchRow,
  mockLeague,
  seedMemberAuth,
  type TeamRow,
  teamNamed,
  uuid,
} from './helpers/leagueMocks';
import { jsonResponse, stubSupabase } from './helpers/supabaseMocks';

/**
 * The next match on small phones: the action of the match to play stands clear
 * of the tab bar, and the score sheet shows both names whole. Every request is
 * answered here; nothing reaches a real backend.
 */

const SHOTS_DIR = process.env.NEXT_MATCH_SHOTS ?? '/tmp/shots/nextmatch';
mkdirSync(SHOTS_DIR, { recursive: true });
const shot = (page: Page, name: string) =>
  page.screenshot({ path: join(SHOTS_DIR, `${name}.png`), animations: 'disabled' });

const preflight = (route: Route) =>
  route.request().method() === 'OPTIONS' ? route.fulfill(jsonResponse(null, 204)) : null;

/** One of the made-up teams under another name. */
const renamed = (from: string, name: string): TeamRow => ({ ...teamNamed(from), name });

const NIGHT = leagueDay(0);
const NAMES = {
  short: [teamNamed('Air Mail'), teamNamed('Hole Hunters'), teamNamed('Tailgaters')],
  long: [
    renamed('Rail Riders', 'Burning Holes & Taking Souls'),
    renamed('Bag Bandits', 'Happy Valley Hole Hunters'),
    renamed('Corn Stars', 'The Cornholy Trinity'),
  ],
};

test.use({ timezoneId: LEAGUE_TIME_ZONE });

for (const [names, [mine, first, next]] of Object.entries(NAMES)) {
  for (const theme of ['light', 'dark'] as const) {
    for (const hasGames of [true, false]) {
      const about = `${names} names, ${theme}, ${hasGames ? 'with' : 'no'} games`;
      test(`the action of the next match is clear of the tab bar (${about})`, async ({ page }) => {
        const played = {
          ...matchRow(7501, mine, first, leagueTime(NIGHT, 19, 0), 1),
          iscompleted: true,
          winner_id: mine.team_id,
          loser_id: first.team_id,
          team1_game_wins: 2,
          team2_game_wins: 1,
        };
        const toPlay = matchRow(7502, next, mine, leagueTime(NIGHT, 20, 30), 2);
        await page.clock.setFixedTime(new Date(leagueTime(NIGHT, 20, 0)));
        await page.addInitScript((value) => localStorage.setItem('theme', value), theme);
        await stubSupabase(page);
        await page.routeWebSocket(/supabase\.co/, (ws) => ws.close());
        await seedMemberAuth(page, mine);
        await mockLeague(page, { matches: [played, toPlay] });
        await page.route(
          /\/rest\/v1\/games/,
          (route) =>
            preflight(route) ??
            fulfillRows(
              route,
              hasGames && decodeURIComponent(route.request().url()).includes(played.id)
                ? [
                    {
                      id: uuid(7601),
                      match_id: played.id,
                      game_number: 1,
                      status: 'completed',
                      winner_team_id: mine.team_id,
                      matches: { team1_id: mine.team_id, team2_id: first.team_id },
                    },
                  ]
                : []
            )
        );

        await page.setViewportSize({ width: 320, height: 568 });
        await page.goto('/');
        const card = page.locator('section').filter({
          has: page.getByRole('heading', { name: 'Your matches', exact: true }),
        });
        const action = card.getByRole('link', { name: /^Score match, / });
        await expect(action).toHaveText('Score match');
        await expect(card.getByRole('link', { name: /View games/ })).toHaveCount(hasGames ? 1 : 0);
        await expect(card.getByText('Up next')).toBeVisible();

        for (const [width, height] of [
          [320, 568],
          [360, 640],
          [390, 844],
          [412, 915],
        ]) {
          await page.setViewportSize({ width, height });
          // The room between the button and the bar. It settles after the resize.
          await expect
            .poll(
              async () => {
                const button = await action.boundingBox();
                const bar = await page
                  .getByRole('navigation', { name: 'Main sections' })
                  .boundingBox();
                return button && bar ? bar.y - (button.y + button.height) : null;
              },
              { message: `${width}x${height}` }
            )
            .toBeGreaterThanOrEqual(8);
          expect((await action.boundingBox())?.height).toBeGreaterThanOrEqual(44);
          await shot(page, `home-${width}-${names}-${theme}-${hasGames ? 'games' : 'plain'}`);
        }
      });
    }
  }
}

const LOGO =
  'data:image/svg+xml,%3Csvg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 8 8"%3E%3Crect width="8" height="8" fill="%23e87722"/%3E%3C/svg%3E';
const SOULS = 'Burning Holes & Taking Souls';

test.describe('the names on the score sheet of a small phone', () => {
  test.use({ viewport: { width: 320, height: 568 } });

  for (const { about, names, logos, text } of [
    { about: 'both logos', names: [SOULS, 'The Undigestibles'], logos: [LOGO, LOGO], text: 200 },
    { about: 'one logo', names: [SOULS, 'The Undigestibles'], logos: [null, LOGO], text: 200 },
    { about: 'no logo', names: [SOULS, 'The Undigestibles'], logos: [null, null], text: 200 },
    { about: 'one long word', names: ['W'.repeat(30), 'Air Mail'], logos: [LOGO, null], text: 200 },
    { about: 'normal text', names: [SOULS, 'The Undigestibles'], logos: [LOGO, LOGO], text: 100 },
    {
      about: 'long word, normal text',
      names: ['W'.repeat(30), 'Air Mail'],
      logos: [LOGO, LOGO],
      text: 100,
    },
  ]) {
    test(`stay whole and inside (${about})`, async ({ page }) => {
      await page.addInitScript(() => localStorage.setItem('theme', 'light'));
      await stubSupabase(page);
      await page.routeWebSocket(/supabase\.co/, (ws) => ws.close());
      await page.route(
        /\/rest\/v1\/v_pending_matches/,
        (route) =>
          preflight(route) ??
          fulfillRows(route, [
            {
              id: uuid(7701),
              team1_id: uuid(1),
              team2_id: uuid(2),
              team1_name: names[0],
              team2_name: names[1],
              team1_logo: logos[0],
              team2_logo: logos[1],
              date: leagueTime(leagueDay(-1), 19, 0),
              location: null,
            },
          ])
      );
      await page.goto('/');
      await page.getByRole('button', { name: /^Report/ }).click();
      const sheet = page.getByRole('dialog', { name: 'Report Match Score' });
      await expect(sheet).toBeVisible();
      await page.addStyleTag({ content: `html { font-size: ${text}% !important; }` });
      await page.waitForLoadState('networkidle');

      await sheet.getByText(names[0], { exact: true }).scrollIntoViewIfNeeded();
      // Read together, so that no scroll comes in between.
      const boxes = await sheet.evaluate(
        (form, both) =>
          both.map((name) => {
            const label = [...form.querySelectorAll('span')].find((s) => s.textContent === name);
            const range = document.createRange();
            range.selectNodeContents(label ?? form);
            const { left, right, top, bottom } = range.getBoundingClientRect();
            const frame = label?.closest('.border')?.getBoundingClientRect();
            return { left, right, top, bottom, frame: [frame?.left ?? 0, frame?.right ?? 0] };
          }),
        names
      );
      await shot(page, `sheet-320-${about.replaceAll(/\W+/g, '-')}`);
      for (const { left, right, frame } of boxes) {
        expect.soft(left).toBeGreaterThanOrEqual(frame[0]);
        expect.soft(right).toBeLessThanOrEqual(frame[1]);
      }
      expect
        .soft(await sheet.evaluate((form) => form.scrollWidth - form.clientWidth))
        .toBeLessThanOrEqual(0);
      if (text === 200) {
        // One name under the other.
        expect.soft(boxes[1].top).toBeGreaterThanOrEqual(boxes[0].bottom);
      }
    });
  }
});
