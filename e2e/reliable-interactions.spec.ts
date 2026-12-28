import type { Locator, Page } from '@playwright/test';
import { expect, test } from '@playwright/test';

import {
  fulfillRows,
  fulfillServerError,
  LEAGUE_TIME_ZONE,
  leagueDay,
  leagueTime,
  mockLeague,
  scheduleFor,
  seedMemberAuth,
  teamNamed,
  uuid,
} from './helpers/leagueMocks';
import { jsonResponse, seedAdminAuth, stubSupabase } from './helpers/supabaseMocks';

/**
 * Reliable interactions on league night, in a real browser against a made-up
 * league (every request is answered here; nothing reaches a real backend):
 *
 * - a section whose first load fails offers Try again and recovers, while the
 *   rest of Home keeps working;
 * - Back from a team page puts the Schedule and the Standings back as the
 *   reader left them: night, filter, open time group, sort, scroll and focus;
 * - a Schedule refresh that fails keeps the matches on screen;
 * - a live match whose save landed but whose reply was lost shows the saved
 *   result, not a failure and a second Save.
 *
 * The unit tests cover each piece alone. These cover that the pieces meet in
 * the app shell, with a real router, real history and a real scroll.
 */

/** Two league nights still to come, whatever day it is. */
const NIGHTS = [leagueDay(2), leagueDay(5)];

test.use({ timezoneId: LEAGUE_TIME_ZONE });

test.beforeEach(async ({ page }) => {
  await stubSupabase(page);
  // Realtime is a websocket, which the HTTP stubs do not catch. Close it here,
  // so no page reaches a real server. Realtime is not under test.
  await page.routeWebSocket(/supabase\.co/, (ws) => ws.close());
});

/** The big date in the Schedule's night band reads this day: "THU 12.17". */
const nightHeading = (page: Page, day: string) =>
  page
    .locator('main header')
    .getByRole('heading', { level: 2 })
    .filter({ hasText: `${day.slice(5, 7)}.${day.slice(8)}` });

/** The distance from the top of the screen, in CSS pixels. */
const topOf = async (locator: Locator) => (await locator.boundingBox())?.y ?? Infinity;

const scrollY = (page: Page) => page.evaluate(() => Math.round(window.scrollY));

test.describe('Home: a section that fails its first load', () => {
  test('says so, keeps the rest of Home working, and recovers on Try again', async ({ page }) => {
    const myTeam = teamNamed('Rail Riders');
    await seedMemberAuth(page, { ...myTeam, division_id: myTeam.division_id });
    await mockLeague(page, { matches: scheduleFor(NIGHTS) });

    // The team's own matches (the only read filtered to one team) fail on the
    // first try and on the app's one automatic retry, then work.
    let teamMatchReads = 0;
    await page.route(/\/rest\/v1\/matches.*team1_id\.eq\./, (route) => {
      if (route.request().method() === 'OPTIONS') return route.fallback();
      teamMatchReads += 1;
      if (teamMatchReads <= 2) return fulfillServerError(route);
      return route.fallback();
    });

    await page.goto('/');

    // One quiet line (role="status"), not an alert: Home keeps alerts for an outage.
    const failed = page.getByRole('status').filter({ hasText: 'Your matches couldn’t load.' });
    // Two failed reads and the app's one-second retry: allow longer than the
    // default five seconds, as the Schedule refresh test below does.
    await expect(failed).toBeVisible({ timeout: 10_000 });
    // The rest of Home is there and works while that one section is down.
    await expect(page.getByRole('heading', { name: 'Top Teams' })).toBeVisible();
    await expect(page.getByRole('link', { name: 'Schedule' }).first()).toBeEnabled();

    await failed.getByRole('button', { name: 'Try again' }).click();

    await expect(failed).toBeHidden();
    await expect(page.getByText('Your matches', { exact: true })).toBeVisible();
    expect(teamMatchReads).toBe(3);
  });
});

test.describe('Schedule on a phone: Back from a team page', () => {
  test.use({ viewport: { width: 390, height: 844 }, isMobile: true, hasTouch: true });

  test('brings back the night, the filter, the open time group, the scroll and the focus', async ({
    page,
  }) => {
    await mockLeague(page, { matches: scheduleFor(NIGHTS) });
    await page.goto('/schedule');
    // Wait for the matches, so the page has settled on its opening night.
    await expect(
      page.getByRole('link', { name: 'Rail Riders', exact: true }).first()
    ).toBeVisible();

    // A night other than the one the page opened on (the later one, unless
    // the page happened to open there).
    const opened = new URL(page.url()).searchParams.get('date');
    const night = opened === NIGHTS[1] ? NIGHTS[0] : NIGHTS[1];
    // Straight after the page's own address write: a tap in that moment used to
    // be lost (useScheduleUrlState.tapRace.test.tsx).
    await page
      .getByRole('button', { name: night === NIGHTS[1] ? /^Next league/ : /^Previous league/ })
      .click();
    await page.getByRole('button', { name: 'Search and filter' }).click();
    await page.getByRole('button', { name: 'Comp (Competitive)' }).click();
    await page.keyboard.press('Escape');
    await expect(page).toHaveURL(new RegExp(`date=${night}.*division=competitive`, 'u'));

    // Open the last time group of the night.
    const lateSlot = page.getByRole('button', { name: /^8:30 PM/ });
    await lateSlot.click();
    await expect(lateSlot).toHaveAttribute('aria-expanded', 'true');
    await expect(page).toHaveURL(/slot=8%3A30\+PM/);
    const leftAt = page.url();

    // Scroll to a team in that group and open it.
    const team = page.getByRole('link', { name: 'Corn Stars', exact: true }).last();
    await team.scrollIntoViewIfNeeded();
    await page.evaluate(() => window.scrollBy(0, 120));
    const savedScroll = await scrollY(page);
    expect(savedScroll).toBeGreaterThan(300);
    await team.click();
    await page.waitForURL('**/teams/corn-stars');
    // The team page opens at the top: Back must not just keep this offset.
    await expect.poll(() => scrollY(page)).toBe(0);

    await page.goBack();

    await expect(page).toHaveURL(leftAt);
    await expect(nightHeading(page, night)).toBeVisible();
    await expect(page.getByText('Showing: Competitive')).toBeVisible();
    await expect(page.getByRole('button', { name: /^8:30 PM/ })).toHaveAttribute(
      'aria-expanded',
      'true'
    );
    await expect.poll(() => scrollY(page)).toBe(savedScroll);
    // Keyboard and screen-reader focus is back on the team that was pressed.
    await expect(page.getByRole('link', { name: 'Corn Stars', exact: true }).last()).toBeFocused();
  });
});

// The point of the page on league night: the reader sees matches, not controls.
test.describe('Schedule on a phone: the first screen', () => {
  test.use({ viewport: { width: 390, height: 844 }, isMobile: true, hasTouch: true });

  test('shows a visitor the first match near the top', async ({ page }) => {
    await mockLeague(page, { matches: scheduleFor(NIGHTS) });
    await page.goto('/schedule');
    const ticket = page.locator('[id^="match-"]').first();
    await expect(ticket).toBeVisible();

    await expect.poll(() => topOf(ticket)).toBeLessThanOrEqual(330);
  });

  test('shows members their own matches first', async ({ page }) => {
    await seedMemberAuth(page, teamNamed('Rail Riders'));
    await mockLeague(page, { matches: scheduleFor(NIGHTS) });
    await page.goto('/schedule');
    const mine = page.locator('section', {
      has: page.getByRole('heading', { name: 'Your night' }),
    });
    const firstRow = mine.getByRole('link', { name: /^Score match, Rail Riders vs / }).first();
    await expect(firstRow).toBeVisible();

    await expect.poll(() => topOf(firstRow)).toBeLessThanOrEqual(240);
  });
});

test.describe('Standings on a phone: the rows come first', () => {
  // A narrow common phone: the title line and the "Ranked by" line must each fit in one row.
  test.use({ viewport: { width: 360, height: 740 } });

  test('the first team is near the top, and the page says what ranks it', async ({ page }) => {
    const team = teamNamed('Drop Shots');
    await mockLeague(page);
    await seedMemberAuth(page, team);
    await page.goto('/stats');

    const firstTeam = page.getByRole('link', { name: /^Rail Riders/ }).first();
    await expect(firstTeam).toBeVisible();
    await expect(page.getByRole('combobox', { name: 'Ranked by' })).toHaveValue('powerScore');
    await expect(page.getByRole('radio', { name: 'Compact' })).toBeVisible();
    await expect(page.getByRole('radio', { name: 'Detailed' })).toBeVisible();
    // It was 553px down, under the leaderboard and three rows of controls.
    await expect.poll(() => topOf(firstTeam)).toBeLessThanOrEqual(320);

    // Another sort: the number on each card is the one that orders them.
    await page.getByRole('combobox', { name: 'Ranked by' }).selectOption('sos');
    await expect(page).toHaveURL(/\/stats\?sort=sos$/);
    await expect(page.getByRole('button', { name: /^SOS 0\.610 Slide Rules/ })).toBeVisible();

    await page.getByRole('button', { name: 'More stats' }).click();
    await expect(page.getByRole('heading', { name: 'More stats' })).toBeFocused();
    await expect(page.getByRole('link', { name: 'Insights' })).toBeVisible();
  });
});

test.describe('Standings: Back from a team page', () => {
  test.use({ viewport: { width: 1280, height: 720 } });

  test('keeps the sort the reader chose, and the scroll', async ({ page }) => {
    await mockLeague(page);
    await page.goto('/stats');
    await expect(page.getByRole('heading', { level: 1, name: 'Standings' })).toBeVisible();

    const firstTeamInTable = () =>
      page.getByRole('table').first().getByRole('rowgroup').nth(1).getByRole('link').first();
    await expect(firstTeamInTable()).toHaveAccessibleName('Rail Riders');

    // Sort by strength of schedule, toughest first.
    await page.getByRole('button', { name: 'SOS', exact: true }).first().click();
    await expect(page).toHaveURL(/\/stats\?sort=sos$/);
    await expect(firstTeamInTable()).toHaveAccessibleName('Slide Rules');

    const team = page.getByRole('link', { name: 'Grass Stains', exact: true });
    await team.scrollIntoViewIfNeeded();
    const savedScroll = await scrollY(page);
    expect(savedScroll).toBeGreaterThan(200);
    await team.click();
    await page.waitForURL('**/teams/grass-stains');
    await expect.poll(() => scrollY(page)).toBe(0);

    await page.goBack();

    await expect(page).toHaveURL(/\/stats\?sort=sos$/);
    await expect(firstTeamInTable()).toHaveAccessibleName('Slide Rules');
    await expect(
      page.getByRole('columnheader', { name: 'SOS', exact: true }).first()
    ).toHaveAttribute('aria-sort', 'descending');
    await expect.poll(() => scrollY(page)).toBe(savedScroll);
  });
});

test.describe('Schedule: a refresh that fails', () => {
  test.use({ viewport: { width: 390, height: 844 }, isMobile: true, hasTouch: true });

  test('keeps the matches on screen and says the data is not fresh', async ({ page }) => {
    await mockLeague(page, { matches: scheduleFor(NIGHTS) });
    let failReads = false;
    await page.route(/\/rest\/v1\/matches/, (route) => {
      if (failReads && route.request().method() !== 'OPTIONS') return fulfillServerError(route);
      return route.fallback();
    });

    await page.goto('/schedule');
    const aMatch = page.getByRole('link', { name: 'Rail Riders', exact: true }).first();
    await expect(aMatch).toBeVisible();

    failReads = true;
    await page.getByRole('button', { name: 'Refresh' }).click();

    // The app retries once before it gives up, so this can take a second. The
    // line is drawn once for the eye and said once, politely, for a reader.
    const staleLine = page
      .locator('[aria-hidden="true"]')
      .filter({ hasText: /^Could not refresh\. Showing the last loaded data/ });
    await expect(staleLine).toBeVisible({ timeout: 10_000 });
    await expect(
      page.getByRole('status').filter({ hasText: /^Could not refresh\. Showing the last loaded/ })
    ).toHaveCount(1);
    await expect(aMatch).toBeVisible();
    await expect(page.getByText(/could not load/i)).toHaveCount(0);

    failReads = false;
    await page.getByRole('button', { name: 'Try again' }).click();

    await expect(staleLine).toBeHidden();
    await expect(page.getByRole('status').filter({ hasText: /^Updated/ })).toBeVisible();
    await expect(aMatch).toBeVisible();
  });
});

test.describe('Live scoring: the save lands but the reply is lost', () => {
  test.use({ viewport: { width: 390, height: 844 }, isMobile: true, hasTouch: true });

  test('shows the saved result, not a failure, and sends the save once', async ({ page }) => {
    await seedAdminAuth(page);
    await mockLeague(page);

    const home = teamNamed('Rail Riders');
    const away = teamNamed('Board Bosses');
    const matchId = uuid(5000);
    let serverHasResult = false;
    let saves = 0;

    // The match is decided (Rail Riders won games 1 and 2) but not yet saved.
    await page.route(new RegExp(`/rest/v1/matches.*id=eq\\.${matchId}`, 'u'), (route) => {
      if (route.request().method() === 'OPTIONS') return route.fulfill(jsonResponse(null, 204));
      return fulfillRows(route, [
        {
          id: matchId,
          season_id: uuid(1),
          date: leagueTime(leagueDay(0), 18, 30),
          location: 'Court 1',
          best_of: 3,
          iscompleted: serverHasResult,
          winner_id: serverHasResult ? home.team_id : null,
          team1_id: home.team_id,
          team2_id: away.team_id,
          team1_game_wins: serverHasResult ? 2 : null,
          team2_game_wins: serverHasResult ? 0 : null,
          team1: { id: home.team_id, name: home.name, logo_url: null, image_url: null },
          team2: { id: away.team_id, name: away.name, logo_url: null, image_url: null },
        },
      ]);
    });
    await page.route(/\/rest\/v1\/games/, (route) => {
      if (route.request().method() === 'OPTIONS') return route.fulfill(jsonResponse(null, 204));
      const game = (n: number) => ({
        id: uuid(5100 + n),
        match_id: matchId,
        game_number: n,
        team1_score: 21,
        team2_score: 12,
        status: 'completed',
        winner_team_id: home.team_id,
        started_at: '2026-01-01T23:30:00.000Z',
        completed_at: '2026-01-01T23:50:00.000Z',
        created_at: '2026-01-01T23:30:00.000Z',
        updated_at: '2026-01-01T23:50:00.000Z',
      });
      return fulfillRows(route, [game(1), game(2)]);
    });
    // The save itself: the server records the result, then the reply is lost.
    await page.route(/\/rest\/v1\/rpc\/finalize_live_match/, (route) => {
      if (route.request().method() === 'OPTIONS') return route.fulfill(jsonResponse(null, 204));
      saves += 1;
      serverHasResult = true;
      return route.abort('connectionreset');
    });

    await page.goto(`/matches/${matchId}/live`);
    await expect(page.getByRole('heading', { name: /Rail Riders wins the match/ })).toBeVisible();

    await page.getByRole('button', { name: 'Confirm official result' }).click();
    await page.getByRole('button', { name: 'Confirm result' }).click();

    const notifications = page.getByRole('region', { name: /Notifications/ });
    await expect(
      notifications.getByRole('listitem').filter({ hasText: 'Match result saved' })
    ).toContainText('The connection dropped, but the result was saved.');
    await expect(page.getByText('Could not finalize match')).toHaveCount(0);
    // The read-only review of a saved match, in place of the Confirm button.
    await expect(page.getByRole('button', { name: 'Confirm official result' })).toHaveCount(0);
    await expect(page.getByRole('button', { name: /Reopen match/i })).toBeVisible();
    expect(saves).toBe(1);
  });
});
