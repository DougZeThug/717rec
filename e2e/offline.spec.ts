import { expect, test } from '@playwright/test';

import { stubSupabase } from './helpers/supabaseMocks';

/**
 * UX audit X-12. Two things used to happen when the signal dropped: nothing said
 * so, and a navigation to a page whose code had not been downloaded yet
 * replaced the whole app — header and all — with a developer error that did not
 * recover when the connection came back.
 */
test.describe('offline', () => {
  test.beforeEach(async ({ page }) => {
    await stubSupabase(page);
  });

  test('says the connection is gone, and says it is back', async ({ page, context }) => {
    await page.goto('/');
    // Let every lazy piece of the page finish arriving first. Cutting the
    // network while one is still in flight is a different test — the one below
    // — and it ends in a reload, which would take this banner with it.
    await page.waitForLoadState('networkidle');
    await expect(page.getByTestId('offline-banner')).toBeHidden();

    await context.setOffline(true);
    // The finding asks for the banner within two seconds. It is event-driven,
    // so this is a ceiling rather than a wait.
    await expect(page.getByTestId('offline-banner')).toContainText(/you are offline/i, {
      timeout: 2000,
    });

    await context.setOffline(false);
    await expect(page.getByTestId('offline-banner')).toContainText(/back online/i);
  });

  test('a navigation while offline keeps the app and offers to wait', async ({ page, context }) => {
    await page.goto('/');
    await page.waitForLoadState('networkidle');

    await context.setOffline(true);
    // A link click, not `page.goto`: this has to be an in-app navigation to a
    // page whose code this visit never downloaded. A document load would fail
    // in the browser and never reach the app at all.
    await page
      .getByRole('navigation', { name: 'Primary' })
      .getByRole('link', { name: 'Standings' })
      .click();

    // The regression the audit screenshotted: the full-screen boundary with the
    // header gone. The header must survive, and the crash copy must not appear.
    await expect(page.getByRole('navigation', { name: 'Primary' })).toBeVisible();
    await expect(page.getByText(/something went wrong/i)).toBeHidden();
    await expect(page.getByTestId('offline-banner')).toBeVisible();
    await expect(page.getByRole('heading', { name: /did not download/i })).toBeVisible();

    // The half the old screen could not do: React caches a failed lazy import
    // for the life of the document, so the page only comes back by loading the
    // document again — which happens on its own, with nothing pressed.
    await context.setOffline(false);
    await expect(page.getByRole('heading', { name: /did not download/i })).toBeHidden({
      timeout: 15_000,
    });
    await expect(page).toHaveURL(/\/stats$/);
  });

  test('a page that did download still opens after one that did not', async ({ page, context }) => {
    // The idle preload starts once the page's data has been quiet for 1.5 s,
    // which is after `networkidle`. So wait for the Schedule code itself: the
    // source module under `npm run dev`, the built chunk in a production build.
    const scheduleCode = page.waitForResponse((response) =>
      /\/Schedule(?:-[\w-]+)?\.(?:tsx|js)$/.test(new URL(response.url()).pathname)
    );
    await page.goto('/');
    // Then until it and what it imports are in the document. A second import
    // of the same address shares the preload's download; it fetches nothing new.
    const scheduleUrl = (await scheduleCode).url();
    await page.evaluate((url) => import(url).then(() => undefined), scheduleUrl);
    await context.setOffline(true);

    // Playoffs is not preloaded (routePrefetch takes Teams, Schedule, History
    // and Standings), so its code is not here and this fails. Standings joined
    // the preload in the same batch as Schedule, so it may already be here.
    await page
      .getByRole('navigation', { name: 'Primary' })
      .getByRole('link', { name: 'Playoffs' })
      .click();
    await expect(page.getByRole('heading', { name: /did not download/i })).toBeVisible();

    // Schedule IS preloaded, so its code is already in the document. The
    // boundary that caught the failure sits above <Suspense> and never
    // unmounts: it used to keep the recovery panel up for the rest of the
    // visit, so the URL moved and the screen did not. Stay offline throughout —
    // going back online would reload the document and hide the fault.
    await page
      .getByRole('navigation', { name: 'Primary' })
      .getByRole('link', { name: 'Schedule' })
      .click();

    await expect(page).toHaveURL(/\/schedule$/);
    await expect(page.getByRole('heading', { name: /did not download/i })).toBeHidden();
  });
});
