import { readFileSync } from 'node:fs';

import { expect, test } from '@playwright/test';

import { jsonResponse, stubSupabase } from './helpers/supabaseMocks';

/**
 * Every page Lighthouse audits must be the real page, not the "Missed the
 * board" not-found screen or "Team Not Found".
 *
 * The Lighthouse report cannot prove this: it does not hold the page text, and
 * those screens keep the address that was asked for. So this reads the same URL
 * list as `lighthouserc.json`, opens each path in a browser, and checks that the
 * page's own heading is on screen.
 *
 * Supabase is stubbed here, like the other specs. The team page gets one team
 * row for the id below, so this proves the route and the page work. It does not
 * prove that team still exists in the live data that Lighthouse loads.
 */

/** The team Lighthouse audits. Change it together with lighthouserc.json. */
const LIGHTHOUSE_TEAM = {
  id: 'ad4ec289-fd85-4322-8ebb-68647607de23',
  name: "Cuzzo's Clinic",
};

/** The heading each audited path shows when it loaded. */
const EXPECTED_HEADING: Record<string, RegExp> = {
  '/': /717REC/i,
  '/schedule': /^Schedule$/i,
  '/stats': /^Standings$/i,
  [`/teams/${LIGHTHOUSE_TEAM.id}`]: new RegExp(`^${LIGHTHOUSE_TEAM.name}$`),
};

const lighthouseConfig = JSON.parse(
  readFileSync(new URL('../lighthouserc.json', import.meta.url), 'utf8')
) as { ci: { collect: { url: string[] } } };

const auditedPaths = lighthouseConfig.ci.collect.url.map((url) => new URL(url).pathname);

test('lighthouserc.json lists pages to audit', () => {
  expect(auditedPaths.length).toBeGreaterThan(0);
});

for (const pathname of auditedPaths) {
  test(`Lighthouse page ${pathname} renders the real page`, async ({ page }) => {
    const heading = EXPECTED_HEADING[pathname];
    expect(heading, `add the expected heading for ${pathname} to this spec`).toBeDefined();

    await stubSupabase(page);
    await page.route(/\/rest\/v1\/v_team_details/, async (route) => {
      if (route.request().method() === 'OPTIONS') {
        await route.fulfill(jsonResponse(null, 204));
        return;
      }
      const isLighthouseTeam = route.request().url().includes(`team_id=eq.${LIGHTHOUSE_TEAM.id}`);
      await route.fulfill(
        jsonResponse(
          isLighthouseTeam
            ? [
                {
                  team_id: LIGHTHOUSE_TEAM.id,
                  name: LIGHTHOUSE_TEAM.name,
                  logo_url: null,
                  image_url: null,
                  wins: 0,
                  losses: 0,
                  game_wins: 0,
                  game_losses: 0,
                  division_id: null,
                  divisionname: null,
                  sos: null,
                  power_score: null,
                  career_power_score: null,
                  win_percentage: 0,
                  game_win_percentage: 0,
                  players: [],
                  created_at: '2026-01-01T00:00:00.000Z',
                  close_match_losses: 0,
                },
              ]
            : []
        )
      );
    });

    await page.goto(pathname);

    await expect(page.getByRole('heading', { level: 1, name: heading })).toBeVisible();
    await expect(page).toHaveURL((url) => url.pathname === pathname);
    await expect(page.getByRole('heading', { name: 'Missed the board' })).toHaveCount(0);
    await expect(page.getByRole('heading', { name: 'Team Not Found' })).toHaveCount(0);
  });
}
