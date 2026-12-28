import { readFileSync } from 'node:fs';

import { expect, type Page, test } from '@playwright/test';

import { FALL_2026, fall2026Tables, findMatch, stubFall2026, teamId } from './helpers/fall2026';

/**
 * The link the three pilot teams get, in a real browser: what the first screen
 * shows, how a choice gets into the address, and what leaves the page. The
 * results are Fall 2026 as stored.
 */

const CUZZO = "Cuzzo's Clinic";
const DOGS = 'Hole Enchilada Dogs';
const KITTIES = 'Corn Kitties';

const PHONE = { width: 390, height: 844 };
const WIDE = { width: 1440, height: 900 };

const openCard = async (page: Page, team: string, search = '?card=last') => {
  await page.goto(`/teams/${teamId(team)}${search}`);
  const card = page.getByRole('article', { name: team });
  await expect(card).toBeVisible();
  return card;
};
const picker = (page: Page) => page.getByLabel('What the card says');
const params = (page: Page) => Object.fromEntries(new URL(page.url()).searchParams);

test.describe('the story', () => {
  test('tells the two finals of a bracket reset apart', async ({ page }) => {
    await page.setViewportSize(PHONE);
    await stubFall2026(page, CUZZO);
    const card = await openCard(page, CUZZO);
    await expect(card.getByText('Eight titles. This one took two finals.')).toBeVisible();
    await expect(card.getByRole('listitem')).toHaveText([
      /Grand Final: beat "T" Baggers 2–0\. Forced the reset\./,
      /Bracket reset: beat "T" Baggers 2–0\. Won the title\./,
    ]);
    // The story and its evidence are in the first screen, over the bottom bar.
    const bar = await page.getByRole('navigation', { name: 'Main sections' }).boundingBox();
    const last = await card.getByRole('listitem').last().boundingBox();
    if (!bar || !last) throw new Error('nothing to measure');
    expect(last.y + last.height).toBeLessThanOrEqual(bar.y);
  });

  test('answers two sweeps with three round-labelled scores and the exact bracket', async ({
    page,
  }) => {
    await page.setViewportSize(PHONE);
    await stubFall2026(page, DOGS);
    const card = await openCard(page, DOGS);
    await expect(card.getByText('They both swept us. We beat both for the title.')).toBeVisible();
    await expect(card.getByRole('listitem')).toHaveText([
      /Winners Semi-Final: beat Corn Kitties 2–0\./,
      /Winners Final: beat Here for Fireball 2–0\./,
      /Grand Final: beat Here for Fireball 2–1\. Won the title\./,
    ]);
    await expect(card.getByRole('definition')).toHaveText(['4–8', '3–0', '7–8']);
    await expect(card.getByRole('link', { name: 'See the bracket' })).toHaveAttribute(
      'href',
      /b7959ca5-ab6a-41f4-aefb-99d934bb4e7a/
    );
  });

  test('says the name and the record once, and puts the controls after or beside', async ({
    page,
  }) => {
    await stubFall2026(page, KITTIES);
    for (const size of [PHONE, WIDE]) {
      await page.setViewportSize(size);
      const card = await openCard(page, KITTIES);
      await expect(page.getByRole('heading', { level: 1 })).toHaveText([KITTIES]);
      await expect(page.getByText('3–9', { exact: true })).toHaveCount(1);
      await expect(page.getByText(/^Last season/)).toHaveCount(0);

      const face = await card.boundingBox();
      const controls = await picker(page).boundingBox();
      if (!face || !controls) throw new Error('nothing to measure');
      if (size === PHONE) expect(controls.y).toBeGreaterThan(face.y + face.height);
      else {
        expect(controls.x).toBeGreaterThan(face.x + face.width);
        expect(controls.y).toBeLessThan(face.y + 100);
      }
      const scrolls = await page.evaluate(
        () => document.documentElement.scrollWidth > window.innerWidth
      );
      expect(scrolls).toBe(false);
    }
  });
});

test.describe('the address', () => {
  test('pins the season and the moment on a choice, and keeps the rest of the page', async ({
    page,
  }) => {
    await page.setViewportSize(PHONE);
    await stubFall2026(page, KITTIES);
    await page.goto('/teams');
    await openCard(page, KITTIES, '?card=last&from=group-chat#matches');
    // Reading changes nothing.
    expect(params(page)).toEqual({ card: 'last', from: 'group-chat' });

    await picker(page).scrollIntoViewIfNeeded();
    await picker(page).focus();
    const before = await page.evaluate(() => [window.scrollY, window.history.length]);
    await picker(page).selectOption({ label: 'First win, in our words' });
    await expect(page.getByText('Our first win? We swept the champs.')).toBeVisible();
    const pinned = {
      card: FALL_2026,
      moment: 'first-win-ours',
      event: '47b5c6e7',
      from: 'group-chat',
    };
    expect(params(page)).toEqual(pinned);
    expect(new URL(page.url()).hash).toBe('#matches');
    await expect(picker(page)).toBeFocused();
    expect(await page.evaluate(() => [window.scrollY, window.history.length])).toEqual(before);

    // A reload and a fresh tab show the same words.
    await page.reload();
    await expect(page.getByText('Our first win? We swept the champs.')).toBeVisible();
    expect(params(page)).toEqual(pinned);
    const other = await page.context().newPage();
    await stubFall2026(other, KITTIES);
    await other.goto(page.url());
    await expect(other.getByText('Our first win? We swept the champs.')).toBeVisible();
    await expect(picker(other)).toHaveValue('first-win-ours');
  });

  test('Back leaves the page after a choice, and finds card and spot again on return', async ({
    page,
  }) => {
    await page.setViewportSize(PHONE);
    await stubFall2026(page, KITTIES);
    await openCard(page, KITTIES);
    await picker(page).selectOption({ label: 'First win, in our words' });
    await page.evaluate(() => window.scrollTo({ top: 260, behavior: 'instant' }));
    // A choice with no scroll after it: the spot belongs to the new address too.
    await picker(page).selectOption({ label: 'First win' });
    await expect(page.getByText('The first win was a sweep.')).toBeVisible();
    const spot = await page.evaluate(() => window.scrollY);
    await page.getByRole('link', { name: 'Open the series' }).click();
    await expect(page).toHaveURL(/\/compare/);
    await page.goBack();
    await expect(page.getByText('The first win was a sweep.')).toBeVisible();
    await expect(picker(page)).toHaveValue('first-win');
    await expect.poll(() => page.evaluate(() => window.scrollY)).toBe(spot);
  });

  test('the page’s own Back leads to Teams for a visitor who came by the link', async ({
    page,
  }) => {
    await page.setViewportSize(PHONE);
    await stubFall2026(page, KITTIES);
    await openCard(page, KITTIES);
    await picker(page).selectOption({ label: 'Plain record' });
    await page.getByRole('button', { name: 'Go back to previous page' }).click();
    await expect(page).toHaveURL(/\/teams$/);
  });

  test('shows the record, and says why, when another match became the first win', async ({
    page,
  }) => {
    const tables = fall2026Tables(KITTIES);
    const linked = findMatch(tables, '47b5c6e7');
    Object.assign(linked, { winner_id: teamId(DOGS), team1_game_wins: 0, team2_game_wins: 2 });
    tables.stats[0].match_wins = 2;
    tables.stats[0].match_losses = 10;
    await stubFall2026(page, KITTIES, { tables });
    const card = await openCard(
      page,
      KITTIES,
      `?card=${FALL_2026}&moment=first-win&event=47b5c6e7`
    );
    await expect(
      page.getByText(
        'This link showed “First win”, the match against Hole Enchilada Dogs. That match now counts as a loss. This is the full record.'
      )
    ).toBeVisible();
    await expect(card.getByText('2–10 in Fall 2026.')).toBeVisible();
    await expect(card.getByText(/sweep/)).toHaveCount(0);
  });
});

test.describe('what leaves the page', () => {
  test('copies the words, every score and the pinned address', async ({ page, context }) => {
    await context.grantPermissions(['clipboard-read', 'clipboard-write']);
    await stubFall2026(page, CUZZO);
    await openCard(page, CUZZO);
    await page.getByRole('button', { name: 'Copy text and link' }).click();
    await expect(page.getByText('Text and link copied.')).toBeVisible();
    const text = await page.evaluate(() => navigator.clipboard.readText());
    const { origin } = new URL(page.url());
    expect(text.split('\n')).toEqual([
      "Cuzzo's Clinic · Fall 2026 / Competitive",
      'Eight titles. This one took two finals.',
      '"T" Baggers sent Cuzzo\'s Clinic to the losers’ bracket. Cuzzo\'s Clinic beat "T" Baggers 2–0 to force the reset, then 2–0 to win the Competitive title.',
      'Grand Final: beat "T" Baggers 2–0. Forced the reset.',
      'Bracket reset: beat "T" Baggers 2–0. Won the title.',
      'Record: Regular 9–3, Playoffs 6–1, All 15–4.',
      `${origin}/teams/${teamId(CUZZO)}?card=${FALL_2026}&moment=title`,
    ]);
    // The copied address opens the same story.
    await page.goto(text.split('\n').at(-1) ?? '');
    await expect(page.getByText('Eight titles. This one took two finals.')).toBeVisible();
  });

  test('gives the address to copy by hand when the browser refuses', async ({ page }) => {
    await page.addInitScript(() => {
      Object.defineProperty(navigator, 'clipboard', {
        value: { writeText: () => Promise.reject(new Error('refused')) },
      });
    });
    await stubFall2026(page, CUZZO);
    await openCard(page, CUZZO);
    await page.getByRole('button', { name: 'Copy text and link' }).click();
    await expect(page.getByText('The text could not be copied.')).toBeVisible();
    await expect(
      page.getByText(`/teams/${teamId(CUZZO)}?card=${FALL_2026}&moment=title`)
    ).toBeVisible();
  });

  test('saves a picture that opens at 1080 by 1350, with the words inside the frame', async ({
    page,
  }) => {
    await stubFall2026(page, DOGS);
    await openCard(page, DOGS);
    const downloading = page.waitForEvent('download');
    await page.getByRole('button', { name: 'Save picture' }).click();
    const download = await downloading;
    // It says what the browser can know: the download began.
    await expect(page.getByText(/^Picture made\. The download started/)).toBeVisible();
    expect(download.suggestedFilename()).toBe('hole-enchilada-dogs-fall-2026.png');
    const png = readFileSync(await download.path()).toString('base64');
    const seen = await page.evaluate(async (data) => {
      const image = new Image();
      image.src = `data:image/png;base64,${data}`;
      await image.decode();
      const canvas = document.createElement('canvas');
      canvas.width = image.naturalWidth;
      canvas.height = image.naturalHeight;
      const context = canvas.getContext('2d');
      if (!context) throw new Error('no canvas');
      context.drawImage(image, 0, 0);
      const colorsIn = (x: number, y: number, width: number, height: number) => {
        const { data: pixels } = context.getImageData(x, y, width, height);
        const found = new Set<string>();
        for (let i = 0; i < pixels.length; i += 4) {
          found.add(pixels.slice(i, i + 3).join());
        }
        return found.size;
      };
      return {
        size: [image.naturalWidth, image.naturalHeight],
        // One flat color in each margin: nothing ran over the edge.
        margins: [
          colorsIn(0, 0, 60, canvas.height),
          colorsIn(canvas.width - 60, 0, 60, canvas.height),
          colorsIn(0, canvas.height - 60, canvas.width, 60),
        ],
        middle: colorsIn(72, 600, 936, 500),
      };
    }, png);
    expect(seen.size).toEqual([1080, 1350]);
    expect(seen.margins).toEqual([1, 1, 1]);
    expect(seen.middle).toBeGreaterThan(10);
  });

  for (const [why, error, words] of [
    ['says nothing after the reader closes the share sheet', 'AbortError', ''],
    ['offers the text when sharing breaks', 'DataError', 'Sharing did not open.'],
  ] as const) {
    test(why, async ({ page }) => {
      await page.addInitScript((name) => {
        const shared: unknown[] = [];
        Object.assign(window, { shared });
        Object.defineProperty(navigator, 'canShare', { value: () => true });
        Object.defineProperty(navigator, 'share', {
          value: (what: { files: File[]; url: string }) => {
            shared.push([what.files[0]?.type, what.url]);
            return Promise.reject(new DOMException('no', name));
          },
        });
      }, error);
      await stubFall2026(page, KITTIES);
      await openCard(page, KITTIES);
      await page.getByRole('button', { name: 'Share', exact: true }).click();
      await expect
        .poll(() => page.evaluate(() => (window as unknown as { shared: unknown[] }).shared))
        .toEqual([
          ['image/png', expect.stringContaining(`card=${FALL_2026}&moment=first-win&event=`)],
        ]);
      const status = page.getByRole('status').filter({ hasText: words || /^$/ });
      await expect(status.first()).toBeAttached();
      await expect(page.getByText('Making the picture…')).toHaveCount(0);
      if (words) await expect(page.getByText(words)).toBeVisible();
      else await expect(page.getByText(/Sharing did not|Sent as text/)).toHaveCount(0);
    });
  }

  test('keeps the text and the link when the picture cannot be made', async ({ page }) => {
    await page.addInitScript(() => {
      HTMLCanvasElement.prototype.toDataURL = () => {
        throw new Error('no memory');
      };
    });
    await stubFall2026(page, KITTIES);
    await openCard(page, KITTIES);
    await page.getByRole('button', { name: 'Save picture' }).click();
    await expect(page.getByText('The picture could not be made.')).toBeVisible();
    await expect(page.getByRole('button', { name: 'Copy text and link' })).toBeEnabled();
  });
});
