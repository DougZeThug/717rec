import { expect, test } from '@playwright/test';

const SUPABASE_URL = 'https://wcitdamvochthvxvtxyb.supabase.co';
const AUTH_STORAGE_KEY = 'sb-wcitdamvochthvxvtxyb-auth-token';

const adminUser = {
  id: 'e2e-admin-user',
  aud: 'authenticated',
  role: 'authenticated',
  email: 'e2e-admin@example.com',
  app_metadata: { provider: 'email', providers: ['email'] },
  user_metadata: {},
  created_at: '2026-06-22T00:00:00.000Z',
};

const match = {
  id: 'e2e-mass-score-match-1',
  team1_id: 'e2e-team-alpha',
  team2_id: 'e2e-team-beta',
  team1_score: 0,
  team2_score: 0,
  team1_game_wins: 0,
  team2_game_wins: 0,
  winner_id: null,
  loser_id: null,
  iscompleted: false,
  date: '2026-06-22T23:00:00.000Z',
  location: 'E2E Court 1',
  season_id: 'e2e-season',
  round_number: 1,
  bracket_id: null,
  team1: { id: 'e2e-team-alpha', name: 'E2E Alpha', logo_url: null, image_url: null },
  team2: { id: 'e2e-team-beta', name: 'E2E Beta', logo_url: null, image_url: null },
};

const jsonResponse = (body: unknown, status = 200) => ({
  status,
  contentType: 'application/json',
  headers: {
    'access-control-allow-origin': '*',
    'access-control-allow-headers': 'authorization, apikey, content-type, x-client-info, prefer',
    'access-control-allow-methods': 'GET, POST, PATCH, OPTIONS',
  },
  body: JSON.stringify(body),
});

test.describe('admin mass score submission workflow', () => {
  test.beforeEach(async ({ page }) => {
    await page.addInitScript(
      ({ key, user }) => {
        const session = {
          access_token: 'e2e-access-token',
          refresh_token: 'e2e-refresh-token',
          expires_in: 3600,
          expires_at: Math.floor(Date.now() / 1000) + 3600,
          token_type: 'bearer',
          user,
        };
        window.localStorage.setItem(key, JSON.stringify(session));
      },
      { key: AUTH_STORAGE_KEY, user: adminUser }
    );

    await page.route(/\/auth\/v1\/user/, async (route) => {
      await route.fulfill(jsonResponse({ user: adminUser }));
    });

    await page.route(/\/rest\/v1\//, async (route) => {
      const request = route.request();
      if (request.method() === 'OPTIONS') {
        await route.fulfill(jsonResponse(null, 204));
        return;
      }

      await route.fulfill(jsonResponse([]));
    });

    await page.route(/\/rest\/v1\/profiles/, async (route) => {
      await route.fulfill(
        jsonResponse({
          id: adminUser.id,
          username: 'e2e_admin',
          full_name: 'E2E Admin',
          avatar_url: null,
          created_at: '2026-06-22T00:00:00.000Z',
          is_admin: true,
        })
      );
    });

    await page.route(/\/rest\/v1\/matches/, async (route) => {
      const request = route.request();
      if (request.method() === 'OPTIONS') {
        await route.fulfill(jsonResponse(null, 204));
        return;
      }

      if (request.method() === 'PATCH') {
        await route.fulfill(jsonResponse({ ...match, ...request.postDataJSON() }));
        return;
      }

      const url = new URL(request.url());
      if (url.searchParams.get('id') === `eq.${match.id}`) {
        await route.fulfill(jsonResponse(match));
        return;
      }

      await route.fulfill(jsonResponse([match]));
    });

    await page.route(/\/rest\/v1\/rpc\//, async (route) => {
      await route.fulfill(jsonResponse({ success: true }));
    });

    await page.route(/\/rest\/v1\/admin_requests/, async (route) => {
      await route.fulfill(jsonResponse([]));
    });
  });

  test('enters and submits a valid mass score without depending on other admin flows', async ({
    page,
  }) => {
    const resultSubmissions: unknown[] = [];
    page.on('request', (request) => {
      if (
        request.url().startsWith(`${SUPABASE_URL}/rest/v1/rpc/resubmit_match_result`) &&
        request.method() === 'POST'
      ) {
        resultSubmissions.push(request.postDataJSON());
      }
    });

    await page.goto('/admin/scores');

    await expect(page.getByRole('heading', { name: 'Mass Score Entry' })).toBeVisible({
      timeout: 15000,
    });
    await expect(page.getByText('E2E Alpha', { exact: true }).first()).toBeVisible();
    await expect(page.getByText('E2E Beta', { exact: true }).first()).toBeVisible();

    await page.getByTestId('score-button-2–0').click();
    await expect(page.getByRole('button', { name: 'Submit (1) Changes' })).toBeEnabled();

    // UX audit A-03: Submit must be reachable without scrolling a whole night.
    await expect(page.getByTestId('mass-score-submit-bar')).toBeInViewport();

    await page.getByRole('button', { name: 'Submit (1) Changes' }).click();

    await expect(page.getByText('Matches submitted', { exact: true })).toBeVisible();
    expect(resultSubmissions).toEqual([
      expect.objectContaining({
        p_match_id: match.id,
        p_winner_id: 'e2e-team-alpha',
        p_loser_id: 'e2e-team-beta',
        p_winner_game_wins: 2,
        p_loser_game_wins: 0,
      }),
    ]);
  });

  // UX audit A-07: switching section threw typed scores away with no warning.
  test('asks before an unsaved score is lost to another section', async ({ page }) => {
    await page.goto('/admin/scores');

    await expect(page.getByRole('heading', { name: 'Mass Score Entry' })).toBeVisible({
      timeout: 15000,
    });
    await page.getByTestId('score-button-2\u20130').click();
    await expect(page.getByRole('button', { name: 'Submit (1) Changes' })).toBeEnabled();

    const adminMenu = page.getByRole('navigation', { name: 'Admin sections' });

    // Playwright dismisses dialogs unless a handler is registered first, so
    // without this the Cancel path would pass without ever being exercised.
    let asked = '';
    page.once('dialog', async (dialog) => {
      asked = dialog.message();
      await dialog.dismiss();
    });

    await adminMenu.getByRole('button', { name: 'Divisions' }).click();

    expect(asked).toMatch(/not submitted/i);
    await expect(page).toHaveURL(/\/admin\/scores$/);
    await expect(page.getByRole('button', { name: 'Submit (1) Changes' })).toBeEnabled();

    // Accepting does leave, and the score goes with it.
    page.once('dialog', (dialog) => dialog.accept());
    await adminMenu.getByRole('button', { name: 'Divisions' }).click();

    await expect(page).toHaveURL(/\/admin\/divisions$/);
  });

  // The same work, the one way out that never asked. Back has no click to hang
  // a guard on, so the router catches it — see `UnsavedWorkBlocker`.
  test('asks before the browser Back button loses an unsaved score', async ({ page }) => {
    // Reached from inside the app, not by a second `goto`. A fresh document
    // load builds a fresh router, and a router cannot undo a history entry it
    // never created — the press would leave the page and raise the browser's
    // own warning instead, which is a different guard.
    await page.goto('/admin/divisions');
    await page
      .getByRole('navigation', { name: 'Admin sections' })
      .getByRole('button', { name: 'Scores' })
      .click();

    await expect(page).toHaveURL(/\/admin\/scores$/);
    await expect(page.getByRole('heading', { name: 'Mass Score Entry' })).toBeVisible({
      timeout: 15000,
    });
    await page.getByTestId('score-button-2\u20130').click();
    await expect(page.getByRole('button', { name: 'Submit (1) Changes' })).toBeEnabled();

    let asked = '';
    page.once('dialog', async (dialog) => {
      asked = dialog.message();
      await dialog.dismiss();
    });

    // `page.goBack()` waits for a navigation to land, and a refused one never
    // does — it would time out on the very behaviour under test. Press the
    // button without waiting and assert on what follows instead.
    await page.evaluate(() => window.history.back());

    await expect.poll(() => asked).toMatch(/not submitted/i);
    await expect(page).toHaveURL(/\/admin\/scores$/);
    await expect(page.getByRole('button', { name: 'Submit (1) Changes' })).toBeEnabled();

    // Accepting does go back, and the score goes with it.
    page.once('dialog', (dialog) => dialog.accept());
    await page.evaluate(() => window.history.back());

    await expect(page).toHaveURL(/\/admin\/divisions$/);
  });

  // Clear replaced the "Mark as final" switch (Doug, 2026-12-15): it undoes a
  // wrong tap before Submit, so nothing is written for that row.
  test('Clear undoes a wrong tap before anything is written', async ({ page }) => {
    const resultSubmissions: unknown[] = [];
    page.on('request', (request) => {
      if (
        request.url().startsWith(`${SUPABASE_URL}/rest/v1/rpc/resubmit_match_result`) &&
        request.method() === 'POST'
      ) {
        resultSubmissions.push(request.postDataJSON());
      }
    });

    await page.goto('/admin/scores');
    await expect(page.getByRole('heading', { name: 'Mass Score Entry' })).toBeVisible({
      timeout: 15000,
    });

    await page.getByTestId('score-button-2\u20130').click();
    await expect(page.getByRole('button', { name: 'Submit (1) Changes' })).toBeEnabled();
    await expect(page.getByRole('switch', { name: 'Mark as final' })).toHaveCount(0);

    await page
      .getByRole('button', { name: 'Clear unsaved score for E2E Alpha vs E2E Beta' })
      .click();

    await expect(page.getByRole('button', { name: 'Submit All Changes' })).toBeDisabled();
    await expect(page.getByTestId('score-button-2\u20130')).toHaveAttribute(
      'aria-pressed',
      'false'
    );
    expect(resultSubmissions).toEqual([]);
  });
});
