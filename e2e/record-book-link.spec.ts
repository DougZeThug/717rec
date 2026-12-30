import { expect, type Page, test } from '@playwright/test';

import { stubFall2026History } from './helpers/fall2026';

/** "Open the Record Book" on Insights, and the address it has: the book is open there. */

const DESKTOP = { width: 1280, height: 800 };
const PHONE = { width: 390, height: 844 };
const SHORT_PHONE = { width: 320, height: 568 };

const book = (page: Page) => page.getByRole('button', { name: /League Record Book/ });

/** Open, in focus, in full view and under no bar. */
const expectOpenBook = async (page: Page) => {
  await expect(book(page)).toHaveAttribute('aria-expanded', 'true');
  await expect(book(page)).toBeFocused();
  await expect(page.getByRole('heading', { name: 'Most championships' })).toBeVisible();
  await expect(book(page)).toBeInViewport({ ratio: 1 });
  const isOnTop = await book(page).evaluate((button) => {
    const { left, top, width } = button.getBoundingClientRect();
    return button.contains(document.elementFromPoint(left + width / 2, top + 2));
  });
  expect(isOnTop).toBe(true);
};

for (const [name, viewport] of [
  ['phone', PHONE],
  ['short phone', SHORT_PHONE],
  ['desktop', DESKTOP],
] as const) {
  test.describe(`the Record Book link (${name})`, () => {
    test.use({ viewport, contextOptions: { reducedMotion: 'reduce' } });

    test('opens the book from Insights, and keeps it on a reload and Back', async ({ page }) => {
      await stubFall2026History(page);
      await page.goto('/insights');
      const link = page.getByRole('link', { name: 'Open the Record Book' });
      await link.click();
      await expectOpenBook(page);
      await page.reload();
      await expectOpenBook(page);
      await page.goBack();
      await expect(page).toHaveURL(/\/insights$/);
      await expect(link).toBeFocused();
      await page.goForward();
      await expect(book(page)).toHaveAttribute('aria-expanded', 'true');
    });

    test('a reload of its own address keeps the place the reader scrolled to', async ({ page }) => {
      await stubFall2026History(page);
      await page.goto('/history#record-book');
      await expectOpenBook(page);
      const linked = await page.evaluate(() => window.scrollY);
      await page.mouse.move(viewport.width / 2, viewport.height / 2);
      await page.mouse.wheel(0, 500);
      await expect.poll(() => page.evaluate(() => window.scrollY)).toBe(linked + 500);
      await page.reload();
      await expect(book(page)).toHaveAttribute('aria-expanded', 'true');
      await expect.poll(() => page.evaluate(() => window.scrollY)).toBe(linked + 500);
      // The link's own scroll would come a moment later.
      await page.waitForTimeout(500);
      expect(await page.evaluate(() => window.scrollY)).toBe(linked + 500);
    });

    test('opens the book from its own address, and leaves it closed by hand', async ({ page }) => {
      await stubFall2026History(page);
      await page.goto('/history#record-book');
      await expectOpenBook(page);
      await book(page).click();
      await expect(book(page)).toHaveAttribute('aria-expanded', 'false');
      await page.reload();
      await expect(book(page)).toHaveAttribute('aria-expanded', 'false');
      // Back from another page does not open it again either.
      await page.getByRole('navigation', { name: 'Primary' }).getByRole('link').first().click();
      await expect(page).toHaveURL(/\/$/);
      await page.goBack();
      await expect(book(page)).toHaveAttribute('aria-expanded', 'false');
    });
  });
}

test('plain History keeps the book closed and starts at the top', async ({ page }) => {
  await stubFall2026History(page);
  await page.goto('/history');
  await expect(book(page)).toHaveAttribute('aria-expanded', 'false');
  await expect(book(page)).not.toBeFocused();
  expect(await page.evaluate(() => window.scrollY)).toBe(0);
});
