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
 *    form says that nothing was sent, waits, checks the match again when the
 *    signal is back, and sends once. An edit or a stop drops that press.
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
  const messages: string[] = [];
  /** What the league holds for the match now. A test may change it. Null: removed. */
  const league = {
    match: { iscompleted: false } as Record<string, unknown> | null,
    readDelayMs: 0,
  };

  await page.route(/\/auth\/v1\//, (route) => route.fulfill(jsonResponse({ user: null })));
  await page.route(/\/rest\/v1\//, (route) => preflight(route) ?? route.fulfill(jsonResponse([])));
  await page.route(
    '**/rest/v1/v_pending_matches**',
    (route) => preflight(route) ?? route.fulfill(jsonResponse([PENDING_MATCH]))
  );
  // The form reads its match once more before it sends: no result yet.
  await page.route('**/rest/v1/matches?**', async (route) => {
    if (preflight(route)) return;
    if (league.readDelayMs) await new Promise((done) => setTimeout(done, league.readDelayMs));
    const { team1_id, team2_id, date } = PENDING_MATCH;
    await route
      .fulfill(jsonResponse(league.match ? [{ team1_id, team2_id, date, ...league.match }] : []))
      // The form can stop asking while the answer is held.
      .catch(() => undefined);
  });
  await page.route(/\/functions\/v1\/submit-score-report\?request_id=/, async (route) => {
    if (preflight(route)) return;
    posts += 1;
    messages.push((route.request().postDataJSON() as { message: string }).message);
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

  return { posts: () => posts, stored: () => stored.size, messages, league };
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
    await expect(page.getByRole('button', { name: 'Sending...' })).toBeDisabled();
    await expect(page.getByLabel(/Score Report/)).toHaveAttribute('readonly');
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
    await expect(page.getByRole('button', { name: 'Waiting for signal' })).toBeDisabled();
    await expect(dialog(page).getByRole('status')).toContainText('Offline. Report not sent.');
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

  const BEFORE = 'Rail Riders beat Drop Shots 2-0.';
  const AFTER = 'Rail Riders beat Drop Shots 2-1.';
  /** Long enough for a dropped press to go out, if it still could. */
  const reconnect = async (page: Page) => {
    await page.context().setOffline(false);
    await expect(page.getByTestId('offline-banner')).toBeHidden();
    await page.waitForTimeout(700);
  };
  const submitOffline = async (page: Page) => {
    const server = await mockServer(page);
    await openAndFill(page);
    await page.getByLabel(/Score Report/).fill(BEFORE);
    await page.waitForLoadState('networkidle');
    await page.context().setOffline(true);
    await submit(page).tap();
    await expect(dialog(page).getByRole('status')).toContainText('Offline. Report not sent.');
    return server;
  };

  test('an edit while offline drops the old report, and a new tap sends the new text once', async ({
    page,
  }) => {
    const server = await submitOffline(page);
    await page.getByLabel(/Score Report/).fill(AFTER);
    await expect(dialog(page).getByRole('status')).toContainText('You changed the report');
    await shot(page, 'w1-score-offline-edited');
    await reconnect(page);
    expect(server.messages).toEqual([]);
    await expect(page.getByLabel(/Score Report/)).toHaveValue(AFTER);

    await submit(page).tap();
    await expect(page.getByText('Score sent', { exact: true })).toBeVisible();
    expect(server.messages).toEqual([AFTER]);
  });

  test('Stop waiting keeps the text and sends nothing', async ({ page }) => {
    const server = await submitOffline(page);
    const stop = page.getByRole('button', { name: 'Stop waiting' });
    // Twice in one place: the second tap must not close the form.
    await stop.dblclick();
    await expect(dialog(page).getByRole('status')).toContainText('Stopped. Report not sent.');
    await reconnect(page);
    expect(server.messages).toEqual([]);
    await expect(page.getByLabel(/Score Report/)).toHaveValue(BEFORE);
  });

  for (const by of ['Escape', 'a swipe down'] as const) {
    test(`${by} while it waits closes the form and sends nothing`, async ({ page }) => {
      const server = await submitOffline(page);
      if (by === 'Escape') await page.keyboard.press('Escape');
      else {
        const box = await dialog(page).boundingBox();
        if (!box) throw new Error('no form');
        await page.mouse.move(box.x + box.width / 2, box.y + 20);
        await page.mouse.down();
        await page.mouse.move(box.x + box.width / 2, box.y + box.height * 0.8, { steps: 8 });
        await page.mouse.up();
      }
      await expect(dialog(page)).toBeHidden();
      await reconnect(page);
      expect(server.messages).toEqual([]);
    });
  }

  test('a signal lost during the check starts the wait again', async ({ page }) => {
    const server = await mockServer(page);
    await openAndFill(page);
    await page.getByLabel(/Score Report/).fill(BEFORE);
    await page.waitForLoadState('networkidle');
    server.league.readDelayMs = 1500;
    await submit(page).tap();
    await expect(dialog(page).getByRole('status')).toContainText('Checking this match.');
    await page.context().setOffline(true);
    await expect(dialog(page).getByRole('status')).toContainText('Offline. Report not sent.');
    server.league.readDelayMs = 0;
    server.league.match = { iscompleted: true };
    await reconnect(page);
    await expect(dialog(page).getByRole('alert')).toContainText('official result');
    expect(server.messages).toEqual([]);
  });

  test('a match moved to a later night takes no report and keeps the text', async ({ page }) => {
    const server = await mockServer(page);
    await openAndFill(page);
    const tomorrow = new Date(Date.now() + 24 * 60 * 60 * 1000).toISOString();
    server.league.match = { iscompleted: false, date: tomorrow };
    await submit(page).tap();
    await expect(dialog(page).getByRole('alert')).toContainText('This match changed');
    await expect(page.getByLabel(/Score Report/)).toHaveValue(/2-1/);
    expect(server.messages).toEqual([]);
    await shot(page, 'w1-score-match-moved');
  });

  // A removed match is a row that is gone; a postponed one has a new date.
  for (const [what, match] of [
    ['removed', null],
    ['moved to a later night', { date: new Date(Date.now() + 864e5).toISOString() }],
  ] as const) {
    test(`a match ${what} while the report waited takes no report`, async ({ page }) => {
      const server = await submitOffline(page);
      server.league.match = match;
      await reconnect(page);
      await expect(dialog(page).getByRole('alert')).toContainText('This match changed');
      await expect(dialog(page).getByRole('link', { name: 'See the schedule' })).toBeVisible();
      await expect(page.getByLabel(/Score Report/)).toHaveValue(BEFORE);
      expect(server.messages).toEqual([]);
    });
  }

  test.describe('at 200% text on a small phone', () => {
    test.use({ viewport: { width: 320, height: 568 } });

    /** Each button's words, and whether they stay inside its edges. */
    const textOutside = (page: Page) =>
      dialog(page).evaluate((form) =>
        [...form.querySelectorAll('button, a')]
          .filter((control) => (control.textContent ?? '').trim())
          .flatMap((control) => {
            const range = document.createRange();
            range.selectNodeContents(control);
            const text = range.getBoundingClientRect();
            const edge = control.getBoundingClientRect();
            const isInside =
              text.left >= edge.left &&
              text.right <= edge.right &&
              text.top >= edge.top &&
              text.bottom <= edge.bottom &&
              edge.left >= 0 &&
              edge.right <= window.innerWidth;
            return isInside ? [] : [control.textContent];
          })
      );
    const footer = async (page: Page, name: string) => {
      await dialog(page).getByRole('button').last().scrollIntoViewIfNeeded();
      expect(await textOutside(page), name).toEqual([]);
      await shot(page, `w1-footer-200-${name}`);
    };

    test('every control keeps its words inside, in each state', async ({ page }) => {
      PENDING_MATCH.team1_name = 'Burning Holes & Taking Souls of Lancaster';
      const server = await mockServer(page, { delayMs: 1500 });
      await openAndFill(page);
      await page.addStyleTag({ content: 'html { font-size: 200% !important; }' });
      await page.waitForLoadState('networkidle');
      await footer(page, 'ready');

      await page.context().setOffline(true);
      await submit(page).click();
      await expect(page.getByRole('button', { name: 'Waiting for signal' })).toBeVisible();
      await footer(page, 'offline');
      await page.getByRole('button', { name: 'Stop waiting' }).click();
      await expect(submit(page)).toBeFocused();
      await footer(page, 'stopped');
      await reconnect(page);

      server.league.readDelayMs = 1500;
      await submit(page).click();
      await expect(page.getByRole('button', { name: 'Checking' })).toBeVisible();
      await footer(page, 'checking');
      await expect(page.getByRole('button', { name: 'Sending...' })).toBeVisible();
      await footer(page, 'sending');
      await expect(dialog(page)).toBeHidden();
      server.league.readDelayMs = 0;

      await page.getByRole('button', { name: /^Send correction/ }).click();
      const correction = page.getByRole('dialog', { name: 'Send a correction' });
      await expect(correction).toBeVisible();
      server.league.match = { iscompleted: true };
      await page.getByLabel(/Your Name/).fill('Pat');
      await page.getByLabel(/Score Report/).fill(AFTER);
      await submit(page).click();
      await expect(correction.getByRole('alert')).toContainText('official result');
      const outside = await correction.evaluate((form) => form.scrollWidth - form.clientWidth);
      expect(outside).toBeLessThanOrEqual(0);
      await shot(page, 'w1-footer-200-official');
    });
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
