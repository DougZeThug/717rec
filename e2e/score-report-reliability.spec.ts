import { mkdirSync } from 'node:fs';
import { join } from 'node:path';

import type { Page, Route } from '@playwright/test';
import { expect, test } from '@playwright/test';

import { jsonResponse } from './helpers/supabaseMocks';

/**
 * A player reports a score from a phone with a weak signal. Three ways one
 * report could be stored twice, or look lost when it was not:
 *
 * 1. The report reaches the server, but the reply is lost on the way back.
 * 2. A double tap on Submit Report.
 * 3. The phone is offline at the tap, then the signal comes back. The
 *    report waits (TanStack Query pauses a mutation while offline) and goes
 *    once when the signal is back, with no second tap.
 *
 * The made-up server below keeps one copy of the same report with the same
 * request id, as submit-score-report does (deriveReportId). Every request is
 * answered here; nothing reaches a real backend.
 */

const SHOTS_DIR = process.env.JOURNEY_SHOTS ?? '/tmp/shots/journeys';
mkdirSync(SHOTS_DIR, { recursive: true });
/** Saves a frame once the toast and sheet have finished sliding in. */
const shot = async (page: Page, name: string) => {
  await page.evaluate(() =>
    Promise.race([
      Promise.all(document.getAnimations().map((animation) => animation.finished)),
      new Promise((resolve) => setTimeout(resolve, 2000)),
    ]).then(
      // Return nothing: Playwright can't copy the finished animations back.
      () => undefined,
      () => undefined
    )
  );
  await page.screenshot({ path: join(SHOTS_DIR, `${name}.png`) });
};

const PENDING_MATCH = {
  id: 'e2e-pending-match-1',
  team1_id: 'e2e-team-alpha',
  team2_id: 'e2e-team-beta',
  team1_name: 'E2E Alpha',
  team2_name: 'E2E Beta',
  team1_logo: null,
  team2_logo: null,
  date: '2026-06-22T19:00:00.000Z',
  location: 'E2E Court 1',
};

const preflight = (route: Route) =>
  route.request().method() === 'OPTIONS' ? route.fulfill(jsonResponse(null, 204)) : null;

interface ServerOptions {
  /** Replies to lose after the report is stored. */
  loseReplies?: number;
  /** How long the server takes to answer, in ms. */
  delayMs?: number;
  /** Once the lost replies are used up, refuse with this status and body. */
  refuseWith?: { status: number; body: unknown };
}

const mockServer = async (
  page: Page,
  { loseReplies = 0, delayMs = 0, refuseWith }: ServerOptions = {}
) => {
  let posts = 0;
  let lose = loseReplies;
  const stored = new Set<string>();

  await page.route(/\/auth\/v1\//, (route) => route.fulfill(jsonResponse({ user: null })));
  await page.route(/\/rest\/v1\//, (route) => preflight(route) ?? route.fulfill(jsonResponse([])));
  await page.route(
    '**/rest/v1/v_pending_matches**',
    (route) => preflight(route) ?? route.fulfill(jsonResponse([PENDING_MATCH]))
  );
  // The form reads its match once more before it sends: no result yet.
  await page.route(
    '**/rest/v1/matches?**',
    (route) =>
      preflight(route) ??
      route.fulfill(
        jsonResponse([
          {
            team1_id: PENDING_MATCH.team1_id,
            team2_id: PENDING_MATCH.team2_id,
            iscompleted: false,
          },
        ])
      )
  );
  await page.route(/\/functions\/v1\/submit-score-report\?request_id=/, async (route) => {
    if (preflight(route)) return;
    posts += 1;
    // The server keeps one copy of the same report with the same request id,
    // and says so the way submit-score-report does. The address holds the id.
    const report = `${route.request().url()} ${route.request().postData() ?? ''}`;
    const duplicate = stored.has(report);
    stored.add(report);
    if (delayMs) await new Promise((resolve) => setTimeout(resolve, delayMs));
    if (lose > 0) {
      lose -= 1;
      await route.abort('connectionreset');
      return;
    }
    if (refuseWith) {
      await route.fulfill(jsonResponse(refuseWith.body, refuseWith.status));
      return;
    }
    await route.fulfill(
      jsonResponse(duplicate ? { success: true, duplicate: true } : { success: true })
    );
  });
  await page.routeWebSocket(/supabase\.co/, (ws) => ws.close());

  return { posts: () => posts, stored: () => stored.size };
};

const dialog = (page: Page) => page.getByRole('dialog', { name: 'Report Match Score' });
const submit = (page: Page) => page.getByRole('button', { name: 'Submit Report' });

const WARNING = 'We couldn’t confirm your report arrived';
const warning = (page: Page) => page.getByText(WARNING, { exact: true });
/** Every toast on screen, closing ones included. */
const toastItems = (page: Page) =>
  page.getByRole('region', { name: /Notifications/ }).locator('li');
/**
 * Whether "couldn’t confirm" is anywhere in the page, hidden text included.
 * Radix copies a toast's text into a hidden status region for screen readers.
 */
const warningTextInPage = (page: Page) =>
  page.evaluate(() => (document.body.textContent ?? '').includes('couldn’t confirm'));

const openAndFill = async (page: Page) => {
  await page.goto('/');
  await page.getByRole('button', { name: /^Report/ }).click();
  await expect(dialog(page)).toBeVisible();
  await page.getByLabel(/Your Name/).fill('Pat Reporter');
  await page.getByLabel(/Your Team/).fill('E2E Alpha');
  await page.getByLabel(/Score Report/).fill('E2E Alpha beat E2E Beta 2-1 (21-17, 15-21, 21-19).');
};

test.use({ viewport: { width: 390, height: 844 }, isMobile: true, hasTouch: true });

test.describe('Score report on a weak signal', () => {
  test('a lost reply says "couldn’t confirm", and a second tap keeps one copy', async ({
    page,
  }) => {
    const server = await mockServer(page, { loseReplies: 1 });
    await openAndFill(page);
    await shot(page, 'w1-score-form-open');

    await submit(page).click();
    await expect(warning(page)).toBeVisible();
    const warningShownAt = Date.now();
    // Not "failed": the report may be saved. The form stays, filled in.
    await expect(page.getByText("Couldn't submit score")).toHaveCount(0);
    await expect(dialog(page)).toBeVisible();
    await expect(page.getByLabel(/Your Name/)).toHaveValue('Pat Reporter');
    await shot(page, 'w1-score-reply-lost');
    expect(server.posts()).toBe(1);

    // The retry reaches a server that already has the report: it answers
    // { success: true, duplicate: true }.
    await submit(page).click();
    await expect(page.getByText('Score sent', { exact: true })).toBeVisible();
    // One status, checked once at this moment (no waiting for it to go): the
    // old warning is gone from the screen and from the screen-reader copy.
    expect(await warning(page).count()).toBe(0);
    expect(await warningTextInPage(page)).toBe(false);
    expect(await toastItems(page).count()).toBe(1);
    // Radix closes a toast by itself after 5 s. This is well before that, so
    // the warning went because the report got through, not on a timer.
    expect(Date.now() - warningShownAt).toBeLessThan(4000);
    await expect(dialog(page)).toBeHidden();
    await shot(page, 'w1-score-sent-after-lost-reply');
    expect(server.posts()).toBe(2);
    expect(server.stored()).toBe(1);
  });

  test('a lost reply, then a refusal: the refusal replaces the warning', async ({ page }) => {
    await mockServer(page, {
      loseReplies: 1,
      refuseWith: { status: 404, body: { error: 'Match not found' } },
    });
    await openAndFill(page);

    await submit(page).click();
    await expect(warning(page)).toBeVisible();

    await submit(page).click();
    await expect(page.getByText("Couldn't submit score", { exact: true })).toBeVisible();
    expect(await warning(page).count()).toBe(0);
    await expect(
      page.getByText('Failed to submit score: Match not found', { exact: true })
    ).toBeVisible();
    // Refused, not lost: the form stays open and filled in.
    await expect(dialog(page)).toBeVisible();
    await expect(page.getByLabel(/Your Name/)).toHaveValue('Pat Reporter');
    await shot(page, 'w1-score-refused-after-lost-reply');
  });

  test('a double tap on Submit Report sends one report', async ({ page }) => {
    const server = await mockServer(page, { delayMs: 800 });
    await openAndFill(page);

    await submit(page).dblclick();
    // While the report is on its way the button is off, so the second tap
    // does nothing.
    await expect(page.getByRole('button', { name: 'Submitting...' })).toBeDisabled();
    await shot(page, 'w1-score-sending');
    await expect(page.getByText('Score sent', { exact: true })).toBeVisible();
    expect(server.posts()).toBe(1);
    expect(server.stored()).toBe(1);
  });

  test('offline at the tap: the report waits, then goes once when the signal is back', async ({
    page,
    context,
  }) => {
    const server = await mockServer(page);
    await openAndFill(page);
    await page.waitForLoadState('networkidle');

    await context.setOffline(true);
    await submit(page).click();
    await expect(page.getByTestId('offline-banner')).toContainText(/you are offline/i);
    // Held, not failed: the button is off, the form keeps what was typed.
    await expect(page.getByRole('button', { name: 'Submitting...' })).toBeDisabled();
    await expect(page.getByText("Couldn't submit score")).toHaveCount(0);
    await shot(page, 'w1-score-offline');
    expect(server.posts()).toBe(0);

    await context.setOffline(false);
    await expect(page.getByText('Score sent', { exact: true })).toBeVisible();
    await expect(dialog(page)).toBeHidden();
    await shot(page, 'w1-score-sent-after-reconnect');
    expect(server.posts()).toBe(1);
    expect(server.stored()).toBe(1);
  });

  // Progressier injects its floating install button into <body> at run time
  // and does not show it in a headless browser, so this test puts the same
  // markup there itself. What is under test is our CSS (src/styles/base.css)
  // and the Home footer flag (useInstallButtonClearance).
  test('the floating install button steps aside for the score sheet and the menu', async ({
    page,
  }) => {
    await mockServer(page);
    await page.goto('/');
    await expect(page.getByRole('button', { name: /^Report/ })).toBeVisible();
    await page.evaluate(() => {
      document.body.insertAdjacentHTML(
        'beforeend',
        '<div class="progressier-widget" data-testid="install-widget">' +
          '<div class="progressier-widget-icon" style="position:fixed;right:12px;' +
          'width:52px;height:52px;background:#c2410c"></div></div>'
      );
    });
    // The icon, not the wrapper: the wrapper has no size of its own.
    const widget = page.getByTestId('install-widget').locator('.progressier-widget-icon');
    // To the very end. Sections below the fold draw as they come near, so
    // the page can grow: scroll again until its height holds still.
    const toEnd = () =>
      page.evaluate(async () => {
        let height = -1;
        while (height !== document.documentElement.scrollHeight) {
          height = document.documentElement.scrollHeight;
          window.scrollTo({ top: height, behavior: 'instant' });
          await new Promise((resolve) => setTimeout(resolve, 400));
        }
      });

    // Home, top of the page: it would float over Top Teams and match rows.
    await expect(widget).toBeHidden();

    // Home, scrolled to the end: it shows in the room the footer keeps for it.
    await toEnd();
    await expect(widget).toBeVisible();
    await shot(page, 'w1-install-home-end');
    await expect(widget).toBeVisible();
    const overlaps = await page.evaluate(() => {
      const box = document.querySelector('.progressier-widget-icon');
      if (!box) return -1;
      const icon = box.getBoundingClientRect();
      return [...document.querySelectorAll('footer a, footer button, nav a')]
        .map((el) => el.getBoundingClientRect())
        .filter(
          (r) =>
            r.width > 0 &&
            r.left < icon.right &&
            r.right > icon.left &&
            r.top < icon.bottom &&
            r.bottom > icon.top
        ).length;
    });
    expect(overlaps).toBe(0);

    // The score sheet: it steps aside while the sheet is open.
    await page.getByRole('button', { name: /^Report/ }).click();
    await expect(dialog(page)).toBeVisible();
    await expect(widget).toBeHidden();
    await page.getByLabel(/Your Name/).focus();
    await expect(widget).toBeHidden();
    await shot(page, 'w1-install-hidden-on-sheet');
    await page.getByRole('button', { name: 'Cancel' }).click();
    await expect(dialog(page)).toBeHidden();
    await toEnd();
    await expect(widget).toBeVisible();

    // The phone menu: it steps aside, and the menu offers Install itself.
    await page.getByRole('button', { name: 'Open menu' }).click();
    await expect(widget).toBeHidden();
    await expect(page.locator('#mobile-navigation-panel .progressier-install-button')).toHaveCount(
      1
    );
    await shot(page, 'w1-install-hidden-menu-open');
    await page.keyboard.press('Escape');
  });
});
