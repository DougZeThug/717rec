import AxeBuilder from '@axe-core/playwright';
import { expect, type Page, test } from '@playwright/test';

import { FALL_2026, stubFall2026Night, stubFall2026Series, teamId } from './helpers/fall2026';

/**
 * A night of a past season has no results on the Schedule. Its link goes to the
 * season on History, and the night on screen must not be lost on the way.
 */

const NIGHT = '2026-10-15';

for (const [name, viewport] of [
  ['phone', { width: 390, height: 844 }],
  ['wide', { width: 1440, height: 900 }],
] as const) {
  test(`the recap link keeps the night, and Back returns to it (${name})`, async ({ page }) => {
    await page.setViewportSize(viewport);
    await stubFall2026Night(page, NIGHT);
    await page.goto(`/schedule?date=${NIGHT}`);
    await page.getByRole('tab', { name: /completed/i }).click();
    // The words above the button say the same as the button.
    await expect(
      page.getByRole('heading', { name: 'October 15 results are in Fall 2026 history' })
    ).toBeVisible();
    await expect(page.getByText('This night has 10 results.')).toBeVisible();
    await expect(page.getByText(/No results here|not on this page/)).toHaveCount(0);
    await page.getByRole('link', { name: 'View October 15 results' }).click();

    await expect(page).toHaveURL(new RegExp(`/history\\?night=${NIGHT}#season-${FALL_2026}$`));
    const night = page.locator('details', {
      has: page.getByRole('heading', { level: 4, name: 'Thursday, October 15' }),
    });
    await expect(night).toContainText('10 results');
    await expect(night.getByRole('listitem').first()).toHaveText(/ beat .* 2–[01]$/);
    await expect(night).toContainText("Offdogs beat Cuzzo's Clinic");
    // A match of the next week, at the same hour.
    await expect(night).not.toContainText('Burning Holes');
    // The link lands on the season, so the night is on the first screen.
    await expect(night.getByRole('heading', { level: 4 })).toBeInViewport();

    const scrolls = await page.evaluate(
      () => document.documentElement.scrollWidth > window.innerWidth
    );
    expect(scrolls).toBe(false);
    const { violations } = await new AxeBuilder({ page }).include('details').analyze();
    expect(violations.map(({ id }) => id)).toEqual([]);

    // It closes, to reach the rest of the season.
    await night.getByText('Thursday, October 15').click();
    await expect(night.getByRole('listitem').first()).toBeHidden();

    await page.goBack();
    await expect(page).toHaveURL(new RegExp(`/schedule\\?.*date=${NIGHT}`));
    await expect(page.getByRole('heading', { name: 'Thursday, October 15' })).toBeVisible();
  });
}

test('a playoff night says where its results are', async ({ page }) => {
  await stubFall2026Night(page, '2026-11-12');
  await page.goto(`/history?night=2026-11-12#season-${FALL_2026}`);
  await expect(
    page.getByText('No regular-season results are stored for this night.')
  ).toBeVisible();
});

const RESULTS = 'View October 15 results';
const completed = (page: Page) => page.getByRole('tab', { name: /completed/i });
const entries = (page: Page) => page.evaluate(() => window.history.length);
const spotOf = (page: Page) => page.evaluate(() => Math.round(window.scrollY));
/** The spot the app noted for Back. It is written a frame after the scroll. */
const notedSpot = (page: Page) =>
  page.evaluate(() => {
    const spots = JSON.parse(sessionStorage.getItem('scroll_positions') ?? '{}');
    return Math.round(spots['/schedule'] ?? 0);
  });

/** The Schedule as the reader left it, with the link they pressed in focus. */
const expectSchedule = async (page: Page, y: number) => {
  await expect(completed(page)).toHaveAttribute('aria-selected', 'true');
  await expect(page.getByRole('link', { name: RESULTS })).toBeFocused();
  await expect.poll(() => spotOf(page)).toBe(y);
  const { searchParams } = new URL(page.url());
  expect([searchParams.get('date'), searchParams.get('q')]).toEqual([NIGHT, 'Offdogs']);
};

test.describe('Back from the results of a night', () => {
  test.use({ viewport: { width: 390, height: 560 } });

  for (const arrival of ['a typed address', 'the page’s own link'] as const) {
    test(`finds the tab, the search, the spot and the link again (${arrival})`, async ({
      page,
    }) => {
      await stubFall2026Night(page, NIGHT);
      if (arrival === 'a typed address') {
        await page.goto(`/schedule?date=${NIGHT}&q=Offdogs`);
      } else {
        await page.goto('/schedule');
        await page.getByRole('heading', { level: 1 }).waitFor();
        await page.evaluate((night) => {
          window.history.pushState({ key: 'own', idx: 1 }, '', `/schedule?date=${night}&q=Offdogs`);
          window.dispatchEvent(new PopStateEvent('popstate', { state: window.history.state }));
        }, NIGHT);
      }
      await completed(page).click();
      const link = page.getByRole('link', { name: RESULTS });
      await link.scrollIntoViewIfNeeded();
      await page.evaluate(() => window.scrollBy({ top: 60, behavior: 'instant' }));
      const y = await spotOf(page);
      // No reader leaves in the same frame as their scroll. A slow runner can.
      await expect.poll(() => notedSpot(page)).toBe(y);
      const before = await entries(page);

      // The keyboard, all the way.
      await link.focus();
      await page.keyboard.press('Enter');
      const night = page.getByRole('heading', { level: 4, name: 'Thursday, October 15' });
      await expect(night).toBeVisible();
      expect(await entries(page)).toBe(before + 1);

      await page.goBack();
      await expectSchedule(page, y);

      await page.goForward();
      await expect(night).toBeVisible();
      // A reload empties what the app remembers. The browser's own entries stay.
      await page.reload();
      await expect(night).toBeVisible();
      await page.goBack();
      await expectSchedule(page, y);

      await page.reload();
      await expect(completed(page)).toHaveAttribute('aria-selected', 'true');
      expect(await entries(page)).toBe(before + 1);
    });
  }

  test('a later visit on another tab does not change what Back finds', async ({ page }) => {
    await stubFall2026Night(page, NIGHT);
    await page.goto(`/schedule?date=${NIGHT}`);
    await completed(page).click();
    await page.getByRole('link', { name: RESULTS }).click();
    await expect(page).toHaveURL(/\/history/);
    await page
      .getByRole('navigation', { name: 'Main sections' })
      .getByRole('link', { name: 'Schedule' })
      .click();
    await page.getByRole('tab', { name: /timeslots/i }).click();
    await page.goBack();
    await expect(page).toHaveURL(/\/history/);
    await page.goBack();
    await expect(completed(page)).toHaveAttribute('aria-selected', 'true');
  });
});

test.describe('from a result to its match', () => {
  const openNight = async (page: Page) => {
    await page.setViewportSize({ width: 390, height: 844 });
    await stubFall2026Night(page, NIGHT);
    await stubFall2026Series(page, { again: '85367c7b' });
    await page.goto(`/history?night=${NIGHT}#season-${FALL_2026}`);
    return page.locator('details').getByRole('listitem');
  };
  const opened = (page: Page) => page.locator('[data-linked-match]');

  test('opens the match itself, also when the teams met twice that night', async ({ page }) => {
    // The dialog must not still fade in while its colours are checked.
    await page.emulateMedia({ reducedMotion: 'reduce' });
    const rows = await openNight(page);
    const pair = rows.filter({ hasText: 'Offdogs' });
    await expect(pair).toHaveText([
      "Offdogs beat Cuzzo's Clinic 2–1",
      "Cuzzo's Clinic beat Offdogs 2–0",
    ]);
    for (const [index, words] of [/W.*THU 10\.15\.26.*2–1/, /W.*THU 10\.15\.26.*2–0/].entries()) {
      const link = pair.nth(index).getByRole('link');
      await link.press('Enter');
      const dialog = page.getByRole('dialog', { name: /^Head-to-Head vs/ });
      await expect(dialog.getByText('The match you opened')).toHaveCount(1);
      await expect(opened(page)).toHaveText(words);
      await expect(opened(page)).toBeFocused();
      const { violations } = await new AxeBuilder({ page }).include('[role=dialog]').analyze();
      expect(violations.map(({ id }) => id)).toEqual([]);
      await page.goBack();
      await expect(link).toBeFocused();
    }
  });

  test('closing the list leaves plain Compare, one step from the night', async ({ page }) => {
    const rows = await openNight(page);
    await rows.first().getByRole('link').click();
    await expect(opened(page)).toBeVisible();
    await page.keyboard.press('Escape');
    await expect(page.getByRole('dialog')).toBeHidden();
    expect([...new URL(page.url()).searchParams.keys()]).toEqual(['team1', 'team2']);
    await page.goBack();
    await expect(page).toHaveURL(/\/history\?night=/);
  });

  test('has no link, and no id, for a match of a hidden team', async ({ page }) => {
    const rows = await openNight(page);
    await page.route(/\/rest\/v1\/matches_archive\?.*date=gte/, (route) =>
      route.fulfill({
        json: [
          {
            id: '11111111-0000-4000-8000-000000000000',
            date: '2026-10-15T23:30:00+00:00',
            team1_id: teamId('Offdogs'),
            team2_id: teamId('Zoo Pals'),
            winner_id: teamId('Offdogs'),
            team1_game_wins: 2,
            team2_game_wins: 0,
          },
        ],
      })
    );
    await page.reload();
    await expect(rows).toHaveText(['Offdogs beat another team 2–0']);
    await expect(rows.getByRole('link')).toHaveCount(0);
    expect(await page.locator('main').innerHTML()).not.toContain(teamId('Zoo Pals'));
  });
});
