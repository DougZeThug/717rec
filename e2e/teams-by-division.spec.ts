import { expect, test } from '@playwright/test';

import { DIVISIONS, mockLeague, TEAMS } from './helpers/leagueMocks';
import { seedAdminAuth, stubSupabase } from './helpers/supabaseMocks';

/**
 * The Teams page on a wide screen. Under a division's own heading a card does
 * not print that division again (a screen reader still gets it). All Teams has
 * no headings, so every card keeps its tag there. The "..." menu is for admins:
 * for a guest it held only the link the card already is.
 */
test.use({ viewport: { width: 1280, height: 900 } });

for (const style of ['Grid', 'List']) {
  test(`${style}: the division shows once, in the heading or on the card`, async ({ page }) => {
    await stubSupabase(page);
    await mockLeague(page);
    await page.goto('/teams');
    await page.getByRole('button', { name: style, exact: true }).click();
    const main = page.locator('#main-content');
    const tags = main.locator('.paper-tag');
    await expect(tags).toHaveCount(TEAMS.length);

    await page.getByRole('button', { name: 'By Division' }).click();
    const [division] = DIVISIONS;
    const heading = main.getByRole('button', { name: new RegExp(`^${division.name} Division`) });
    await expect(heading).toHaveAttribute('aria-expanded', 'true');
    await expect(tags).toHaveCount(0);
    const teams = TEAMS.filter((team) => team.division_id === division.id);
    await expect(main.locator('.sr-only', { hasText: division.name })).toHaveCount(teams.length);

    // A guest has no menu; the name is the link to the team.
    await expect(main.getByRole('button', { name: /^(Open menu|More for)/ })).toHaveCount(0);
    await main.getByRole('link', { name: teams[0].name }).click();
    await expect(page).toHaveURL(/\/teams\/.+/);
  });
}

test('an admin keeps Edit and Delete on every card', async ({ page }) => {
  await stubSupabase(page);
  await mockLeague(page);
  await seedAdminAuth(page);
  await page.goto('/teams');
  const menus = page.locator('#main-content').getByRole('button', { name: 'Open menu' });
  await expect(menus).toHaveCount(TEAMS.length);
  await menus.first().click();
  await expect(page.getByRole('menuitem')).toHaveText([/Edit/, /Delete/, /View Details/]);
});
