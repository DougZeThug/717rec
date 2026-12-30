import { expect, type Page, test } from '@playwright/test';

import { FALL_2026, stubFall2026History, stubFall2026Series, teamId } from './helpers/fall2026';
import { jsonResponse } from './helpers/supabaseMocks';

/**
 * Compare with no team chosen. After Insights the page shows the closest rivalry
 * as a ticket, from the results that visit already read. On its own it shows one
 * line and never asks for those results: that read is about 0.8 MB.
 */
const [ONE, TWO] = ["Cuzzo's Clinic", 'Seize the Maize'];

/** One's six wins, Two's seven and one tie. One also won their playoff match: 7-7. */
const SERIES = Array.from({ length: 14 }, (_, index) => ({
  id: `00000000-0000-4000-8000-0000000009${String(index).padStart(2, '0')}`,
  season_id: FALL_2026,
  date: `2026-10-${String(index + 1).padStart(2, '0')}T23:00:00Z`,
  iscompleted: true,
  team1_id: teamId(ONE),
  team2_id: teamId(TWO),
  team1_game_wins: index === 13 ? 1 : 2 * (index % 2),
  team2_game_wins: index === 13 ? 1 : 2 * ((index + 1) % 2),
  winner_id: index === 13 ? null : teamId(index % 2 ? ONE : TWO),
}));

/** The league between two seasons. Returns the reads of the whole Record Book. */
const openLeague = async (page: Page) => {
  await stubFall2026History(page);
  await stubFall2026Series(page);
  const reads: string[] = [];
  await page.route(/\/rest\/v1\/matches_archive\?/, (route) => {
    const { method, url } = { method: route.request().method(), url: route.request().url() };
    // Compare's own career totals read this table too, without the dates.
    if (method === 'GET' && /select=[^&]*date/.test(url)) reads.push(url);
    return route.fulfill(jsonResponse(SERIES));
  });
  return reads;
};

/** Insights, then Help and its Compare link, all inside the app. */
const openCompareAfterInsights = async (page: Page) => {
  await page.goto('/insights');
  await expect(page.getByRole('heading', { level: 2, name: 'Rivalries' })).toBeVisible();
  const bar = page.getByRole('navigation', { name: 'Primary' });
  const menu = bar.getByRole('button', { name: 'Open menu' });
  if (await menu.isVisible()) await menu.click();
  await bar.getByRole('link', { name: 'Help' }).filter({ visible: true }).click();
  await page.locator('#main-content a[href="/compare"]').click();
  await expect(page.getByRole('heading', { level: 1, name: 'Team Comparison' })).toBeVisible();
};

const ticket = (page: Page) => page.locator('#main-content a[href*="/compare?team1="]');
const picker = (page: Page, side: string) => page.getByRole('combobox', { name: side });

for (const width of [320, 390, 1280]) {
  test(`after Insights the closest rivalry stands ready at ${width}px`, async ({ page }) => {
    const reads = await openLeague(page);
    await page.setViewportSize({ width, height: 844 });
    await openCompareAfterInsights(page);
    const before = reads.length;
    expect(before).toBeGreaterThan(0);

    await expect(ticket(page)).toHaveAccessibleName(
      `${ONE} 7–7 ${TWO} 14 decisions · 1 tie Compare`
    );
    // Nobody is chosen for the reader.
    await expect(picker(page, 'Team 1')).toHaveText('Select Team 1');
    await expect(picker(page, 'Team 2')).toHaveText('Select Team 2');
    const scrolls = await page.evaluate(
      () => document.documentElement.scrollWidth > window.innerWidth
    );
    expect(scrolls).toBe(false);

    // The first choice by hand takes the ticket away.
    await picker(page, 'Team 1').click();
    await page.getByRole('option', { name: 'Offdogs' }).click();
    await expect(ticket(page)).toHaveCount(0);
    await expect(page.getByText('Select the second team to start comparing')).toBeVisible();
    expect(reads.length).toBe(before);
  });
}

test('the ticket opens the two teams by keyboard, and Back brings it back', async ({ page }) => {
  await openLeague(page);
  await openCompareAfterInsights(page);
  await ticket(page).focus();
  await page.keyboard.press('Enter');
  await expect(page).toHaveURL(
    (url) => url.search === `?team1=${teamId(ONE)}&team2=${teamId(TWO)}`
  );
  await expect(picker(page, 'Team 1')).toHaveText(new RegExp(ONE));
  await expect(picker(page, 'Team 2')).toHaveText(new RegExp(TWO));

  // The focus stays in the page, not lost with the ticket.
  await expect(page.locator('#main-content')).toBeFocused();

  await page.goBack();
  await expect(ticket(page)).toBeVisible();
  await expect(picker(page, 'Team 1')).toHaveText('Select Team 1');
});

test('opened on its own, Compare says one line and reads no results', async ({ page }) => {
  const reads = await openLeague(page);
  await page.goto('/compare');
  await expect(page.getByText('Pick two teams to see how they match up.')).toBeVisible();
  const link = page.getByRole('link', { name: 'The closest rivalries, on Insights' });
  await expect(link).toBeVisible();
  await page.waitForLoadState('networkidle');
  expect(reads).toEqual([]);

  await link.click();
  await expect(page.getByRole('heading', { level: 2, name: 'Rivalries' })).toBeVisible();
});
