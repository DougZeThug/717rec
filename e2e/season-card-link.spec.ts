import { readFileSync } from 'node:fs';

import { expect, type Page, test } from '@playwright/test';

import {
  correctedFinal,
  FALL_2026,
  fall2026Tables,
  findMatch,
  RECREATIONAL,
  stubFall2026,
  stubFall2026Bracket,
  stubFall2026Series,
  teamId,
} from './helpers/fall2026';

/**
 * The season card in a real browser, and the headline that leads to it from the
 * team page: what the first screen shows, how a choice gets into the address,
 * and what leaves the page. The results are Fall 2026 as stored.
 */

const CUZZO = "Cuzzo's Clinic";
const DOGS = 'Hole Enchilada Dogs';
const KITTIES = 'Corn Kitties';
const BANDITS = 'Sweat Bandits';
const FIREBALL = 'Here for Fireball';
const MAIZE = 'Seize the Maize';

const PHONE = { width: 390, height: 844 };
const WIDE = { width: 1440, height: 900 };

const openCard = async (page: Page, team: string, search = '?card=last') => {
  await page.goto(`/teams/${teamId(team)}${search}`);
  const card = page.getByRole('article', { name: team });
  await expect(card).toBeVisible();
  return card;
};
const picker = (page: Page) => page.getByLabel('What the card says');
/** The headline of the card, whose sentences are blocks of their own. */
const headline = (page: Page, words: string) =>
  page.getByRole('article').getByText(words, { exact: true });
const params = (page: Page) => Object.fromEntries(new URL(page.url()).searchParams);

test.describe('the headline on the team page', () => {
  const story = (page: Page) => page.getByRole('link', { name: /See the season card$/ });

  test('stands over last season’s figures, opens its card, and Back returns to it', async ({
    page,
  }) => {
    const words = 'Our first win? We swept the champs.';
    for (const viewport of [{ width: 320, height: 640 }, PHONE, WIDE]) {
      await page.setViewportSize(viewport);
      await stubFall2026(page, KITTIES);
      const address = `/teams/${teamId(KITTIES)}`;
      await page.goto(address);
      await expect(story(page)).toBeVisible();
      await expect(story(page)).toContainText(words);
      const [line, power] = await Promise.all([
        story(page).boundingBox(),
        page.locator('#performance').getByText('Power Score').boundingBox(),
      ]);
      if (!line || !power) throw new Error('nothing to measure');
      expect(line.y + line.height).toBeLessThanOrEqual(power.y);
      expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBeLessThanOrEqual(
        viewport.width
      );

      await story(page).click();
      const card = page.getByRole('article', { name: KITTIES });
      await expect(card).toBeVisible();
      expect(params(page).card).toBe(FALL_2026);
      await expect(card).toContainText(words);
      expect(await page.evaluate(() => window.scrollY)).toBe(0);

      await page.goBack();
      await expect(page).toHaveURL(address);
      await expect(story(page)).toBeFocused();
    }
  });

  test('opens at the top, and Back returns, also when another team has the same name', async ({
    page,
  }) => {
    await page.setViewportSize({ width: 320, height: 420 });
    await stubFall2026(page, KITTIES, { hasNamesake: true });
    const address = `/teams/${teamId(KITTIES)}`;
    await page.goto(address);
    await expect(story(page)).toBeVisible();
    await expect(story(page)).toHaveAttribute('href', new RegExp(`^${address}/\\?card=`));
    await story(page).evaluate((link) => link.scrollIntoView({ block: 'start' }));
    await expect.poll(() => page.evaluate(() => window.scrollY)).toBeGreaterThan(0);
    // The page notes its scroll a moment later.
    await page.waitForTimeout(150);
    await story(page).press('Enter');
    await expect(page.getByRole('article', { name: KITTIES })).toBeVisible();
    await expect.poll(() => page.evaluate(() => window.scrollY)).toBe(0);
    await page.goBack();
    await expect(page).toHaveURL(address);
    await expect(story(page)).toBeFocused();
    await expect.poll(() => page.evaluate(() => window.scrollY)).toBeGreaterThan(0);
  });

  test('names on the team page what the card shows under its own headline', async ({ page }) => {
    await page.setViewportSize({ width: 320, height: 568 });
    for (const [team, alone, onCard] of [
      [
        DOGS,
        'Corn Kitties and Here for Fireball swept us. We beat both for the title.',
        'They both swept us. We beat both for the title.',
      ],
      [MAIZE, '4–0 in regular-season matches that went to Game 3.', '4–0 when it went to Game 3.'],
    ]) {
      await stubFall2026(page, team);
      await page.goto(`/teams/${teamId(team)}`);
      await expect(story(page)).toHaveAccessibleName(`${alone} See the season card`);
      expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBe(320);
      await story(page).click();
      const card = page.getByRole('article', { name: team });
      await expect(card).toContainText(onCard);
      await expect(card).not.toContainText(alone);
    }
  });

  test('does not tell a title that a corrected final took away', async ({ page }) => {
    await page.setViewportSize(PHONE);
    const tables = { ...fall2026Tables(CUZZO), playoffs: correctedFinal() };
    await stubFall2026(page, CUZZO, { tables });
    await page.goto(`/teams/${teamId(CUZZO)}`);
    await expect(page.getByText('Last season · Fall 2026 · Place under review')).toBeVisible();
    await expect(story(page)).toBeVisible();
    await expect(story(page)).not.toContainText(/title/i);
  });
});

test.describe('the story', () => {
  test('tells the two finals of a bracket reset apart', async ({ page }) => {
    await page.setViewportSize(PHONE);
    await stubFall2026(page, CUZZO);
    const card = await openCard(page, CUZZO);
    await expect(card).toContainText('Eight titles. This one took two finals.');
    await expect(card.getByRole('listitem')).toHaveText([
      /Grand Final: Cuzzo's Clinic beat "T" Baggers 2–0 to force a reset\./,
      /Bracket reset: Cuzzo's Clinic beat "T" Baggers 2–0 for the title\./,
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
    await expect(card).toContainText('They both swept us. We beat both for the title.');
    await expect(card.getByRole('listitem')).toHaveText([
      /Winners Semi-Final: Hole Enchilada Dogs beat Corn Kitties 2–0\./,
      /Winners Final: Hole Enchilada Dogs beat Here for Fireball 2–0\./,
      /Grand Final: Hole Enchilada Dogs beat Here for Fireball 2–1 for the title\./,
    ]);
    await expect(card.getByRole('definition')).toHaveText(['4–8', '3–0', '7–8']);
    await expect(card.getByRole('link', { name: 'See the bracket' })).toHaveAttribute(
      'href',
      /b7959ca5-ab6a-41f4-aefb-99d934bb4e7a/
    );
  });

  test('shows the path of a low seed to the title, with the final in orange', async ({ page }) => {
    await page.setViewportSize(PHONE);
    await stubFall2026(page, BANDITS);
    const card = await openCard(page, BANDITS);
    await expect(card).toContainText('Seeded seventh. Finished first.');
    await expect(card.getByRole('listitem')).toHaveText([
      /beat No\. 10 seed The Undigestibles 2–0\./,
      /beat No\. 2 seed Baggin Rights 2–0\./,
      /beat No\. 3 seed Happy Valley Hole Hunters 2–0\./,
      /beat No\. 8 seed Toss D\.Bag 2–0\./,
      /Grand Final: Sweat Bandits beat No\. 4 seed Wrong Hole 2–1 for the title\./,
    ]);
    const orange = await card
      .getByRole('listitem')
      .getByText(/^2–\d$/)
      .evaluateAll((scores) =>
        scores.map((score) => getComputedStyle(score).backgroundColor !== 'rgba(0, 0, 0, 0)')
      );
    expect(orange).toEqual([false, false, false, false, true]);
    // The last row is over the bottom bar, at the normal text size.
    const bar = await page.getByRole('navigation', { name: 'Main sections' }).boundingBox();
    const last = await card.getByRole('listitem').last().boundingBox();
    if (!bar || !last) throw new Error('nothing to measure');
    expect(last.y + last.height).toBeLessThanOrEqual(bar.y);
  });

  test('leads with the team’s own words for a first win over the champions', async ({ page }) => {
    await stubFall2026(page, KITTIES);
    const card = await openCard(page, KITTIES);
    await expect(card).toContainText('Our first win? We swept the champs.');
  });

  test('calls no rival a champion once its last final is corrected to a loss', async ({ page }) => {
    // The final of two other teams: Corn Kitties did not play in it.
    const tables = fall2026Tables(KITTIES);
    const final = tables.playoffs.find(({ id }) => id.startsWith('7dab90fc'));
    Object.assign(final ?? {}, { winner_id: teamId(FIREBALL), team1_score: 1, team2_score: 2 });
    await stubFall2026(page, KITTIES, { tables });
    const card = await openCard(page, KITTIES);
    await expect(card).toContainText('The first win was a sweep.');
    await expect(card).not.toContainText(/champ|title/i);
    await expect(picker(page).getByRole('option', { name: /champ|our words/i })).toHaveCount(0);
  });

  test('repeats a title in doubt nowhere on the page, and keeps the older ones', async ({
    page,
  }) => {
    const tables = fall2026Tables(CUZZO);
    // The last final now goes to the other team. The season record is still old.
    const final = tables.playoffs.find(({ id }) => id.startsWith('caa82185'));
    Object.assign(final ?? {}, { winner_id: final?.team1_id, team1_score: 2, team2_score: 0 });
    await stubFall2026(page, CUZZO, { tables });
    const card = await openCard(page, CUZZO);
    await expect(card).toContainText('so this card names no finish.');
    await expect(card).not.toContainText(/champion|title/i);

    const history = page.locator('#career').getByRole('list').last();
    await expect(history.getByRole('listitem').filter({ hasText: 'Fall 2026' })).toContainText(
      'Place under review'
    );
    await expect(page.locator('#career')).not.toContainText(/Fall 2026\s*Champion/);
    await expect(history.getByText('Champion', { exact: true }).first()).toBeVisible();
  });

  test('leads with the run of a runner-up to the final', async ({ page }) => {
    await page.setViewportSize(PHONE);
    await stubFall2026(page, FIREBALL);
    const card = await openCard(page, FIREBALL);
    await expect(picker(page)).toHaveValue('final-run');
    await expect(card).toContainText('One game from forcing a reset.');
    await expect(card).toContainText(
      'Here for Fireball swept Burning Holes & Taking Souls twice on the way to the final. A win there would only have forced a second final.'
    );
    await expect(card.getByRole('listitem')).toHaveText([
      /Winners Semi-Final: Here for Fireball beat Burning Holes & Taking Souls 2–0\./,
      /Winners Final: Here for Fireball lost to Hole Enchilada Dogs 0–2\./,
      /Losers Final: Here for Fireball beat Burning Holes & Taking Souls 2–0\./,
      /Grand Final: Here for Fireball lost to Hole Enchilada Dogs 1–2\./,
    ]);
    // The win over the later champions is still there to pick.
    await picker(page).selectOption({ label: 'Win over the champions' });
    await expect(card).toContainText('Here for Fireball swept the Recreational champions.');
  });

  test('starts the second sentence on line two, on the page and in the picture', async ({
    page,
  }) => {
    // The picture is on the page only while it is made: measure it then.
    await page.addInitScript(() => {
      const draw = HTMLCanvasElement.prototype.toDataURL;
      const lines: number[][] = [];
      Object.assign(window, { lines });
      HTMLCanvasElement.prototype.toDataURL = function (...args) {
        const tops = [...document.querySelectorAll('span')]
          .filter(({ style }) => style.display === 'inline-block')
          .map((span) => Math.round(span.getBoundingClientRect().top));
        lines.push(tops);
        return draw.apply(this, args);
      };
    });
    await page.setViewportSize(WIDE);
    for (const [team, first, second] of [
      [CUZZO, 'Eight titles.', 'This one took two finals.'],
      [DOGS, 'They both swept us.', 'We beat both for the title.'],
    ]) {
      await stubFall2026(page, team);
      await openCard(page, team);
      const [one, two] = await Promise.all(
        [first, second].map((words) => headline(page, words).boundingBox())
      );
      if (!one || !two) throw new Error('nothing to measure');
      // Two lines: the second begins under the first, at the same left edge.
      expect(two.y).toBeGreaterThanOrEqual(one.y + one.height - 1);
      expect(Math.abs(two.x - one.x)).toBeLessThan(1);
      expect(Math.abs(two.height - one.height)).toBeLessThan(1);

      await page.getByRole('button', { name: 'Save picture' }).click();
      await expect(page.getByText(/^Picture made\./)).toBeVisible();
      const drawn = await page.evaluate(() => (window as unknown as { lines: number[][] }).lines);
      // The page's own two sentences, then the two of the picture.
      const [, , top, bottom] = drawn.at(-1) ?? [];
      expect(bottom).toBeGreaterThan(top);
    }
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
    await picker(page).selectOption({ label: 'First win' });
    await expect(headline(page, 'The first win was a sweep.')).toBeVisible();
    const pinned = {
      card: FALL_2026,
      moment: 'first-win',
      event: '47b5c6e7',
      from: 'group-chat',
    };
    expect(params(page)).toEqual(pinned);
    expect(new URL(page.url()).hash).toBe('#matches');
    await expect(picker(page)).toBeFocused();
    expect(await page.evaluate(() => [window.scrollY, window.history.length])).toEqual(before);

    // A reload and a fresh tab show the same words.
    await page.reload();
    await expect(headline(page, 'The first win was a sweep.')).toBeVisible();
    expect(params(page)).toEqual(pinned);
    const other = await page.context().newPage();
    await stubFall2026(other, KITTIES);
    await other.goto(page.url());
    await expect(headline(other, 'The first win was a sweep.')).toBeVisible();
    await expect(picker(other)).toHaveValue('first-win');
  });

  test('Back leaves the page after a choice, and finds card and spot again on return', async ({
    page,
  }) => {
    await page.setViewportSize(PHONE);
    await stubFall2026(page, KITTIES);
    await openCard(page, KITTIES);
    await picker(page).selectOption({ label: 'Plain record' });
    await page.evaluate(() => window.scrollTo({ top: 260, behavior: 'instant' }));
    // A choice with no scroll after it: the spot belongs to the new address too.
    await picker(page).selectOption({ label: 'First win' });
    await expect(page.getByText('The first win was a sweep.')).toBeVisible();
    const spot = await page.evaluate(() => window.scrollY);
    await page.getByRole('link', { name: `Every match with ${DOGS}` }).click();
    await expect(page).toHaveURL(/\/compare\?.*matches=all/);
    await page.goBack();
    await expect(page.getByText('The first win was a sweep.')).toBeVisible();
    await expect(picker(page)).toHaveValue('first-win');
    await expect.poll(() => page.evaluate(() => window.scrollY)).toBe(spot);
  });

  test('each score opens its own match, also two finals against one team', async ({ page }) => {
    await page.setViewportSize(PHONE);
    await stubFall2026(page, CUZZO);
    await stubFall2026Series(page);
    const card = await openCard(page, CUZZO);
    const address = page.url();
    for (const [index, final] of ['Grand final', 'Bracket reset'].entries()) {
      const link = card.getByRole('listitem').nth(index).getByRole('link');
      await link.press('Enter');
      const row = page.locator('[data-linked-match]');
      await expect(row).toContainText(final);
      await expect(row).toBeFocused();
      await page.goBack();
      await expect(link).toBeFocused();
      expect(page.url()).toBe(address);
    }
  });

  test('opens the wins behind a run, and Back finds the list open and the same line', async ({
    page,
  }) => {
    await page.setViewportSize(PHONE);
    await stubFall2026(page, MAIZE);
    await stubFall2026Series(page);
    const card = await openCard(page, MAIZE);
    await picker(page).selectOption({ label: 'The winning run' });
    await expect(card).toContainText('Five wins in a row.');
    const button = card.getByRole('button', { name: 'See the five wins' });
    await expect(button).toHaveAttribute('aria-expanded', 'false');
    await expect(card.getByRole('listitem')).toHaveCount(0);

    await button.press('Enter');
    await expect(button).toHaveAttribute('aria-expanded', 'true');
    await expect(button).toBeFocused();
    const wins = card.getByRole('listitem');
    await expect(wins).toHaveText([
      /October 1: Seize the Maize beat Buttery Nips 2–0\./,
      /October 8: Seize the Maize beat On a Mission 2–0\./,
      /October 8: Seize the Maize beat Wrong Hole 2–1\./,
      /October 15: Seize the Maize beat Sha-Bags 2–0\./,
      /October 15: Seize the Maize beat The Cornholy Trinity 2–1\./,
    ]);

    const address = page.url();
    const link = wins.nth(2).getByRole('link');
    await link.press('Enter');
    const row = page.locator('[data-linked-match]');
    await expect(row).toContainText('2–1');
    await expect(row).toBeFocused();
    await page.goBack();
    expect(page.url()).toBe(address);
    await expect(button).toHaveAttribute('aria-expanded', 'true');
    await expect(link).toBeFocused();

    // A reload keeps the list as the reader left it, and another story closes it.
    await page.reload();
    await expect(wins).toHaveCount(5);
    await picker(page).selectOption({ label: 'Plain record' });
    await picker(page).selectOption({ label: 'The winning run' });
    await expect(button).toHaveAttribute('aria-expanded', 'false');
  });

  test('opens the team’s path in the bracket, and Back finds the card again', async ({ page }) => {
    await page.setViewportSize(PHONE);
    await stubFall2026(page, DOGS);
    await stubFall2026Bracket(page, RECREATIONAL);
    await openCard(page, DOGS);
    const card = page.url();
    await page.getByRole('link', { name: 'See the bracket' }).click();
    const path = page.getByRole('region', { name: `${DOGS}, match by match` });
    await expect(path.getByRole('listitem')).toHaveText([
      /Winners Semi-Final: beat Corn Kitties 2–0\./,
      /Winners Final: beat Here for Fireball 2–0\./,
      /Grand Final: beat Here for Fireball 2–1\./,
    ]);
    // The path starts on the first screen, and the full bracket is one press away.
    expect((await path.boundingBox())?.y).toBeLessThan(PHONE.height / 2);
    await page.getByRole('button', { name: 'Full bracket' }).click();
    await expect(page.getByRole('heading', { name: 'Full bracket' })).toBeFocused();
    await expect(page.locator('.brackets-viewer')).toBeInViewport();

    await page.goBack();
    await expect(page).toHaveURL(card);
    await expect(headline(page, 'We beat both for the title.')).toBeVisible();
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
  test('copies the team, one fact and the pinned address', async ({ page, context }) => {
    await context.grantPermissions(['clipboard-read', 'clipboard-write']);
    await stubFall2026(page, CUZZO);
    await openCard(page, CUZZO);
    await page.getByRole('button', { name: 'Copy text and link' }).click();
    await expect(page.getByText('Text and link copied.')).toBeVisible();
    const text = await page.evaluate(() => navigator.clipboard.readText());
    const { origin } = new URL(page.url());
    expect(text.split('\n')).toEqual([
      "Cuzzo's Clinic · Fall 2026",
      'Eight titles. This one took two finals. Two sweeps of "T" Baggers.',
      `${origin}/teams/${teamId(CUZZO)}?card=${FALL_2026}&moment=title`,
    ]);
    // The copied address opens the same story.
    await page.goto(text.split('\n').at(-1) ?? '');
    await expect(headline(page, 'This one took two finals.')).toBeVisible();
  });

  test('names both teams in the pasted words, which a friend can read alone', async ({
    page,
    context,
    browser,
  }) => {
    await context.grantPermissions(['clipboard-read', 'clipboard-write']);
    await stubFall2026(page, DOGS);
    await openCard(page, DOGS);
    await page.getByRole('button', { name: 'Copy text and link' }).click();
    await expect(page.getByText('Text and link copied.')).toBeVisible();
    const text = await page.evaluate(() => navigator.clipboard.readText());
    const [team, words, link] = text.split('\n');
    expect(team).toBe('Hole Enchilada Dogs · Fall 2026');
    expect(words).toBe('Corn Kitties and Here for Fireball swept us. We beat both for the title.');
    // The friend's own browser: the same team, the same story.
    const friend = await (await browser.newContext()).newPage();
    await stubFall2026(friend, DOGS);
    await friend.goto(link);
    await expect(headline(friend, 'They both swept us.')).toBeVisible();
    await friend.context().close();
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
          ['image/png', expect.stringContaining(`card=${FALL_2026}&moment=first-win-ours&event=`)],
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
