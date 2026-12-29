import AxeBuilder from '@axe-core/playwright';
import { expect, test } from '@playwright/test';

import { FALL_2026, stubFall2026Night } from './helpers/fall2026';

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
    await page.getByRole('link', { name: 'View Fall 2026 recap' }).click();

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
