import { expect, type Page, test } from '@playwright/test';

import { LISTED_TEAMS, stubFall2026 } from './helpers/fall2026';

/** "Find a team" on the Teams page of a phone: a reader who knows only the name. */

const TEAM = 'Wrong Hole';
const PHONE = { width: 390, height: 844 };

const main = (page: Page) => page.locator('#main-content');
const field = (page: Page) => page.getByRole('searchbox', { name: 'Find a team' });
const status = (page: Page) => main(page).getByRole('status');
/** The names on the cards, top to bottom. */
const names = (page: Page) =>
  main(page).getByRole('link').filter({ visible: true }).getByRole('heading', { level: 3 });
const card = (page: Page, name: string) => main(page).getByRole('link', { name, exact: true });
const historyLength = (page: Page) => page.evaluate(() => window.history.length);

/** Where the page stands, once a division that opens or closes has stopped moving it. */
const spotAtRest = async (page: Page) => {
  const spot = () =>
    page.evaluate(() => `${window.scrollY} ${document.documentElement.scrollHeight}`);
  let last = '';
  await expect.poll(async () => last === (last = await spot()), { intervals: [400] }).toBe(true);
  return page.evaluate(() => window.scrollY);
};

const openTeams = async (page: Page, address = '/teams') => {
  await stubFall2026(page, TEAM);
  await page.goto(address);
  await expect(names(page).first()).toBeVisible();
};

test.describe('on a phone', () => {
  test.use({ viewport: PHONE, contextOptions: { reducedMotion: 'reduce' } });

  test('finds each of the 27 teams by its name', async ({ page }) => {
    await openTeams(page);
    expect(LISTED_TEAMS).toHaveLength(27);
    for (const name of LISTED_TEAMS) {
      await field(page).fill(name.toLowerCase());
      await expect(names(page).first()).toHaveText(name);
    }
  });

  test('finds a team by a part of its name, and without its marks', async ({ page }) => {
    await openTeams(page);
    for (const [text, name] of [
      ['t baggers', '"T" Baggers'],
      ['toss dbag', 'Toss D.Bag'],
      ['tom and tom', 'Tom & Tom'],
      ['cheesers', 'Pepperoni Cheesers'],
      ['WRONG', TEAM],
    ]) {
      await field(page).fill(text);
      await expect(names(page).first()).toHaveText(name);
    }
  });

  test('opens the team, and Back finds the search and the place again', async ({ page }) => {
    await page.setViewportSize({ width: 390, height: 500 });
    await openTeams(page);
    const entries = await historyLength(page);
    await field(page).pressSequentially('hole');
    await expect(page).toHaveURL(/\/teams\?q=hole$/);
    expect(await historyLength(page)).toBe(entries);
    await expect(status(page)).toHaveText(`${await names(page).count()} teams found`);

    // Enter only puts the keyboard away.
    await field(page).press('Enter');
    await expect(field(page)).not.toBeFocused();
    await expect(page).toHaveURL(/\/teams\?q=hole$/);

    await card(page, TEAM).scrollIntoViewIfNeeded();
    await expect.poll(() => page.evaluate(() => window.scrollY)).toBeGreaterThan(0);
    const y = await page.evaluate(() => window.scrollY);
    const found = await names(page).allTextContents();
    await card(page, TEAM).click();
    await expect(page.getByRole('heading', { level: 1, name: TEAM })).toBeVisible();
    await page.goBack();
    await expect(field(page)).toHaveValue('hole');
    await expect(names(page)).toHaveText(found);
    await expect(card(page, TEAM)).toBeFocused();
    await expect.poll(() => page.evaluate(() => window.scrollY)).toBe(y);
  });

  test('keeps the view, and shows it again when the text is cleared', async ({ page }) => {
    await openTeams(page);
    const intermediate = main(page).getByRole('button', { name: /^Intermediate Division/ });
    await intermediate.click();
    await spotAtRest(page);
    const before = await names(page).allTextContents();

    // Found in every division, not only in the open one.
    await field(page).fill('offdogs');
    await expect(names(page)).toHaveText('Offdogs');
    await expect(status(page)).toHaveText('1 team found');
    await expect(intermediate).toBeHidden();
    await page.getByRole('button', { name: 'Clear search' }).click();
    await expect(field(page)).toBeFocused();
    await expect(field(page)).toHaveValue('');
    await expect(names(page)).toHaveText(before);
    await expect(status(page)).toBeEmpty();
    await expect(page).toHaveURL(/\/teams$/);
  });

  test('Back from a team finds the division that was open', async ({ page }) => {
    await openTeams(page);
    const intermediate = main(page).getByRole('button', { name: /^Intermediate Division/ });
    await intermediate.click();
    await spotAtRest(page);
    await card(page, TEAM).focus();
    const y = await spotAtRest(page);
    await card(page, TEAM).press('Enter');
    await expect(page.getByRole('heading', { level: 1, name: TEAM })).toBeVisible();
    await page.goBack();
    await expect(intermediate).toHaveAttribute('aria-expanded', 'true');
    await expect(card(page, TEAM)).toBeFocused();
    await expect.poll(() => page.evaluate(() => window.scrollY)).toBe(y);
  });

  test('says so when no team matches, and the tab starts again', async ({ page }) => {
    await openTeams(page);
    await field(page).fill('Zoo Pals');
    await expect(status(page)).toHaveText('No team matches “Zoo Pals”.');
    await expect(names(page)).toHaveCount(0);
    await main(page).getByRole('button', { name: 'Clear search' }).last().click();
    await expect(names(page).first()).toBeVisible();

    await field(page).fill('wrong');
    await expect(names(page).first()).toHaveText(TEAM);
    const tabs = page.getByRole('navigation', { name: 'Main sections' });
    await tabs.getByRole('link', { name: 'Teams' }).click();
    await expect(page).toHaveURL(/\/teams$/);
    await expect(field(page)).toHaveValue('');
    await page.goBack();
    await expect(field(page)).toHaveValue('wrong');
    await expect(names(page).first()).toHaveText(TEAM);
  });

  test('is easy to tap, and does not make an iPhone zoom', async ({ page }) => {
    for (const width of [320, 390]) {
      await page.setViewportSize({ width, height: 844 });
      await openTeams(page, '/teams?q=wrong%20hole');
      await expect(field(page)).toHaveValue('wrong hole');
      await expect(field(page)).toHaveCSS('font-size', '16px');
      for (const part of [field(page), page.getByRole('button', { name: 'Clear search' })]) {
        const box = await part.boundingBox();
        expect(Math.min(box?.width ?? 0, box?.height ?? 0)).toBeGreaterThanOrEqual(43);
      }
    }
  });
});

test.describe('on a wide screen', () => {
  test.use({ viewport: { width: 1280, height: 900 } });

  test('Search is in the header, and a link with a query still works', async ({ page }) => {
    await openTeams(page);
    await expect(field(page)).toHaveCount(0);
    await openTeams(page, '/teams?q=toss%20dbag');
    await expect(names(page).first()).toHaveText('Toss D.Bag');
    await field(page).fill('');
    await expect(names(page)).toHaveCount(LISTED_TEAMS.length);
    await expect(field(page)).toBeFocused();
  });
});
