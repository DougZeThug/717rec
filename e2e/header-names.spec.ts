import { expect, type Page, test } from '@playwright/test';

import { mockLeague, seedMemberAuth, teamNamed } from './helpers/leagueMocks';
import { seedAdminAuth, stubSupabase } from './helpers/supabaseMocks';

/**
 * The top bar on a wide screen: Teams, Schedule and Standings show their names
 * from 1024 pixels, every other link keeps its name for screen readers and as a
 * tooltip, and nothing overlaps or leaves the window, for anyone. A long user
 * name (the admin's here) used to push Search off the window at 1440.
 */
const WIDTHS = [768, 1023, 1024, 1100, 1279, 1280, 1399, 1400, 1440];
const LINKS = 'Home Teams Schedule Standings Playoffs History Messages Help Contact'.split(' ');

const VISITORS: Record<string, (page: Page) => Promise<unknown>> = {
  guest: () => Promise.resolve(),
  member: (page) => seedMemberAuth(page, teamNamed('Rail Riders')),
  admin: seedAdminAuth,
};

/** What the bar draws: its height, the names on show, and its boxes from left to right. */
const readBar = (page: Page) =>
  page.getByRole('navigation', { name: 'Primary' }).evaluate((nav) => {
    const box = (element: Element) => {
      const { left, right, width } = element.getBoundingClientRect();
      return { left, right, width };
    };
    const links = [...nav.querySelectorAll('a[title]')];
    return {
      height: nav.getBoundingClientRect().height,
      // An icon-only link keeps its name in a 1px box for screen readers.
      shown: links
        .filter((link) => box(link.querySelector('span') ?? link).width > 1)
        .map((link) => link.textContent),
      boxes: [...nav.querySelectorAll('a, button')]
        .map(box)
        .filter(({ width }) => width > 0)
        .sort((a, b) => a.left - b.left),
    };
  });

for (const [who, signIn] of Object.entries(VISITORS)) {
  test(`the top bar names its main pages and fits: ${who}`, async ({ page }) => {
    await stubSupabase(page);
    await mockLeague(page);
    await signIn(page);
    await page.setViewportSize({ width: 1440, height: 700 });
    await page.goto('/contact');
    const bar = page.getByRole('navigation', { name: 'Primary' });
    const names = who === 'admin' ? [...LINKS, 'Admin'] : LINKS;
    await expect(bar.locator('a[title]')).toHaveText(names);
    await expect(
      bar.getByRole('button', { name: who === 'guest' ? 'Sign in' : 'User menu' })
    ).toBeVisible();

    for (const width of WIDTHS) {
      await page.setViewportSize({ width, height: 700 });
      const allFrom = who === 'admin' ? 1400 : 1280;
      let expected: string[] = [];
      if (width >= 1024) expected = ['Teams', 'Schedule', 'Standings'];
      if (width >= allFrom) expected = names;
      await expect.poll(async () => (await readBar(page)).shown, `${width}px`).toEqual(expected);

      const { boxes, height } = await readBar(page);
      expect(height, `one row at ${width}px`).toBeLessThan(64);
      boxes.forEach(({ left, right }, index) => {
        // The bar's own side padding is 16px.
        expect(left, `${width}px`).toBeGreaterThanOrEqual(15);
        expect(right, `${width}px`).toBeLessThanOrEqual(width - 15);
        if (index > 0)
          expect(left, `${width}px`).toBeGreaterThanOrEqual(boxes[index - 1].right - 1);
      });
    }

    await page.setViewportSize({ width: 1024, height: 700 });
    await bar.getByRole('link', { name: 'History' }).focus();
    await expect(bar.getByRole('link', { name: 'History' })).toHaveAttribute('title', 'History');
    await page.keyboard.press('Enter');
    await expect(page).toHaveURL(/\/history$/);
  });
}
