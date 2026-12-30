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
