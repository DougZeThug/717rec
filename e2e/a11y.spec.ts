import AxeBuilder from '@axe-core/playwright';
import { expect, type Page, test } from '@playwright/test';

import { fulfillRows, uuid } from './helpers/leagueMocks';
import { stubSupabase } from './helpers/supabaseMocks';

// Blocking accessibility scan against key public and weekly admin routes.
// Runs as a required gate: the "Run axe a11y scan" step in
// .github/workflows/ci.yml.
//
// To silence a specific axe rule, add its id to DISABLED_RULES with a
// comment explaining why. Prefer fixing the underlying issue over disabling.
const DISABLED_RULES: string[] = [
  // e.g. 'color-contrast', // <reason> — remove by <YYYY-MM-DD>
];

const AUTH_STORAGE_KEY = 'sb-wcitdamvochthvxvtxyb-auth-token';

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

const seedAdminAuth = async (page: Page) => {
  const user = {
    id: 'e2e-a11y-admin-user',
    aud: 'authenticated',
    role: 'authenticated',
    email: 'e2e-a11y-admin@example.com',
    app_metadata: { provider: 'email', providers: ['email'] },
    user_metadata: {},
    created_at: '2026-06-22T00:00:00.000Z',
  };

  await page.addInitScript(
    ({ key, seededUser }) => {
      window.localStorage.setItem(
        key,
        JSON.stringify({
          access_token: 'e2e-access-token',
          refresh_token: 'e2e-refresh-token',
          expires_in: 3600,
          expires_at: Math.floor(Date.now() / 1000) + 3600,
          token_type: 'bearer',
          user: seededUser,
        })
      );
    },
    { key: AUTH_STORAGE_KEY, seededUser: user }
  );

  await page.route(/\/auth\/v1\/user/, async (route) => {
    await route.fulfill(jsonResponse({ user }));
  });

  await page.route(/\/rest\/v1\//, async (route) => {
    if (route.request().method() === 'OPTIONS') {
      await route.fulfill(jsonResponse(null, 204));
      return;
    }

    await route.fulfill(jsonResponse([]));
  });

  await page.route(/\/rest\/v1\/profiles/, async (route) => {
    await route.fulfill(
      jsonResponse({
        id: user.id,
        username: 'e2e_a11y_admin',
        full_name: 'E2E A11y Admin',
        avatar_url: null,
        created_at: '2026-06-22T00:00:00.000Z',
        is_admin: true,
      })
    );
  });

  await page.route(/\/rest\/v1\/rpc\//, async (route) => {
    await route.fulfill(jsonResponse(true));
  });
};

const assertNoA11yViolations = async (page: Page) => {
  const builder = new AxeBuilder({ page }).withTags(['wcag2a', 'wcag2aa']);
  if (DISABLED_RULES.length > 0) builder.disableRules(DISABLED_RULES);
  const results = await builder.analyze();
  expect(results.violations, JSON.stringify(results.violations, null, 2)).toEqual([]);
};

const routes = ['/', '/teams', '/stats', '/history', '/playoffs', '/help'];

// The app defaults to dark (`main.tsx`), so the scan above only ever saw one of
// the two themes a visitor can pick. Light is where the contrast bugs were:
// X-11 measured muted text at 4.34-4.48:1 there, under the 4.5:1 minimum.
// L2 put every colour on a token, and this is what keeps it that way.
const THEMES = ['dark', 'light'] as const;

/**
 * Seed the theme before the page's own scripts run.
 *
 * next-themes reads `localStorage.theme` and writes it to the `<html>` class
 * (`attribute="class"` in `main.tsx`), so setting the key in an init script is
 * enough — there is no need to find and press the toggle.
 */
const seedTheme = async (page: Page, theme: string) => {
  await page.addInitScript((value) => {
    window.localStorage.setItem('theme', value);
  }, theme);
};

for (const theme of THEMES) {
  for (const route of routes) {
    test(`a11y: ${route} has no WCAG 2 A/AA violations in the ${theme} theme`, async ({ page }) => {
      await seedTheme(page, theme);
      await page.goto(route, { waitUntil: 'networkidle' });

      // Without this the light run silently scans dark and passes for the
      // wrong reason, which is worse than not running it at all.
      await expect(page.locator('html')).toHaveClass(new RegExp(`\\b${theme}\\b`));

      await assertNoA11yViolations(page);
    });
  }
}

/** Two finished seasons and two teams: enough for all six stories of the offseason edition. */
const mockOffseason = async (page: Page) => {
  const seasons = ['2026-03-05', '2026-09-03'].map((start_date, i) => ({
    id: uuid(i + 1),
    name: `E2E Season ${i + 1}`,
    start_date,
  }));
  const [hawks, owls] = [uuid(11), uuid(12)];
  const row = (season: number, team_id: string, match_wins: number, power_score: number) => ({
    team_id,
    season_id: uuid(season),
    champion: team_id === hawks,
    division_name: 'Competitive',
    power_score,
    match_wins,
    match_losses: 12 - match_wins,
    game_wins: match_wins * 2,
    game_losses: 25 - match_wins * 2,
  });
  const tables: Record<string, unknown[]> = {
    seasons,
    teams: [
      { id: hawks, name: 'Harbor Hawks' },
      { id: owls, name: 'Quarry Owls' },
    ],
    team_season_stats: [
      ...[row(1, hawks, 10, 0.8), row(1, owls, 2, 0.4)],
      ...[row(2, hawks, 9, 0.7), row(2, owls, 3, 0.5)],
    ],
    matches_archive: Array.from({ length: 10 }, (_, i) => ({
      id: uuid(100 + i),
      season_id: uuid(2),
      date: `2026-09-${10 + i}T23:00:00Z`,
      team1_id: hawks,
      team2_id: owls,
      winner_id: i < 5 ? hawks : owls,
    })),
  };
  await stubSupabase(page);
  await page.route(/\/rest\/v1\/(seasons|teams|team_season_stats|matches_archive)\?/, (route) => {
    const { pathname, searchParams } = new URL(route.request().url());
    // No season is live: the reads that ask for one get no row.
    const asksForLive = searchParams.has('is_active') || searchParams.has('playoffs_active');
    return fulfillRows(route, asksForLive ? [] : tables[pathname.split('/').pop() ?? '']);
  });
};

for (const theme of THEMES) {
  test(`a11y: /insights between seasons has no violations in the ${theme} theme`, async ({
    page,
  }) => {
    await seedTheme(page, theme);
    await mockOffseason(page);
    await page.goto('/insights', { waitUntil: 'networkidle' });
    await expect(page.locator('html')).toHaveClass(new RegExp(`\\b${theme}\\b`));
    // The last story, so the scan sees the whole edition.
    await expect(page.getByRole('heading', { name: 'Close matches' })).toBeVisible();
    await assertNoA11yViolations(page);
  });
}

// Landmarks and headings are how a screen-reader user works out where they are.
// axe files these rules under "best-practice" rather than WCAG 2 A/AA, so the
// scan above never ran them; they are asked for by name instead of widening the
// tag set, which would drag in every other best-practice rule at once.
const STRUCTURE_RULES = [
  'landmark-unique',
  'landmark-no-duplicate-main',
  'landmark-main-is-top-level',
  'landmark-one-main',
  'page-has-heading-one',
  // A page with no title of its own gets one from RouteTitleFallback.
  'document-title',
  // Not 'heading-order': skipped levels inside a page are their own piece of
  // work (audit HC-03), and mixing them in here would hide landmark and h1
  // regressions behind an unrelated failure.
];

// One parameterized route is in here too. Live scoring renders six different
// branches depending on how the match loads, and five of them once left the page
// with no h1 at all — the heading lives inside the success view. A match id that
// exists in no league lands on one of the failure branches, which is exactly the
// case that used to be silent. See audit Q12 / X-08.
const LIVE_SCORING_NO_SUCH_MATCH = '/matches/00000000-0000-0000-0000-000000000000/live';

const structureRoutes = [
  ...routes,
  '/schedule',
  '/compare',
  '/insights',
  '/auth',
  '/setup-profile',
  '/forgot-password',
  '/reset-password',
  '/no-such-page',
  LIVE_SCORING_NO_SUCH_MATCH,
];

for (const route of structureRoutes) {
  test(`a11y: ${route} has one main, one h1, and named landmarks`, async ({ page }) => {
    await page.goto(route, { waitUntil: 'networkidle' });
    const results = await new AxeBuilder({ page }).withRules(STRUCTURE_RULES).analyze();
    expect(results.violations, JSON.stringify(results.violations, null, 2)).toEqual([]);
  });
}

const adminSections = [
  { id: 'timeslots', label: 'Timeslots' },
  { id: 'scores', label: 'Scores' },
  { id: 'teams', label: 'Teams' },
];

for (const section of adminSections) {
  test(`a11y: /admin ${section.label} has no detectable WCAG 2 A/AA violations`, async ({
    page,
  }) => {
    await seedAdminAuth(page);
    await page.goto(`/admin/${section.id}`, { waitUntil: 'networkidle' });
    await expect(page.getByRole('heading', { name: 'Admin Dashboard' })).toBeVisible({
      timeout: 15000,
    });
    await expect(page.getByRole('button', { name: section.label })).toBeVisible();
    await assertNoA11yViolations(page);
  });
}

// A user who has asked their operating system to reduce motion. See B-22.
test.describe('reduced motion', () => {
  test('stills animation and smooth scrolling', async ({ page }) => {
    await page.emulateMedia({ reducedMotion: 'reduce' });
    await page.goto('/');

    expect(
      await page.evaluate(() => getComputedStyle(document.documentElement).scrollBehavior)
    ).toBe('auto');

    // Probe elements rather than whatever the live page happens to be rendering,
    // so the assertion does not depend on load state.
    // getComputedStyle reports the 0.01ms override as '1e-05s'.
    const durations = await page.evaluate(() =>
      ['animate-fade-in', 'animate-fade-in-slide-up', 'animate-scale-in'].map((className) => {
        const el = document.createElement('div');
        el.className = className;
        document.body.appendChild(el);
        const duration = getComputedStyle(el).animationDuration;
        el.remove();
        return duration;
      })
    );
    for (const duration of durations) expect(duration).toBe('1e-05s');
  });

  test('keeps spinners turning, because they carry information', async ({ page }) => {
    await page.emulateMedia({ reducedMotion: 'reduce' });
    await page.goto('/');

    const spin = await page.evaluate(() => {
      const el = document.createElement('div');
      el.className = 'animate-spin';
      document.body.appendChild(el);
      const style = getComputedStyle(el);
      return { duration: style.animationDuration, iterations: style.animationIterationCount };
    });

    expect(spin).toEqual({ duration: '1s', iterations: 'infinite' });
  });

  test('leaves motion alone when no preference is set', async ({ page }) => {
    await page.emulateMedia({ reducedMotion: 'no-preference' });
    await page.goto('/');

    expect(
      await page.evaluate(() => getComputedStyle(document.documentElement).scrollBehavior)
    ).toBe('smooth');
  });
});

// The navigation menu on a narrow screen is a disclosure, not a dialog. See B-23.
test.describe('mobile navigation menu', () => {
  test.use({ viewport: { width: 390, height: 844 } });

  test('reports its state, and Escape closes it and restores focus', async ({ page }) => {
    await page.goto('/');

    const trigger = page.getByRole('button', { name: 'Open menu' });
    await expect(trigger).toHaveAttribute('aria-expanded', 'false');
    await expect(trigger).toHaveAttribute('aria-controls', 'mobile-navigation-panel');

    await trigger.click();
    const openTrigger = page.getByRole('button', { name: 'Close menu' });
    await expect(openTrigger).toHaveAttribute('aria-expanded', 'true');
    const panel = page.locator('#mobile-navigation-panel');
    await expect(panel).toBeVisible();
    // The panel fades in over 200 ms (MobileMenu.tsx). Axe reads the colours
    // mid-fade as too faint, so wait until the panel is fully opaque.
    await expect(panel).toHaveCSS('opacity', '1');

    await assertNoA11yViolations(page);

    await page.keyboard.press('Escape');
    await expect(page.getByRole('button', { name: 'Open menu' })).toBeFocused();
  });
});
