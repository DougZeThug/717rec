import AxeBuilder from '@axe-core/playwright';
import { expect, type Page, test } from '@playwright/test';

import {
  FALL_2026,
  RECREATIONAL,
  stubFall2026,
  stubFall2026Bracket,
  teamId,
} from './helpers/fall2026';
import { fulfillRows } from './helpers/leagueMocks';

/**
 * A finished bracket in a real browser: the result comes first, then the matches
 * of the champion or of the team in the address, then the drawing. The results
 * are the Recreational bracket of Fall 2026 as stored.
 */

const DOGS = 'Hole Enchilada Dogs';
const KITTIES = 'Corn Kitties';
const FIREBALL = 'Here for Fireball';
const PHONE = { width: 390, height: 844 };
const WIDE = { width: 1280, height: 800 };

const BRACKET = `/playoffs?season=${FALL_2026}&bracket=${RECREATIONAL}`;
const headline = (page: Page) => page.getByRole('heading', { name: `${DOGS} take the title.` });
const final = (page: Page) => page.getByText(`Beat ${FIREBALL} 2–1 in the grand final.`);
const pathOf = (page: Page, team: string) =>
  page.getByRole('region', { name: `${team}, match by match` });
const picker = (page: Page) => page.getByLabel('Show another team');
const drawing = (page: Page) => page.getByRole('region', { name: /^Playoff Bracket/ });

const stub = async (page: Page, stored?: { wb_champion_id: string | null }) => {
  await stubFall2026(page, DOGS);
  await stubFall2026Bracket(page, RECREATIONAL, stored);
  // Two seasons, so the season picker takes its place above the bracket.
  await page.route(/\/rest\/v1\/seasons\?(?!.*active=eq)/, (route) =>
    route.request().method() === 'OPTIONS'
      ? route.fallback()
      : fulfillRows(route, [
          { id: FALL_2026, name: 'Fall 2026', start_date: '2026-10-01', is_archived: true },
          { id: 'older', name: 'Summer 2 2026', start_date: '2026-08-01', is_archived: true },
        ])
  );
};

/** The first screen ends where the phone's tab bar starts. */
const foldOf = (page: Page) =>
  page.evaluate(() => {
    const bar = document.elementFromPoint(innerWidth / 2, innerHeight - 4)?.closest('nav');
    return bar ? bar.getBoundingClientRect().top : innerHeight;
  });

/** Every word of these texts that is broken over two lines, or that leaves the screen. */
const cutWords = (page: Page, selector: string) =>
  page.locator(selector).evaluateAll((elements) =>
    elements.flatMap((element) => {
      const walker = document.createTreeWalker(element, NodeFilter.SHOW_TEXT);
      const cut: string[] = [];
      for (let node = walker.nextNode(); node; node = walker.nextNode()) {
        for (const word of (node.textContent ?? '').matchAll(/\S+/g)) {
          const range = document.createRange();
          range.setStart(node, word.index);
          range.setEnd(node, word.index + word[0].length);
          const rects = [...range.getClientRects()];
          const isWhole = rects.length === 1 && rects[0].left >= 0 && rects[0].right <= innerWidth;
          if (!isWhole) cut.push(word[0]);
        }
      }
      return cut;
    })
  );

for (const [name, viewport] of [
  ['a phone', PHONE],
  ['a wide screen', WIDE],
] as const) {
  test.describe(`a finished bracket on ${name}`, () => {
    test.use({ viewport });

    test('leads with the champion and the final, on a direct visit and after a reload', async ({
      page,
    }) => {
      await stub(page);
      await page.goto(BRACKET);
      for (const visit of ['direct', 'reload']) {
        if (visit === 'reload') await page.reload();
        await expect(headline(page)).toBeVisible();
        const lead = await final(page).boundingBox();
        expect((lead?.y ?? Infinity) + (lead?.height ?? 0)).toBeLessThan(await foldOf(page));

        const path = page.getByRole('region', { name: 'Match by match' });
        await expect(path.getByRole('listitem')).toHaveText([
          /Winners Semi-Final: beat Corn Kitties 2–0\./,
          /Winners Final: beat Here for Fireball 2–0\./,
          /Grand Final: beat Here for Fireball 2–1\./,
        ]);
        await expect(picker(page)).toHaveValue('');
        await expect(page.getByText('Tournament Champion')).toHaveCount(0);
      }

      // The drawing is one press away, and a line above it says when it goes on
      // past the edge. This one fits a wide screen.
      await page.emulateMedia({ reducedMotion: 'reduce' });
      await page.getByRole('button', { name: 'Full bracket' }).click();
      await expect(page.getByRole('heading', { name: 'Full bracket' })).toBeFocused();
      await expect(drawing(page)).toBeInViewport();
      const hint = page.getByText(/^Swipe.* to see later rounds/);
      if (viewport === WIDE) {
        await expect(hint).toHaveCount(0);
        return;
      }
      await expect(hint).toBeInViewport();
      const [line, box] = await Promise.all([hint.boundingBox(), drawing(page).boundingBox()]);
      expect((line?.y ?? 0) + (line?.height ?? 0)).toBeLessThanOrEqual((box?.y ?? 0) + 1);
      await drawing(page).evaluate((element) => element.scrollBy({ left: 200 }));
      await expect(hint).toBeHidden();
      expect((await drawing(page).boundingBox())?.y).toBeCloseTo(box?.y ?? 0, 0);
    });

    test('honors the team of a season card, changes teams in place, and Back leaves', async ({
      page,
    }) => {
      await stub(page);
      await page.goto(`/teams/${teamId(DOGS)}?card=last`);
      const link = page.getByRole('link', { name: 'See the bracket' });
      await expect(link).toBeVisible();
      const card = page.url();
      await link.click();
      await expect(pathOf(page, DOGS)).toBeVisible();
      await expect(headline(page)).toHaveCount(0);
      await expect(picker(page)).toHaveValue(teamId(DOGS));
      expect((await picker(page).boundingBox())?.height).toBeGreaterThanOrEqual(44);

      await picker(page).evaluate((element) =>
        element.scrollIntoView({ block: 'center', behavior: 'instant' })
      );
      await picker(page).focus();
      const y = await page.evaluate(() => scrollY);
      await picker(page).selectOption({ label: KITTIES });
      await expect(pathOf(page, KITTIES).getByRole('listitem')).toHaveText([
        /Winners Semi-Final: lost to Hole Enchilada Dogs 0–2\./,
        /Losers Round 2: lost to Double Trouble 0–2\./,
      ]);
      await expect(page).toHaveURL(new RegExp(`&team=${teamId(KITTIES)}$`));
      await expect(picker(page)).toBeFocused();
      expect(await page.evaluate(() => scrollY)).toBe(y);

      // The chosen team is in the address, so a reload keeps it.
      await page.reload();
      await expect(pathOf(page, KITTIES)).toBeVisible();

      await picker(page).focus();
      await picker(page).selectOption({ label: 'The champion' });
      await expect(headline(page)).toBeVisible();
      await expect(page).toHaveURL(new RegExp(`${RECREATIONAL}$`));
      await expect(picker(page)).toBeFocused();

      await page.goBack();
      await expect(page).toHaveURL(card);
    });
  });
}

/** After the page is there: a script that runs before it has no page to change yet. */
const enlargeText = async (page: Page) => {
  await page.evaluate(() => {
    document.documentElement.style.fontSize = '200%';
  });
  await expect(page.locator('html')).toHaveCSS('font-size', '32px');
};

test.describe('the first screen of a finished bracket', () => {
  test('names the champion, the other team and the score on a small phone', async ({ page }) => {
    await page.setViewportSize({ width: 320, height: 568 });
    await stub(page);
    await page.goto(BRACKET);
    await expect(headline(page)).toBeVisible();
    const fold = await foldOf(page);
    for (const words of [headline(page), page.getByText('2–1', { exact: true }).first()]) {
      const box = await words.boundingBox();
      expect((box?.y ?? Infinity) + (box?.height ?? 0)).toBeLessThan(fold);
    }
  });

  test('keeps names whole with text at 200%', async ({ page }) => {
    await stub(page);
    for (const viewport of [PHONE, { width: 320, height: 568 }]) {
      await page.setViewportSize(viewport);
      await page.goto(BRACKET);
      await expect(headline(page)).toBeVisible();
      await enlargeText(page);
      await page.evaluate(() => document.fonts.ready);
      const names = 'h3.paper-title, .paper-panel-head b, section li p.font-medium';
      expect(await cutWords(page, names)).toEqual([]);
    }
  });

  test('keeps the drawing still when a hint of two lines goes away', async ({ page }) => {
    await page.setViewportSize({ width: 320, height: 568 });
    await stub(page);
    await page.goto(BRACKET);
    await expect(headline(page)).toBeVisible();
    await enlargeText(page);
    await page.getByRole('button', { name: 'Full bracket' }).click();
    const hint = page.getByText(/^Swipe.* to see later rounds/);
    await expect(hint).toBeVisible();
    // Taller than its smallest height (2.25rem): the words take more than one line.
    const tall = (await hint.boundingBox())?.height ?? 0;
    expect(tall).toBeGreaterThan(73);
    await drawing(page).evaluate((element) => element.scrollBy({ left: 200 }));
    await expect(hint).toBeHidden();
    expect((await hint.boundingBox())?.height).toBe(tall);
  });

  for (const theme of ['light', 'dark']) {
    test(`reads well on the ${theme} page`, async ({ page }) => {
      await page.setViewportSize(PHONE);
      await page.addInitScript((value) => localStorage.setItem('theme', value), theme);
      await stub(page);
      await page.goto(BRACKET);
      await expect(headline(page)).toBeVisible();
      await expect(page.locator('html')).toHaveClass(new RegExp(theme));
      const { violations } = await new AxeBuilder({ page })
        .include('.paper-bracket')
        .exclude('.brackets-viewer')
        .withTags(['wcag2a', 'wcag2aa'])
        .analyze();
      expect(violations.map(({ id }) => id)).toEqual([]);
    });
  }
});

test('names no champion when the bracket and its final disagree', async ({ page }) => {
  await page.setViewportSize(PHONE);
  await stub(page, { wb_champion_id: teamId(FIREBALL) });
  await page.goto(BRACKET);
  await expect(page.getByText('The result is under review.')).toBeVisible();
  await expect(drawing(page)).toBeVisible();
  await expect(page.getByText(/take the title|Tournament Champion/)).toHaveCount(0);

  await picker(page).selectOption({ label: DOGS });
  await expect(pathOf(page, DOGS)).toBeVisible();
  await expect(page.getByText('The result is under review.')).toBeVisible();
});
