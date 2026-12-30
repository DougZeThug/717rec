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

const rivalries = (page: Page) => page.getByRole('heading', { level: 2, name: 'Rivalries' });

/** Insights, then Help and its Compare link, all inside the app. */
const openCompareAfterInsights = async (page: Page) => {
  await page.goto('/insights');
  await expect(rivalries(page)).toBeVisible();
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
  await expect(rivalries(page)).toBeFocused();
});

test.describe('the link to the closest rivalries', () => {
  test.use({ viewport: { width: 390, height: 844 }, contextOptions: { reducedMotion: 'reduce' } });

  const spotOf = (page: Page) => page.evaluate(() => Math.round(window.scrollY));
  /** In focus, near the top and under no bar. */
  const expectLanded = async (page: Page) => {
    await expect(rivalries(page)).toBeFocused();
    await expect.poll(async () => (await rivalries(page).boundingBox())?.y).toBeLessThan(150);
    const isOnTop = await rivalries(page).evaluate((heading) => {
      const { left, top } = heading.getBoundingClientRect();
      return heading.contains(document.elementFromPoint(left + 2, top + 2));
    });
    expect(isOnTop).toBe(true);
  };
  /** Compare, and the link pressed while the results of the league wait for `answer`. */
  const pressLink = async (page: Page) => {
    await openLeague(page);
    let answer: () => void = () => undefined;
    const isAnswered = new Promise<void>((resolve) => (answer = resolve));
    await page.route(/\/rest\/v1\/matches_archive\?/, async (route) => {
      await isAnswered;
      return route.fallback();
    });
    await page.goto('/compare');
    await page.getByRole('link', { name: 'The closest rivalries, on Insights' }).click();
    await expect(page.getByText('Opening the league history...')).toBeVisible();
    return answer;
  };

  for (const size of [
    { width: 320, height: 568 },
    { width: 390, height: 844 },
    { width: 1280, height: 900 },
  ]) {
    test(`lands on their heading when the edition is late (${size.width}px)`, async ({ page }) => {
      await page.setViewportSize(size);
      const answer = await pressLink(page);
      await page.waitForTimeout(600);
      answer();
      await expectLanded(page);
      await expect(page).toHaveURL(/\/insights#rivalries$/);

      await page.goBack();
      await expect(page).toHaveURL(/\/compare$/);
      await expect(ticket(page)).toBeVisible();
    });
  }

  test('does not pull a reader who moved during the load', async ({ page }) => {
    const answer = await pressLink(page);
    await page.mouse.move(200, 400);
    await page.mouse.wheel(0, 40);
    await page.waitForTimeout(200);
    const spot = await spotOf(page);
    answer();
    await expect(rivalries(page)).toBeVisible();
    await page.waitForTimeout(500);
    expect(await spotOf(page)).toBe(spot);
    await expect(rivalries(page)).not.toBeFocused();
  });

  test('opens by its address, and a reload keeps the place of the reader', async ({ page }) => {
    await openLeague(page);
    await page.goto('/insights#rivalries');
    await expectLanded(page);
    const linked = await spotOf(page);
    await page.mouse.move(200, 400);
    await page.mouse.wheel(0, 120);
    await expect.poll(() => spotOf(page)).toBe(linked + 120);
    await page.reload();
    await expect(rivalries(page)).toBeAttached();
    await expect.poll(() => spotOf(page)).toBe(linked + 120);
    await page.waitForTimeout(500);
    expect(await spotOf(page)).toBe(linked + 120);
  });

  test('stays at the top without rivalries, and when the read fails', async ({ page }) => {
    await openLeague(page);
    await page.route(/\/rest\/v1\/matches_archive\?/, (route) => route.fulfill(jsonResponse([])));
    await page.goto('/insights#rivalries');
    await expect(page.getByRole('heading', { level: 2, name: 'Champions' })).toBeVisible();
    await expect(rivalries(page)).toHaveCount(0);
    await page.waitForTimeout(300);
    expect(await spotOf(page)).toBe(0);

    await page.route(/\/rest\/v1\/matches_archive\?/, (route) =>
      route.fulfill(jsonResponse({ message: 'down' }, 500))
    );
    await page.goto('/insights?again#rivalries');
    await expect(page.getByText('The league history did not load.')).toBeVisible({
      timeout: 15_000,
    });
    expect(await spotOf(page)).toBe(0);
  });
});
