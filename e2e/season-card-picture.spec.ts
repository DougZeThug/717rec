import { readFileSync } from 'node:fs';

import { expect, type Page, test } from '@playwright/test';

import { jsonResponse, stubSupabase } from './helpers/supabaseMocks';

/**
 * "Save picture" on the season card makes a real PNG in a real browser.
 *
 * The unit tests mock html-to-image, so only this one notices when a new version
 * of it draws nothing or gives up. The admin recap pictures use the same code.
 */

const TEAM_ID = 'ad4ec289-fd85-4322-8ebb-68647607de23';
const RIVAL_ID = '0b0f7c0e-54f7-4c0e-9f57-3a0c2f6b1d11';
const SEASON_ID = '5f3c1d7a-2f0e-4a55-8f43-6f1f0a7f9c22';
const LOGO_URL = 'https://logos.example.test/team.png';

/** A 1x1 orange PNG. */
const GOOD_LOGO = Buffer.from(
  'iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mN4kSnzHwAGFwJtmdUjjwAAAABJRU5ErkJggg==',
  'base64'
);
const UNREADABLE_LOGO = Buffer.from('this is not a picture');

const stubFinishedSeason = async (page: Page, logo: Buffer) => {
  await stubSupabase(page);
  const answer = (path: RegExp, rows: unknown[]) =>
    page.route(path, (route) =>
      route.fulfill(
        route.request().method() === 'OPTIONS' ? jsonResponse(null, 204) : jsonResponse(rows)
      )
    );
  await answer(/\/rest\/v1\/v_team_details/, [
    {
      team_id: TEAM_ID,
      name: "Cuzzo's Clinic",
      logo_url: LOGO_URL,
      image_url: LOGO_URL,
      wins: 1,
      losses: 1,
      game_wins: 3,
      game_losses: 2,
      division_id: null,
      divisionname: null,
      sos: null,
      power_score: null,
      career_power_score: null,
      win_percentage: 0.5,
      game_win_percentage: 0.6,
      players: [],
      created_at: '2026-01-01T00:00:00.000Z',
      close_match_losses: 0,
    },
  ]);
  await answer(/\/rest\/v1\/team_season_stats/, [
    {
      season_id: SEASON_ID,
      match_wins: 1,
      match_losses: 1,
      champion: false,
      runner_up: false,
      playoff_rank: null,
      division_name: 'Competitive',
      seasons: {
        name: 'Fall 2026',
        start_date: '2026-09-03',
        is_active: false,
        playoffs_active: false,
      },
    },
  ]);
  await answer(
    /\/rest\/v1\/matches_archive/,
    [TEAM_ID, RIVAL_ID].map((winner, index) => ({
      id: `9d2b6a10-0000-4000-8000-00000000000${index}`,
      season_id: SEASON_ID,
      date: `2026-09-${10 + index * 7}T23:00:00.000Z`,
      team1_id: TEAM_ID,
      team2_id: RIVAL_ID,
      winner_id: winner,
      team1_game_wins: 2 - index,
      team2_game_wins: index * 2,
    }))
  );
  await page.route(LOGO_URL, (route) =>
    route.fulfill({
      contentType: 'image/png',
      headers: { 'access-control-allow-origin': '*' },
      body: logo,
    })
  );
};

for (const [name, logo] of [
  ['with the team logo', GOOD_LOGO],
  ['when the logo file cannot be read', UNREADABLE_LOGO],
] as const) {
  test(`the season card saves as a picture ${name}`, async ({ page }) => {
    await stubFinishedSeason(page, logo);
    await page.goto(`/teams/${TEAM_ID}?card=last`);

    const downloading = page.waitForEvent('download');
    await page.getByRole('button', { name: 'Save picture' }).click();
    await expect(
      page.getByText('Picture made. The download started: look in your downloads.')
    ).toBeVisible();

    const png = readFileSync(await (await downloading).path());
    expect(png.subarray(1, 4).toString()).toBe('PNG');
    // Width and height, from the PNG header.
    expect([png.readUInt32BE(16), png.readUInt32BE(20)]).toEqual([1080, 1350]);
    // An empty 1080x1350 picture is under 10 kB. The card with its words is far more.
    expect(png.length).toBeGreaterThan(30_000);
  });
}
