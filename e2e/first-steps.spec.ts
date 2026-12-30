import AxeBuilder from '@axe-core/playwright';
import { expect, type Page, test } from '@playwright/test';

import { stubSupabase } from './helpers/supabaseMocks';

/** Help, Contact and Sign in on a phone: each thing is said once, to the right reader. */
test.use({ viewport: { width: 390, height: 844 } });

test.beforeEach(async ({ page }) => {
  await stubSupabase(page);
});

const expectReadable = async (page: Page) => {
  for (const theme of ['light', 'dark']) {
    await page.evaluate((value) => localStorage.setItem('theme', value), theme);
    await page.reload();
    await expect(page.locator('html')).toHaveClass(new RegExp(`\\b${theme}\\b`));
    await expect(page.getByRole('heading', { level: 1 })).toHaveCount(1);
    const { violations } = await new AxeBuilder({ page }).withTags(['wcag2a', 'wcag2aa']).analyze();
    expect(violations, JSON.stringify(violations, null, 2)).toEqual([]);
  }
};

test('Help tells each reader where to report a score', async ({ page }) => {
  await page.goto('/help');
  const job = page.getByRole('listitem').filter({ hasText: 'Report a score' });
  await expect(job.getByRole('term')).toHaveText(['Approved on your team', 'Everyone else']);
  await expect(job.getByRole('definition').first()).toContainText('Report final');
  await expect(job.getByRole('definition').last()).toContainText('Pending Scores');
  await expectReadable(page);
});

test('Contact starts with the topic question', async ({ page }) => {
  await page.goto('/contact');
  const main = page.getByRole('main');
  await expect(main.getByRole('heading')).toHaveText(['Contact the league']);
  await expect(main.getByRole('combobox', { name: 'What is this about?' })).toBeInViewport();
  await expect(main.getByText(/the admins, and they get an email/)).toHaveCount(1);
  await expectReadable(page);
});

test('Sign in has one way to sign up: the tab', async ({ page }) => {
  await page.goto('/auth');
  const main = page.getByRole('main');
  await expect(main.getByText('Sign up', { exact: true })).toHaveCount(1);
  await expect(main.getByText(/have an account/)).toHaveCount(0);
  await main.getByRole('tab', { name: 'Sign up' }).click();
  await expect(main.getByRole('tab', { name: 'Sign up' })).toHaveAttribute('aria-selected', 'true');
  await main.getByRole('tab', { name: 'Sign in' }).click();
  await expect(main.getByRole('button', { name: 'Sign in', exact: true })).toBeVisible();
  await expectReadable(page);
});
