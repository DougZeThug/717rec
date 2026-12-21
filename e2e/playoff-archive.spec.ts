import type { Page, Route } from '@playwright/test';
import { expect, test } from '@playwright/test';

import { fulfillRows, uuid } from './helpers/leagueMocks';
import { jsonResponse, stubSupabase } from './helpers/supabaseMocks';

/**
 * The Playoffs page in the off-season (no season in play), in a real browser
 * against a made-up league. Every request is answered here.
 *
 * - With no season chosen the page lists every season's brackets, grouped by
 *   season, newest first. A row names the champion only when the stored facts
 *   agree.
 * - A bracket opened from that archive reads its season off the bracket. Back
 *   (the page's own "Back to brackets" or the browser's) must land on the
 *   archive again, not on that one season.
 * - A link that names a season keeps showing that one season.
 */

const FALL = {
  id: uuid(501),
  name: 'Fall 2026',
  is_active: false,
  is_archived: true,
  playoffs_active: false,
  start_date: '2026-09-01',
  end_date: '2026-12-01',
  created_at: '2026-08-01T00:00:00.000Z',
  champion_team_id: null,
  runner_up_team_id: null,
  confirmation_open: false,
};
const SPRING = {
  ...FALL,
  id: uuid(502),
  name: 'Spring 2026',
  start_date: '2026-03-01',
  end_date: '2026-06-01',
  created_at: '2026-02-01T00:00:00.000Z',
};

const DIVISIONS = [
  { id: uuid(511), name: 'Competitive', display_division: 'Competitive', division_weight: 1 },
  { id: uuid(512), name: 'Recreational', display_division: 'Recreational', division_weight: 0.35 },
];

const CHAMPION_ID = uuid(521);

const bracketRow = (overrides: { id: string; season_id: string; [column: string]: unknown }) => ({
  format: 'Double Elimination',
  challonge_tournament_id: null,
  uses_brackets_manager: true,
  wb_champion_id: null,
  wb_champion: null,
  bracket_data: null,
  ...overrides,
});

const FALL_BRACKET = bracketRow({
  id: uuid(531),
  title: 'Competitive Fall 2026',
  state: 'completed',
  season_id: FALL.id,
  division_id: DIVISIONS[0].id,
  divisions: { name: 'Competitive', display_division: 'Competitive' },
  created_at: '2026-11-20T00:00:00.000Z',
  wb_champion_id: CHAMPION_ID,
  wb_champion: { name: 'Rail Riders', logo_url: null, image_url: null },
});
const SPRING_BRACKET = bracketRow({
  id: uuid(532),
  title: 'Recreational Spring 2026',
  // Never marked complete: an old season's bracket is "Not finished", not live.
  state: 'pending',
  season_id: SPRING.id,
  division_id: DIVISIONS[1].id,
  divisions: { name: 'Recreational', display_division: 'Recreational' },
  created_at: '2026-05-20T00:00:00.000Z',
});
const BRACKETS = [FALL_BRACKET, SPRING_BRACKET];

const preflight = (route: Route) =>
  route.request().method() === 'OPTIONS' ? route.fulfill(jsonResponse(null, 204)) : null;

const mockOffSeasonPlayoffs = async (page: Page) => {
  await page.route(/\/rest\/v1\/seasons/, (route) => {
    const url = decodeURIComponent(route.request().url());
    // Off-season: no active season, no season with open playoffs.
    if (url.includes('is_active=eq.true') || url.includes('playoffs_active=eq.true')) {
      return preflight(route) ?? fulfillRows(route, []);
    }
    const all = [FALL, SPRING];
    const named = all.filter((season) => url.includes(`id=eq.${season.id}`));
    return preflight(route) ?? fulfillRows(route, /[?&]id=eq\./.test(url) ? named : all);
  });

  await page.route(
    /\/rest\/v1\/divisions/,
    (route) => preflight(route) ?? fulfillRows(route, DIVISIONS)
  );

  // Filters are query parameters; the column list also says "season_id".
  await page.route(/\/rest\/v1\/brackets/, (route) => {
    const url = decodeURIComponent(route.request().url());
    let rows: unknown[] = BRACKETS;
    if (/[?&]season_id=eq\./.test(url)) {
      rows = BRACKETS.filter((b) => url.includes(`season_id=eq.${b.season_id}`));
    } else if (/[?&]id=eq\./.test(url)) {
      rows = BRACKETS.filter((b) => new RegExp(`[?&]id=eq\\.${b.id}`).test(url));
    }
    return preflight(route) ?? fulfillRows(route, rows);
  });

  // The stored titles the archive checks a champion against.
  await page.route(/\/rest\/v1\/team_season_stats/, (route) => {
    const url = route.request().url();
    const rows = url.includes('champion=eq.true')
      ? [{ team_id: CHAMPION_ID, season_id: FALL.id, runner_up: false }]
      : [];
    return preflight(route) ?? fulfillRows(route, rows);
  });

  // One empty stage, so an opened bracket loads (its drawing is not under test).
  await page.route(/\/rest\/v1\/stage/, (route) => {
    const url = decodeURIComponent(route.request().url());
    const bracket = BRACKETS.find((b) => url.includes(String(b.id)));
    const rows = bracket
      ? [{ id: 1, name: 'Main', type: 'double_elimination', tournament_id: bracket.id }]
      : [];
    return preflight(route) ?? fulfillRows(route, rows);
  });
};

test.beforeEach(async ({ page }) => {
  await stubSupabase(page);
  // Realtime is a websocket, which the HTTP stubs do not catch.
  await page.routeWebSocket(/supabase\.co/, (ws) => ws.close());
  await mockOffSeasonPlayoffs(page);
});

const fallRow = (page: Page) =>
  page.getByRole('button', { name: /^Competitive Final Champion Rail Riders View bracket/ });

const expectArchive = async (page: Page) => {
  await expect(page).toHaveURL(/\/playoffs$/);
  await expect(page.getByRole('heading', { level: 2, name: 'Fall 2026' })).toBeVisible();
  await expect(page.getByRole('heading', { level: 2, name: 'Spring 2026' })).toBeVisible();
  await expect(page.getByLabel('Season:')).toHaveText(/All seasons/);
};

test.describe('Playoffs off-season archive', () => {
  test('lists every season by season, newest first, with the verified champion', async ({
    page,
  }) => {
    await page.goto('/playoffs');
    await expectArchive(page);

    const headings = await page.getByRole('heading', { level: 2 }).allTextContents();
    expect(headings.indexOf('Fall 2026')).toBeLessThan(headings.indexOf('Spring 2026'));

    // The whole row is one button, at least 44px tall.
    const row = fallRow(page);
    await expect(row).toBeVisible();
    const box = await row.boundingBox();
    expect(box?.height ?? 0).toBeGreaterThanOrEqual(44);

    // An old season's unfinished bracket makes no live claim and names no one.
    // Its record is incomplete, so the row says so and keeps its own "View
    // bracket" button (the row itself is not a button).
    const springOpen = page.getByRole('button', { name: /^View bracket, Recreational/ });
    await expect(springOpen).toBeVisible();
    const spring = page.locator('div', { has: springOpen, hasText: 'Not finished' }).last();
    await expect(spring).toContainText('Bracket record incomplete');
    await expect(spring).not.toContainText('Champion');
  });

  test('"Back to brackets" from a bracket opened in the archive returns to the archive', async ({
    page,
  }) => {
    await page.goto('/playoffs');
    await fallRow(page).click();

    // The bracket opens, and the page reads its season off the bracket.
    await expect(page).toHaveURL(new RegExp(`bracket=${FALL_BRACKET.id}`));
    await expect(page).toHaveURL(new RegExp(`season=${FALL.id}`));
    await page.getByRole('button', { name: 'Back to brackets' }).click();

    await expectArchive(page);
    await expect(fallRow(page)).toBeVisible();
    await expect(page.getByText('Competitive Division')).toHaveCount(0);
  });

  test('the browser Back button from that bracket returns to the archive too', async ({ page }) => {
    await page.goto('/playoffs');
    await fallRow(page).click();
    await expect(page).toHaveURL(new RegExp(`season=${FALL.id}`));

    await page.goBack();

    await expectArchive(page);
  });

  test('a link that names a season keeps that one season', async ({ page }) => {
    await page.goto(`/playoffs?season=${FALL.id}`);

    await expect(page.getByText('Competitive Division')).toBeVisible();
    await expect(page.getByRole('heading', { level: 2, name: 'Spring 2026' })).toHaveCount(0);
    await expect(page.getByLabel('Season:')).toHaveText(/Fall 2026/);
    await expect(
      page.getByRole('button', { name: /^Competitive Fall 2026 Final View bracket/ })
    ).toBeVisible();
  });
});
