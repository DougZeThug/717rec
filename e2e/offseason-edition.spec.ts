import { expect, type Page, test } from '@playwright/test';

import { stubFall2026History } from './helpers/fall2026';
import { jsonResponse } from './helpers/supabaseMocks';

/**
 * The champions of the offseason edition, in a real browser, from Fall 2026 as
 * stored: each division gets one line that says how its title was won, by the
 * same rules as the season cards.
 */

const PHONE = { width: 390, height: 844 };
const WIDE = { width: 1440, height: 900 };

const champions = (page: Page) =>
  page.locator('section', { has: page.getByRole('heading', { level: 2, name: 'Champions' }) });

test('gives every champion one line, after the ten seasons', async ({ page }) => {
  await stubFall2026History(page);
  for (const size of [PHONE, WIDE]) {
    await page.setViewportSize(size);
    await page.goto('/insights');
    const story = champions(page);
    await expect(story.getByRole('heading', { level: 3 })).toHaveText('Three ways to win it.');
    const rows = story.getByRole('listitem');
    await expect(rows).toHaveCount(3);
    await expect(rows.nth(0)).toContainText('Two finals for title No. 8.');
    await expect(rows.nth(1)).toContainText('Seeded seventh. Four sweeps, then a 2–1 final.');
    await expect(rows.nth(2)).toContainText('Swept by both. Beat both for the title.');

    // The ten seasons still come first, with the two breaks in the run.
    await expect(page.getByRole('heading', { level: 2 }).first()).toHaveText('The top title');
    await expect(page.getByText('8 of 10 Competitive titles.')).toBeVisible();
    await expect(page.getByText(/broke the run\./)).toBeVisible();

    // The season cards are still a pilot: no link here leads to one.
    await expect(page.locator('a[href*="card="]')).toHaveCount(0);
    const scrolls = await page.evaluate(
      () => document.documentElement.scrollWidth > window.innerWidth
    );
    expect(scrolls).toBe(false);
  }
});

test('says only what the record holds when the results cannot be read', async ({ page }) => {
  await stubFall2026History(page);
  await page.route(/\/rest\/v1\/participant\?/, (route) =>
    route.fulfill(jsonResponse({ message: 'down' }, 500))
  );
  await page.goto('/insights');
  const rows = champions(page).getByRole('listitem');
  await expect(rows.nth(0)).toContainText('Kept the title · 8th on record', { timeout: 15_000 });
  await expect(rows.nth(1)).toContainText('First title on record');
});
