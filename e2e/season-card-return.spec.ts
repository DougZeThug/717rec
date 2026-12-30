import { expect, type Locator, type Page, test } from '@playwright/test';

import {
  FALL_2026,
  fall2026Tables,
  RECREATIONAL,
  stubFall2026,
  stubFall2026Bracket,
  stubFall2026Night,
  stubFall2026Series,
  teamId,
} from './helpers/fall2026';

/**
 * A reader opens the matches behind a story one at a time and comes Back after
 * each. Every return must find the link they pressed, not only the first one.
 */

const SEIZE = 'Seize the Maize';
const CUZZO = "Cuzzo's Clinic";
const PHONE = { width: 390, height: 844 };

const spotOf = (page: Page) => page.evaluate(() => Math.round(window.scrollY));
const opened = (page: Page) => page.locator('[data-linked-match]');
const rowsOf = (page: Page, team: string) =>
  page.getByRole('article', { name: team }).getByRole('listitem').getByRole('link');

const openCard = async (page: Page, team: string, search: string) => {
  await page.goto(`/teams/${teamId(team)}${search}`);
  const rows = rowsOf(page, team);
  await expect(rows.first()).toBeVisible();
  return rows;
};

/** The address that names the season and the story, as a copied link does. */
const openPinned = async (page: Page, team: string) => {
  await openCard(page, team, '?card=last');
  const story = await page.getByLabel('What the card says').inputValue();
  return openCard(page, team, `?card=${FALL_2026}&moment=${story}`);
};

/** The reader scrolls the link to the middle. The wheel says that it is the reader. */
const toMiddle = (link: Locator) =>
  link.evaluate((row) => {
    window.dispatchEvent(new WheelEvent('wheel'));
    row.scrollIntoView({ block: 'center', behavior: 'instant' });
  });

/** The page as it was left: the address, the spot, and the pressed link in focus over the bar. */
const expectReturn = async (page: Page, link: Locator, address: string, y: number) => {
  await expect(page).toHaveURL(address);
  await expect(link).toBeFocused();
  await expect.poll(() => spotOf(page)).toBe(y);
  // The list that closed gives its focus away a moment later: it must stay here.
  await page.waitForFunction(() => document.querySelector('[role="dialog"]') === null);
  await expect(link).toBeFocused();
  const bar = await page.getByRole('navigation', { name: 'Main sections' }).boundingBox();
  const row = await link.boundingBox();
  if (!bar || !row) throw new Error('nothing to measure');
  expect(row.y + row.height).toBeLessThanOrEqual(bar.y);
};

/** Opens the match of one link and comes Back. */
const visit = async (page: Page, link: Locator, press: 'tap' | 'Enter') => {
  const href = (await link.getAttribute('href')) ?? '';
  const address = page.url();
  if (press === 'tap') await toMiddle(link);
  else await link.focus();
  const y = await spotOf(page);
  await (press === 'tap' ? link.click() : link.press('Enter'));
  await expect(opened(page)).toBeFocused();
  expect(page.url()).toContain(href);
  await page.goBack();
  await expectReturn(page, link, address, y);
};

// No glide: the spot is read right after a scroll.
test.use({ contextOptions: { reducedMotion: 'reduce' } });

for (const [name, size] of [
  ['phone', PHONE],
  ['short phone', { width: 320, height: 568 }],
] as const) {
  test.describe(`Back to the row of a match (${name})`, () => {
    test.use({ viewport: size });

    test('finds each of four rows, one after the other, and again', async ({ page }) => {
      await stubFall2026(page, SEIZE);
      await stubFall2026Series(page);
      const rows = await openCard(page, SEIZE, '?card=last');
      await expect(rows).toHaveCount(4);
      for (const index of [0, 1, 2, 3, 3, 0]) await visit(page, rows.nth(index), 'tap');
    });

    test('finds each row by keyboard, out of order, on a pinned address', async ({ page }) => {
      await stubFall2026(page, SEIZE);
      await stubFall2026Series(page);
      const rows = await openPinned(page, SEIZE);
      for (const index of [3, 1, 0, 2]) await visit(page, rows.nth(index), 'Enter');
    });
  });
}

test.describe('Back to the row of a match', () => {
  test.use({ viewport: PHONE });

  test('finds the row again after Forward, and after a reload', async ({ page }) => {
    await stubFall2026(page, SEIZE);
    await stubFall2026Series(page);
    const rows = await openCard(page, SEIZE, '?card=last');
    await visit(page, rows.nth(0), 'tap');
    await visit(page, rows.nth(2), 'tap');
    const [address, y] = [page.url(), await spotOf(page)];

    await page.goForward();
    await expect(opened(page)).toContainText('2–1');
    await page.goBack();
    await expectReturn(page, rows.nth(2), address, y);

    await page.goForward();
    await expect(opened(page)).toBeVisible();
    await page.reload();
    await expect(opened(page)).toBeVisible();
    await page.goBack();
    await expectReturn(page, rows.nth(2), address, y);
  });

  test('tells the two finals against one team apart', async ({ page }) => {
    await stubFall2026(page, CUZZO);
    await stubFall2026Series(page);
    const rows = await openCard(page, CUZZO, '?card=last');
    for (const index of [1, 0, 1]) await visit(page, rows.nth(index), 'tap');
  });

  test('gives focus to no other row when the pressed one is gone', async ({ page }) => {
    const tables = fall2026Tables(SEIZE);
    await stubFall2026(page, SEIZE, { tables });
    await stubFall2026Series(page);
    const rows = await openPinned(page, SEIZE);
    await visit(page, rows.nth(0), 'tap');
    const gone = await rows.nth(1).getAttribute('href');
    await rows.nth(1).click();
    await expect(opened(page)).toBeVisible();
    // The league corrects that match to a sweep. The reload forgets the old answer.
    const match = tables.regular.find(({ id }) => gone?.includes(id));
    Object.assign(match ?? {}, { team1_game_wins: 2, team2_game_wins: 0 });
    await page.reload();
    await expect(opened(page)).toBeVisible();
    await page.goBack();
    await expect(page.getByRole('article', { name: SEIZE })).toBeVisible();
    await expect(page.locator(`a[href="${gone}"]`)).toHaveCount(0);
    await expect(page.getByRole('article', { name: SEIZE }).locator(':focus')).toHaveCount(0);
  });

  test('a match opened by its own address closes to plain Compare', async ({ page }) => {
    await stubFall2026(page, SEIZE);
    await stubFall2026Series(page);
    const rows = await openCard(page, SEIZE, '?card=last');
    const href = (await rows.nth(1).getAttribute('href')) ?? '';
    await page.goto(href);
    await expect(opened(page)).toBeFocused();
    await page.keyboard.press('Escape');
    await expect(page.getByRole('dialog')).toBeHidden();
    await expect(page).not.toHaveURL(/match/);
  });

  test('finds the bracket link again', async ({ page }) => {
    await stubFall2026(page, 'Hole Enchilada Dogs');
    await stubFall2026Bracket(page, RECREATIONAL);
    await openCard(page, 'Hole Enchilada Dogs', '?card=last');
    const link = page.getByRole('link', { name: 'See the bracket' });
    await toMiddle(link);
    const [address, y] = [page.url(), await spotOf(page)];
    await link.click();
    await expect(page.getByRole('region', { name: /match by match$/ })).toBeVisible();
    await page.goBack();
    await expectReturn(page, link, address, y);
  });

  test('finds each result of a past night', async ({ page }) => {
    await stubFall2026Night(page, '2026-10-15');
    await stubFall2026Series(page);
    await page.goto(`/history?night=2026-10-15#season-${FALL_2026}`);
    const rows = page.locator('details').getByRole('listitem').getByRole('link');
    await expect(rows).toHaveCount(10);
    // The page has come down to the season that the address names.
    await expect.poll(() => spotOf(page)).toBeGreaterThan(0);
    for (const index of [0, 4, 2, 4]) await visit(page, rows.nth(index), 'tap');
  });
});
