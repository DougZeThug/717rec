import { expect, type Page, test } from '@playwright/test';

import { LISTED_TEAMS, stubFall2026 } from './helpers/fall2026';
import { fulfillServerError } from './helpers/leagueMocks';

/** Search in the top bar, in a real browser: every listed team, by keyboard. */

const TEAM = 'Pepperoni Cheesers';
const DESKTOP = { width: 1280, height: 800 };

const searchButton = (page: Page) => page.getByRole('button', { name: 'Search' });
const options = (page: Page) => page.getByRole('dialog', { name: 'Search' }).getByRole('option');
const typeInSearch = async (page: Page, text: string) => {
  await searchButton(page).click();
  await page.getByRole('combobox').fill(text);
};

test.describe('header Search', () => {
  test.use({ viewport: DESKTOP });

  test('opens a team past the first ten by keyboard', async ({ page }) => {
    await stubFall2026(page, TEAM);
    await page.goto('/teams');
    for (const text of ['pepperoni cheesers', 'Sweat Bandits', 'toss dbag', 'tom and tom']) {
      await typeInSearch(page, text);
      await expect(options(page).first()).toHaveAttribute('aria-selected', 'true');
      await page.keyboard.press('Escape');
      await expect(searchButton(page)).toBeFocused();
    }
    await typeInSearch(page, TEAM.toLowerCase());
    await expect(options(page).first()).toContainText(TEAM);
    await page.keyboard.press('Enter');
    await expect(page).toHaveURL(/\/teams\/pepperoni-cheesers$/);
    await expect(page.getByRole('heading', { level: 1, name: TEAM })).toBeVisible();
    // The page change keeps the focus: the closed dialog does not take it back.
    await expect(page.getByRole('dialog')).toHaveCount(0);
    await expect(page.locator('main')).toBeFocused();
  });

  test('finds each of the 27 teams by its name', async ({ page }) => {
    await stubFall2026(page, TEAM);
    await page.goto('/help');
    await searchButton(page).click();
    for (const name of LISTED_TEAMS) {
      await page.getByRole('combobox').fill(name.toLowerCase());
      await expect(options(page).first()).toContainText(name);
      await expect(options(page).first()).toHaveAttribute('aria-selected', 'true');
    }
  });

  test('gives the focus back to the link the reader was on', async ({ page }) => {
    await stubFall2026(page, TEAM);
    await page.goto('/teams');
    const link = page.getByRole('main').getByRole('link').first();
    await link.focus();
    await page.keyboard.press('Control+k');
    await expect(page.getByRole('combobox')).toBeFocused();
    await page.keyboard.press('Escape');
    await expect(link).toBeFocused();
  });

  test('says when the teams did not load, and loads them again', async ({ page }) => {
    await stubFall2026(page, TEAM);
    let isDown = true;
    await page.route(/\/rest\/v1\/v_team_details/, (route) =>
      isDown && route.request().method() !== 'OPTIONS'
        ? fulfillServerError(route)
        : route.fallback()
    );
    await page.goto('/help');
    await typeInSearch(page, TEAM);
    const dialog = page.getByRole('dialog', { name: 'Search' });
    await expect(dialog.getByRole('status')).toHaveText('The teams did not load.', {
      timeout: 15_000,
    });
    isDown = false;
    await page.keyboard.press('Enter');
    await expect(options(page).first()).toContainText(TEAM);
  });
});
