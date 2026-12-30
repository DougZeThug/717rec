import { expect, type Locator, type Page, test } from '@playwright/test';

import { fall2026Tables, stubFall2026, stubMoreCards, teamId } from './helpers/fall2026';

/**
 * On October 15 Corn Kitties got their first win: a sweep of Hole Enchilada Dogs. The Dogs
 * beat them in the playoffs and won the title. Each card has one block, after the record,
 * that is the link to the other team's story of that same match.
 */

const KITTIES = 'Corn Kitties';
const DOGS = 'Hole Enchilada Dogs';
const FIREBALL = 'Here for Fireball';

const cardOf = (page: Page, team: string) => page.getByRole('article', { name: team });
const answered = (page: Page) => page.getByRole('link', { name: `How ${DOGS} answered` });
const firstWin = (page: Page) => page.getByRole('link', { name: `The first win of ${KITTIES}` });

/** Full width of the card, between the record and the row of small links. */
const expectBlock = async (page: Page, team: string, link: Locator, words: string[]) => {
  await expect(link).toHaveText(words.join(''));
  const card = cardOf(page, team);
  const boxOf = async (part: Locator) => {
    const box = await part.boundingBox();
    if (!box) throw new Error('nothing to measure');
    return { ...box, bottom: box.y + box.height };
  };
  const [block, record, small] = await Promise.all([
    boxOf(link),
    boxOf(card.locator('dl')),
    boxOf(card.getByRole('link', { name: 'Season standings' })),
  ]);
  expect(block.height).toBeGreaterThanOrEqual(44);
  expect(Math.round(block.width)).toBe(Math.round(record.width));
  expect(block.y).toBeGreaterThanOrEqual(record.bottom);
  expect(small.y).toBeGreaterThanOrEqual(block.bottom);
};

/** The words that break inside, or stick out of the block. */
const brokenWords = (link: Locator) =>
  link.evaluate((block) => {
    const { left, right } = block.getBoundingClientRect();
    const broken: string[] = [];
    const texts = document.createTreeWalker(block, NodeFilter.SHOW_TEXT);
    while (texts.nextNode()) {
      const text = texts.currentNode as Text;
      for (const word of text.data.matchAll(/\S+/g)) {
        const range = document.createRange();
        range.setStart(text, word.index);
        range.setEnd(text, word.index + word[0].length);
        const boxes = [...range.getClientRects()];
        const isWhole = boxes.length === 1 && boxes[0].left >= left && boxes[0].right <= right;
        if (!isWhole) broken.push(word[0]);
      }
    }
    return broken;
  });

const allCards = () => ({
  [KITTIES]: fall2026Tables(KITTIES),
  [DOGS]: fall2026Tables(DOGS),
  [FIREBALL]: fall2026Tables(FIREBALL),
});
const open = async (
  page: Page,
  team: string,
  cards: Parameters<typeof stubMoreCards>[1] = allCards()
) => {
  await stubFall2026(page, team);
  await stubMoreCards(page, cards);
  await page.goto(`/teams/${teamId(team)}?card=last`);
  await expect(cardOf(page, team)).toBeVisible();
};

for (const viewport of [
  { width: 320, height: 568 },
  { width: 1280, height: 900 },
]) {
  test(`one night from both sides, and Back returns to each link (${viewport.width}px)`, async ({
    page,
  }) => {
    await page.setViewportSize(viewport);
    await open(page, KITTIES);
    await expectBlock(page, KITTIES, answered(page), [
      'Oct 15 / The other side',
      `How ${DOGS} answered`,
      'Read the champions’ story',
    ]);
    const start = page.url();
    await answered(page).press('Enter');
    await expect(cardOf(page, DOGS)).toContainText('They both swept us.');
    await expect(cardOf(page, DOGS)).toContainText(KITTIES);

    // Only one of the two teams that the Dogs answered had its first win that night.
    await expect(firstWin(page)).toHaveCount(1);
    await expect(page.getByRole('link', { name: /The first win of/ })).toHaveCount(1);
    await expectBlock(page, DOGS, firstWin(page), [
      'Oct 15 / The other side',
      `The first win of ${KITTIES}`,
      'Read their story',
    ]);
    const middle = page.url();
    await firstWin(page).press('Enter');
    await expect(cardOf(page, KITTIES)).toContainText('Our first win? We swept the champs.');

    await page.goBack();
    await expect(page).toHaveURL(middle);
    await expect(firstWin(page)).toBeFocused();
    await page.goBack();
    await expect(page).toHaveURL(start);
    await expect(answered(page)).toBeFocused();
    expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBe(viewport.width);
  });
}

test('the block keeps whole words at 320px with text at 200%', async ({ page }) => {
  await page.setViewportSize({ width: 320, height: 568 });
  await open(page, KITTIES);
  await page.evaluate(() => {
    document.documentElement.style.fontSize = '200%';
  });
  await expect(answered(page)).toBeVisible();
  expect(await brokenWords(answered(page))).toEqual([]);
});

test('the score of the match still opens, and the pasted words do not change', async ({
  page,
  context,
}) => {
  await context.grantPermissions(['clipboard-read', 'clipboard-write']);
  await open(page, KITTIES);
  await expect(answered(page)).toBeVisible();
  await expect(
    cardOf(page, KITTIES).getByRole('link', { name: `Every match with ${DOGS}` })
  ).toBeVisible();
  await page.getByRole('button', { name: 'Copy text and link' }).click();
  await expect(page.getByText('Text and link copied.')).toBeVisible();
  expect(await page.evaluate(() => navigator.clipboard.readText())).not.toContain('answered');
});

test('another story of the same card has no such link', async ({ page }) => {
  await open(page, KITTIES);
  await expect(answered(page)).toBeVisible();
  await page.getByLabel('What the card says').selectOption({ label: 'Plain record' });
  await expect(answered(page)).toHaveCount(0);
});

test('a card reads the other card, and that one reads no more', async ({ page }) => {
  const read = new Set<string>();
  page.on('request', (request) => {
    const url = decodeURIComponent(request.url());
    if (!url.includes('/matches_archive?')) return;
    for (const team of [KITTIES, DOGS, FIREBALL]) if (url.includes(teamId(team))) read.add(team);
  });
  await open(page, KITTIES);
  await expect(answered(page)).toBeVisible();
  await page.waitForTimeout(500);
  expect([...read].sort()).toEqual([KITTIES, DOGS].sort());
});

test.describe('no link', () => {
  const expectNone = async (page: Page) => {
    await expect(cardOf(page, KITTIES)).toContainText('first win');
    await page.waitForLoadState('networkidle');
    await expect(answered(page)).toHaveCount(0);
    await expect(page.getByRole('alert')).toHaveCount(0);
  };

  test('when the other card cannot be read', async ({ page }) => {
    await open(page, KITTIES, { ...allCards(), [DOGS]: null });
    await expectNone(page);
  });

  test('when the title behind the answer is in doubt', async ({ page }) => {
    const dogs = fall2026Tables(DOGS);
    const final = dogs.playoffs.find(({ id }) => id.startsWith('7dab90fc'));
    Object.assign(final ?? {}, { winner_id: teamId(FIREBALL), team1_score: 1, team2_score: 2 });
    await open(page, KITTIES, { ...allCards(), [DOGS]: dogs });
    await expectNone(page);
  });

  test('when the two cards do not hold the same score', async ({ page }) => {
    const dogs = fall2026Tables(DOGS);
    const match = dogs.regular.find(({ id }) => id.startsWith('47b5c6e7'));
    Object.assign(match ?? {}, { team2_game_wins: 1 });
    await open(page, KITTIES, { ...allCards(), [DOGS]: dogs });
    await expectNone(page);
  });

  test('when the other team is hidden now', async ({ page }) => {
    await stubFall2026(page, KITTIES);
    await stubMoreCards(page, allCards());
    await page.route(/\/rest\/v1\/v_team_details/, async (route) => {
      if (route.request().method() === 'OPTIONS') return route.fallback();
      const id = teamId(DOGS);
      const rows = [KITTIES, DOGS].map((name) => ({
        team_id: teamId(name),
        name,
        logo_url: null,
        image_url: null,
        wins: 0,
        losses: 0,
        game_wins: 0,
        game_losses: 0,
        division_id: 'Recreational',
        divisionname: teamId(name) === id ? 'Hidden' : 'Recreational',
        players: [],
        created_at: '2025-01-01T00:00:00.000Z',
        close_match_losses: 0,
      }));
      const only = decodeURIComponent(route.request().url()).includes(teamId(KITTIES));
      return route.fulfill({
        json: only ? rows.slice(0, 1) : rows,
        headers: { 'access-control-allow-origin': '*' },
      });
    });
    await page.goto(`/teams/${teamId(KITTIES)}?card=last`);
    await expectNone(page);
  });
});
