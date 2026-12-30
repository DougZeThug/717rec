import { expect, type Page, test } from '@playwright/test';

import { correctedFinal, stubFall2026History } from './helpers/fall2026';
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

const records = (page: Page) =>
  page.locator('section', { has: page.getByRole('heading', { level: 2, name: 'Records' }) });
/** The entry with this label, such as "Match wins". */
const recordOf = (page: Page, label: string) =>
  records(page).getByRole('listitem').filter({ hasText: label });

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
    await expect(rows.nth(2)).toContainText(
      'Swept by Corn Kitties and Here for Fireball. Beat both for the title.'
    );

    // The ten seasons still come first, with the two breaks in the run.
    await expect(page.getByRole('heading', { level: 2 }).first()).toHaveText('The top title');
    await expect(page.getByText('8 of 10 Competitive titles.')).toBeVisible();
    await expect(page.getByText(/broke the run\./)).toBeVisible();

    await expect(recordOf(page, 'Match wins')).toContainText('15');
    await expect(records(page).getByText(/Under review/u)).toHaveCount(0);

    // The way to a season card is on the team pages: no link here leads to one.
    await expect(page.locator('a[href*="card="]')).toHaveCount(0);
    const scrolls = await page.evaluate(
      () => document.documentElement.scrollWidth > window.innerWidth
    );
    expect(scrolls).toBe(false);
  }
});

test.describe('after the last Competitive final is corrected, with the season record as it was', () => {
  const REVIEW = 'Competitive result under review';

  test('Insights claims that title nowhere, and keeps the seven before it', async ({ page }) => {
    await stubFall2026History(page, { playoffRows: correctedFinal() });
    for (const size of [{ width: 320, height: 568 }, PHONE, WIDE]) {
      await page.setViewportSize(size);
      await page.goto('/insights');
      const story = champions(page);
      const rows = story.getByRole('listitem');
      await expect(rows).toHaveCount(3);
      await expect(story.getByRole('heading', { level: 3 })).toHaveText('Two ways to win it.');
      await expect(rows.nth(2)).toHaveText(REVIEW);
      await expect(story.getByText(/Cuzzo|Baggers/u)).toHaveCount(0);

      const race = page.locator('section', {
        has: page.getByRole('heading', { level: 2, name: 'The top title' }),
      });
      await expect(race.getByText(/One result is under review\./u)).toBeVisible();
      await expect(race.getByRole('listitem')).toHaveCount(10);
      await expect(race.getByRole('listitem').last()).toHaveText('Fall 2026: Under review');

      // The season record still says 15–4. The results hold 14 wins.
      await expect(recordOf(page, 'Match wins')).toContainText('14');
      await expect(recordOf(page, 'Match wins')).toContainText("Cuzzo's Clinic");
      await expect(records(page).getByText('15', { exact: true })).toHaveCount(0);
      await expect(page.getByText(/Who can stop|8 of 10|"T" Baggers took/u)).toHaveCount(0);
      const scrolls = await page.evaluate(
        () => document.documentElement.scrollWidth > window.innerWidth
      );
      expect(scrolls).toBe(false);
    }
  });

  test('Home and History do not claim it either, and it comes back by itself', async ({ page }) => {
    await stubFall2026History(page, { playoffRows: correctedFinal() });
    await page.setViewportSize(PHONE);
    await page.goto('/');
    await expect(page.getByText(REVIEW)).toBeVisible({ timeout: 20_000 });
    await expect(page.getByText("Cuzzo's Clinic did it again.")).toHaveCount(0);

    await page.goto('/history');
    await expect(page.getByText(REVIEW)).toBeVisible({ timeout: 20_000 });
    await page.getByRole('button', { name: 'Full Season Recap, Fall 2026' }).click();
    await page.getByRole('button', { name: 'Toggle Competitive teams' }).click();
    await expect(page.getByText('5-2 in the playoffs · Place under review')).toBeVisible();

    await stubFall2026History(page);
    await page.goto('/');
    await expect(page.getByText("Cuzzo's Clinic did it again.")).toBeVisible({ timeout: 20_000 });
    await expect(page.getByText(REVIEW)).toHaveCount(0);
  });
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
