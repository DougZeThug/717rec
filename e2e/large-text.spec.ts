import AxeBuilder from '@axe-core/playwright';
import type { Locator, Page, Route } from '@playwright/test';
import { expect, test } from '@playwright/test';

import { stubFall2026 } from './helpers/fall2026';
import { boxOf, cutText, inkBox, overlaps } from './helpers/glyphs';
import {
  fulfillRows,
  fulfillServerError,
  LEAGUE_TIME_ZONE,
  leagueTime,
  matchRow,
  mockLeague,
  SEASON,
  seedMemberAuth,
  teamNamed,
} from './helpers/leagueMocks';
import { grid, openMatch, tap } from './helpers/liveMatch';
import { jsonResponse, stubSupabase } from './helpers/supabaseMocks';

/**
 * Words that matter stay whole for a reader with large text on a small phone. One page
 * load goes through every size. Every request is answered here; nothing reaches a real
 * backend.
 */

const SOULS = 'Burning Holes & Taking Souls';
const NAMES = 'Burning Holes & Taking Names';
/** A Thursday. */
const NIGHT = '2026-12-31';
const FIRST_NIGHT = '2027-01-07';

// Reduced motion: a new size is there at once, with no half-way state to measure.
test.use({ timezoneId: LEAGUE_TIME_ZONE, contextOptions: { reducedMotion: 'reduce' } });

const preflight = (route: Route) =>
  route.request().method() === 'OPTIONS' ? route.fulfill(jsonResponse(null, 204)) : null;

const setSize = async (page: Page, width: number, text: number) => {
  await page.setViewportSize({ width, height: width === 320 ? 568 : 844 });
  await page.evaluate((percent) => {
    document.documentElement.style.fontSize = `${percent}%`;
  }, text);
};

/** Runs `check` on the open page at each phone width and text size. */
const atEachSize = async (
  page: Page,
  check: (about: string, text: number, width: number) => Promise<void>
) => {
  for (const width of [320, 390]) {
    for (const text of [100, 150, 200]) {
      await setSize(page, width, text);
      await check(`${width} px, ${text}%`, text, width);
    }
  }
};

const nothingIsCut = (part: Locator, about: string) =>
  expect.poll(() => cutText(part), { message: about }).toEqual([]);

test('the check itself: only a box that can scroll lets a reader reach hidden words', async ({
  page,
}) => {
  /** A box of 100 px that hides the rest, round a box that is wider and may scroll. */
  const cutsWith = async (inner: string, words: string) => {
    await page.setContent(
      `<div style="width: 100px; overflow: hidden"><div style="${inner}">${words}</div></div>`
    );
    return (await cutText(page.locator('body'))).length;
  };
  const words =
    '<span style="display: inline-block; width: 200px">A name of many words here</span>';
  expect(await cutsWith('width: 300px; overflow: visible', words)).toBe(1);
  // `auto` with no room to scroll, and a box that is itself half out of sight.
  expect(await cutsWith('width: 300px; overflow: auto', words)).toBe(1);
  expect(await cutsWith('width: 180px; overflow: auto; white-space: nowrap', words)).toBe(1);
  expect(await cutsWith('width: 100px; overflow: auto; white-space: nowrap', words)).toBe(0);
});

const start = async (page: Page, theme = 'light') => {
  await page.addInitScript((value) => localStorage.setItem('theme', value), theme);
  await stubSupabase(page);
  await page.routeWebSocket(/supabase\.co/, (ws) => ws.close());
};

const openAsMember = async (page: Page, path: string) => {
  const mine = { ...teamNamed('Rail Riders'), name: SOULS };
  const them = { ...teamNamed('Bag Bandits'), name: 'Happy Valley Hole Hunters' };
  await page.clock.setFixedTime(new Date(leagueTime(NIGHT, 18, 0)));
  await start(page);
  await seedMemberAuth(page, mine);
  await mockLeague(page, { matches: [matchRow(7501, mine, them, leagueTime(NIGHT, 19, 0), 1)] });
  await page.goto(path);
};

test('Join: the send button shows all its words', async ({ page }) => {
  await start(page);
  await page.goto('/join');
  const send = page.getByRole('button', { name: 'Send registration request' });
  await expect(send).toBeVisible();
  await atEachSize(page, async (about) => {
    await nothingIsCut(page.locator('form', { has: send }), about);
  });
});

test('Sign in: the buttons and the password link show all their words', async ({ page }) => {
  await start(page);
  await page.goto('/auth');
  const google = page.getByRole('button', { name: 'Google' });
  await expect(google).toBeVisible();
  await atEachSize(page, (about) => nothingIsCut(page.getByRole('main'), about));
});

test('Help and Contact: the quick links and the chosen topic show all their words', async ({
  page,
}) => {
  await start(page);
  await page.goto('/help');
  const links = page.getByRole('main').getByRole('link', { name: 'Compare' }).locator('xpath=..');
  await expect(links).toBeVisible();
  await atEachSize(page, async (about) => {
    for (const link of await links.getByRole('link').all()) await nothingIsCut(link, about);
  });
  await page.goto('/contact');
  const topic = page.getByRole('combobox', { name: 'What is this about?' });
  await expect(topic).toHaveText('General question');
  await atEachSize(page, (about) => nothingIsCut(topic, about));
});

test('Home, a visitor: the stamp stands clear of the crest', async ({ page }) => {
  await start(page);
  await mockLeague(page);
  await setSize(page, 390, 100);
  await page.goto('/');
  const hero = page.locator('section', { has: page.getByRole('heading', { level: 1 }) }).first();
  const crest = hero.getByRole('img');
  const stamp = hero.getByText('Thursday');
  await expect(stamp).toBeVisible();
  await atEachSize(page, async (about, text, width) => {
    const [crestBox, stampBox] = [await boxOf(crest), await boxOf(stamp)];
    expect(overlaps(crestBox, stampBox), about).toBe(false);
    expect(stampBox.left, about).toBeGreaterThanOrEqual(0);
    expect(stampBox.right, about).toBeLessThanOrEqual(width);
    // At normal size it is beside the crest, as printed.
    if (text === 100) expect(stampBox.top, about).toBeLessThan(crestBox.top);
    await nothingIsCut(hero, about);
  });
});

test('the footer shows both ways to write, one under the other where they need it', async ({
  page,
}) => {
  await start(page);
  await page.goto('/join');
  const footer = page.getByRole('contentinfo');
  const [mail, contact] = ['admin@717rec.com', 'Contact us'].map((name) =>
    footer.getByRole('link', { name })
  );
  await expect(mail).toBeVisible();
  await atEachSize(page, async (about) => {
    await nothingIsCut(footer, about);
    // Again until it holds: the page can still move between the two reads.
    await expect(async () => {
      const isStacked = (await boxOf(contact)).top > (await boxOf(mail)).top;
      expect(await footer.getByText('·').isVisible(), about).toBe(!isStacked);
    }).toPass({ timeout: 5000 });
  });
  await setSize(page, 390, 100);
  await expect(footer.getByText('·')).toBeVisible();
});

test('Home, a member: the whole team name and the whole Schedule link', async ({ page }) => {
  await openAsMember(page, '/');
  const link = page.getByRole('main').getByRole('link', { name: 'Schedule', exact: true });
  await expect(link).toBeVisible();
  await atEachSize(page, async (about) => {
    await nothingIsCut(page.locator('[data-hero="masthead"]'), about);
    await nothingIsCut(link.locator('..'), about);
  });
});

test.describe('the Schedule band', () => {
  const band = (page: Page) => page.locator('header', { hasText: 'Change date' });

  test('shows the label, the date and Change date whole', async ({ page }) => {
    await openAsMember(page, '/schedule');
    const date = page.getByRole('heading', { name: 'Thursday, December 31' });
    await expect(date).toBeVisible();
    await atEachSize(page, async (about, text) => {
      await nothingIsCut(band(page), about);
      const dateBox = await boxOf(date);
      for (const arrow of ['Previous league night', 'Next league night']) {
        const arrowBox = await boxOf(page.getByRole('button', { name: arrow }).locator('svg'));
        expect(overlaps(dateBox, arrowBox), `${about}, ${arrow}`).toBe(false);
      }
      const label = await boxOf(band(page).getByText('Tonight', { exact: true }));
      const action = await boxOf(page.getByRole('button', { name: 'Change date' }));
      // One under the other at large text.
      if (text === 200) expect(action.top, about).toBeGreaterThanOrEqual(label.bottom);
      expect(dateBox.top, about).toBeGreaterThanOrEqual(action.bottom);
    });
  });

  /** Between seasons. The matches answer when `reads` does: with none, or with an error. */
  const openBetweenSeasons = async (page: Page, path: string, reads: Promise<'ok' | 'failed'>) => {
    await page.clock.setFixedTime(new Date(leagueTime('2026-12-30', 12, 0)));
    await start(page);
    await mockLeague(page);
    await page.route(
      /\/rest\/v1\/seasons/,
      (route) =>
        preflight(route) ??
        fulfillRows(
          route,
          route.request().url().includes('is_active=eq.true')
            ? [{ ...SEASON, start_date: FIRST_NIGHT }]
            : []
        )
    );
    await page.route(/\/rest\/v1\/matches/, async (route) => {
      if (route.request().method() === 'OPTIONS') return preflight(route);
      return (await reads) === 'ok' ? fulfillRows(route, []) : fulfillServerError(route);
    });
    await page.goto(path);
    await expect(page.getByRole('button', { name: 'Change date' })).toBeVisible();
  };

  for (const width of [320, 390]) {
    test(`prints no date before it knows it, and does not move then (${width} px)`, async ({
      page,
    }) => {
      let answer: (how: 'ok') => void = () => undefined;
      const reads = new Promise<'ok'>((resolve) => {
        answer = resolve;
      });
      await setSize(page, width, 100);
      await openBetweenSeasons(page, '/schedule', reads);
      await page.waitForTimeout(500);
      const spoken = page.getByRole('status').filter({ hasText: /January|December/ });
      await expect(page.getByText(/12\.31|December 31/)).toHaveCount(0);
      await expect(spoken).toHaveCount(0);
      const [empty, button] = [
        await boxOf(band(page)),
        await boxOf(page.getByRole('button', { name: 'Change date' })),
      ];

      answer('ok');
      await expect(page.getByRole('heading', { name: 'Thursday, January 7' })).toBeVisible();
      await expect(page.getByText(/12\.31|December 31/)).toHaveCount(0);
      await expect(spoken).toHaveCount(1);
      expect(await boxOf(band(page))).toEqual(empty);
      expect(await boxOf(page.getByRole('button', { name: 'Change date' }))).toEqual(button);
    });
  }

  test('prints a date from the address at once', async ({ page }) => {
    await openBetweenSeasons(page, '/schedule?date=2026-11-19', new Promise(() => undefined));
    await expect(page.getByRole('heading', { name: 'Thursday, November 19' })).toBeVisible();
  });

  test('prints the next Thursday when the matches cannot be read', async ({ page }) => {
    await openBetweenSeasons(page, '/schedule', Promise.resolve('failed'));
    await expect(page.getByRole('heading', { name: 'Thursday, December 31' })).toBeVisible({
      timeout: 20_000,
    });
  });
});

test.describe('live scoring', () => {
  const save = (page: Page) => page.getByRole('button', { name: 'Save Round' });
  const top = async (item: Locator) =>
    (await boxOf(item)).top + (await item.page().evaluate(() => window.scrollY));

  test('the whole winner and its points are on screen before Save Round', async ({ page }) => {
    await openMatch(page, { teamNames: [SOULS, NAMES] });
    const result = page.getByTestId('net-preview');
    const panel = page.locator('[data-score-entry]');
    const bar = page.getByRole('navigation', { name: 'Main sections' });
    await atEachSize(page, async (about) => {
      await tap(page, SOULS, 0);
      await tap(page, NAMES, 0);
      await expect(result).toHaveText('Wash');
      const [atWash, gridAt] = [await top(save(page)), await top(grid(page, NAMES))];
      // One and two figures, for each team.
      for (const [souls, names, text] of [
        [9, 0, `${SOULS} +9`],
        [12, 0, `${SOULS} +12`],
        [0, 12, `${NAMES} +12`],
        [0, 9, `${NAMES} +9`],
      ] as const) {
        await tap(page, SOULS, souls);
        await tap(page, NAMES, names);
        await expect(result).toHaveText(text);
        await nothingIsCut(panel, `${about}, ${text}`);
        expect(await top(save(page)), `${about}, ${text}`).toBe(atWash);
        expect(await top(grid(page, NAMES)), `${about}, ${text}`).toBe(gridAt);
      }
      await expect(page.getByRole('status').filter({ hasText: 'plus 9' })).toHaveCount(1);

      // The keyboard brings the button clear of the tab bar.
      await page.evaluate(() => window.scrollTo({ top: 0, behavior: 'instant' }));
      await save(page).focus();
      await expect
        .poll(async () => (await boxOf(save(page))).bottom <= (await boxOf(bar)).top, about)
        .toBe(true);
      // And the result and the button fit over the bar together.
      await save(page).evaluate((button) =>
        button.scrollIntoView({ block: 'end', behavior: 'instant' })
      );
      expect((await boxOf(save(page))).bottom, about).toBeLessThanOrEqual((await boxOf(bar)).top);
      expect((await boxOf(result)).top, about).toBeGreaterThanOrEqual(0);
    });
  });

  test('the scores and the round history name both teams whole', async ({ page }) => {
    const league = await openMatch(page, { teamNames: [SOULS, NAMES] });
    await tap(page, SOULS, 0);
    await tap(page, NAMES, 9);
    await save(page).click();
    await expect.poll(() => league.rounds.length).toBe(1);
    const history = page.getByRole('list', { name: 'Round history' });
    await expect(history).toContainText(`${NAMES} +9`);
    const games = page.getByTestId('game-wins').locator('xpath=../..');
    const score = page.getByRole('group', { name: /^Game 1 score/ });
    const throwers = page.getByText(`${SOULS} throwing`).locator('xpath=../..');
    await atEachSize(page, async (about) => {
      for (const part of [games, throwers, history]) await nothingIsCut(part, about);
      for (const name of [SOULS, NAMES]) {
        const label = score.getByText(name, { exact: true });
        await nothingIsCut(label, about);
        // Words stay whole: no line of one or two letters in a narrow column.
        const lines = await label.evaluate(
          (element) => element.clientHeight / parseFloat(getComputedStyle(element).lineHeight)
        );
        expect(lines, `${about}, ${name}`).toBeLessThanOrEqual(4);
      }
    });
  });

  test('no result yet takes the same space, and no mark lies on a number', async ({ page }) => {
    await openMatch(page, { teamNames: ['Happy Valley Hole Hunters', SOULS] });
    await atEachSize(page, async (about) => {
      await nothingIsCut(page.locator('[data-score-entry]'), about);
      for (const score of ['3', '4', '6']) {
        const button = grid(page, SOULS).getByRole('button', { name: score, exact: true });
        const [number, mark] = [await inkBox(button), await boxOf(button.locator('span'))];
        expect(overlaps(number, mark), `${about}, ${score}`).toBe(false);
        // Above the number, with air between them.
        expect(number.top - mark.bottom, `${about}, ${score}`).toBeGreaterThanOrEqual(3);
      }
    });
    const empty = await top(save(page));
    await tap(page, SOULS, 9);
    await tap(page, 'Happy Valley Hole Hunters', 0);
    await expect(page.getByTestId('net-preview')).toHaveText(`${SOULS} +9`);
    expect(await top(save(page))).toBe(empty);
  });
});

for (const theme of ['light', 'dark']) {
  test(`Search: the marked team reads, crest and division (${theme})`, async ({ page }) => {
    await page.setViewportSize({ width: 1280, height: 800 });
    await page.addInitScript((value) => localStorage.setItem('theme', value), theme);
    await stubFall2026(page, 'Pepperoni Cheesers');
    await page.goto('/help');
    await page.getByRole('button', { name: 'Search' }).click();
    const [goHome] = await page.getByRole('option').all();
    const rowHeight = (await goHome.boundingBox())?.height;
    await page.getByRole('combobox').fill('pepperoni');
    const team = page.getByRole('option', { name: /Pepperoni Cheesers/ });
    await expect(team).toHaveAttribute('aria-selected', 'true');
    // Its initials: the made-up league has no logos.
    await expect(team).toHaveText('PCPepperoni CheesersCompetitive');
    expect((await team.boundingBox())?.height).toBe(rowHeight);
    const { violations, passes } = await new AxeBuilder({ page })
      .include('[role=option]')
      .withRules(['color-contrast'])
      .analyze();
    expect(violations).toEqual([]);
    expect(passes).toHaveLength(1);
  });
}
