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
 * The made-up server below keeps one copy of an identical pending report, as
 * submit-score-report does (hasPendingDuplicate and a unique index). Every
 * request is answered here; nothing reaches a real backend.
 */

const SHOTS_DIR = process.env.JOURNEY_SHOTS ?? '/tmp/shots/journeys';
mkdirSync(SHOTS_DIR, { recursive: true });
/** Saves a frame once the toast and sheet have finished sliding in. */
const shot = async (page: Page, name: string) => {
  await page.evaluate(() =>
    Promise.race([
      Promise.all(document.getAnimations().map((animation) => animation.finished)),
      new Promise((resolve) => setTimeout(resolve, 2000)),
    ]).catch(() => undefined)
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
}

const mockServer = async (page: Page, { loseReplies = 0, delayMs = 0 }: ServerOptions = {}) => {
  let posts = 0;
  let lose = loseReplies;
  const stored = new Set<string>();

  await page.route(/\/auth\/v1\//, (route) => route.fulfill(jsonResponse({ user: null })));
  await page.route(/\/rest\/v1\//, (route) => preflight(route) ?? route.fulfill(jsonResponse([])));
  await page.route(
    '**/rest/v1/v_pending_matches**',
    (route) => preflight(route) ?? route.fulfill(jsonResponse([PENDING_MATCH]))
  );
  await page.route('**/functions/v1/submit-score-report', async (route) => {
    if (preflight(route)) return;
    posts += 1;
    // The server keeps one copy of an identical pending report.
    stored.add(route.request().postData() ?? '');
    if (delayMs) await new Promise((resolve) => setTimeout(resolve, delayMs));
    if (lose > 0) {
      lose -= 1;
      return route.abort('connectionreset');
    }
    return route.fulfill(jsonResponse({ ok: true }));
  });
  await page.routeWebSocket(/supabase\.co/, (ws) => ws.close());

  return { posts: () => posts, stored: () => stored.size };
};

const dialog = (page: Page) => page.getByRole('dialog', { name: 'Report Match Score' });
const submit = (page: Page) => page.getByRole('button', { name: 'Submit Report' });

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
    await expect(
      page.getByText('We couldn’t confirm your report arrived', { exact: true })
    ).toBeVisible();
    // Not "failed": the report may be saved. The form stays, filled in.
    await expect(page.getByText("Couldn't submit score")).toHaveCount(0);
    await expect(dialog(page)).toBeVisible();
    await expect(page.getByLabel(/Your Name/)).toHaveValue('Pat Reporter');
    await shot(page, 'w1-score-reply-lost');
    expect(server.posts()).toBe(1);

    await submit(page).click();
    await expect(page.getByText('Score sent', { exact: true })).toBeVisible();
    await expect(dialog(page)).toBeHidden();
    await shot(page, 'w1-score-sent-after-lost-reply');
    expect(server.posts()).toBe(2);
    expect(server.stored()).toBe(1);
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
});
