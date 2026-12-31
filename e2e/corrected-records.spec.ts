import { expect, type Page, test } from '@playwright/test';

import {
  correct,
  SEASON,
  type SmallLeague,
  smallLeague,
  stubSmallLeague,
  teamId,
} from './helpers/smallLeague';

/**
 * A result is corrected after its season closed, and the season record still has the old
 * figures. Every page and everything that leaves a page must give the same answer.
 */

const TEAM = `/teams/${teamId('Aces')}`;
/** The old total, in both ways that the app writes a record. */
const OLD = /8[-–]1/;

const main = (page: Page) => page.getByRole('main');
const card = (page: Page) => page.getByRole('article', { name: 'Aces' });
/** The first figure under "Last season": the career figures come further down the page. */
const lastRecord = (page: Page) =>
  main(page).getByText('Record', { exact: true }).first().locator('..');

/** Notes every picture that is drawn from the page, to read the words that are in it. */
const watchPictures = (page: Page) =>
  page.addInitScript(() => {
    const drawn: string[] = [];
    Object.assign(window, { drawnPictures: drawn });
    const source = Object.getOwnPropertyDescriptor(HTMLImageElement.prototype, 'src');
    if (!source?.set) return;
    Object.defineProperty(HTMLImageElement.prototype, 'src', {
      ...source,
      set(this: HTMLImageElement, value: string) {
        if (value.startsWith('data:image/svg+xml')) drawn.push(value);
        source.set?.call(this, value);
      },
    });
  });
const pictureText = async (page: Page) => {
  const downloading = page.waitForEvent('download');
  await page.getByRole('button', { name: 'Save picture' }).click();
  await downloading;
  return page.evaluate(() => {
    const { drawnPictures } = window as unknown as { drawnPictures: string[] };
    const svg = decodeURIComponent((drawnPictures.at(-1) ?? '').replace(/^[^,]*,/, ''));
    return new DOMParser().parseFromString(svg, 'image/svg+xml').documentElement.textContent ?? '';
  });
};
const copiedText = async (page: Page) => {
  await page.getByRole('button', { name: 'Copy text and link' }).click();
  await expect(page.getByText('Text and link copied.')).toBeVisible();
  return page.evaluate(() => navigator.clipboard.readText());
};

const COMPARE = `/compare?team1=${teamId('Aces')}&team2=${teamId('Bulls')}`;
const CAREER_TABLE = '/stats?csort=careerPowerScore-desc';
/** The row of one comparison: the figure of each team, and its place in the league. */
const compareRow = (page: Page, label: string) =>
  main(page)
    .getByText(label, { exact: true })
    .locator('xpath=ancestor::*[contains(@class,"grid")][1]');
/** One figure of a team in the career table, found by the name of its column. */
const careerCell = async (page: Page, team: string, column: string) => {
  const row = main(page).getByRole('row').filter({ hasText: team });
  await expect(row).toBeVisible();
  const columns = await main(page).getByRole('columnheader').allInnerTexts();
  const index = columns.findIndex((name) => name.trim().toLowerCase() === column.toLowerCase());
  expect(index, `the column ${column}`).toBeGreaterThan(-1);
  return row.getByRole('cell').nth(index);
};
/** One figure under "Career & Achievements". The figures of last season stand above it. */
const careerTile = (page: Page, label: string) =>
  page.locator('#career').getByText(label, { exact: true }).first().locator('xpath=..');
/** One record of the League Record Book. */
const bookEntry = (page: Page, title: string) =>
  page.getByRole('listitem').filter({ has: page.getByRole('heading', { name: title }) });

test.use({ permissions: ['clipboard-read', 'clipboard-write'] });

const open = async (page: Page, fix?: (league: SmallLeague) => void) => {
  const league = smallLeague();
  fix?.(league);
  await watchPictures(page);
  await stubSmallLeague(page, league);
  return league;
};

test('the stored record stands on every page while the results agree', async ({ page }) => {
  await open(page);
  await page.goto('/teams');
  await expect(main(page)).toContainText('8–1');
  await expect(main(page)).toContainText('81.0');
  await page.goto(TEAM);
  await expect(main(page)).toContainText('8-1');
  await expect(main(page)).not.toContainText('Under review');
  await page.goto(`${TEAM}?card=last`);
  await expect(card(page).getByRole('definition')).toHaveText(['4–0', '4–1', '8–1']);
});

test.describe('one regular win turned into a loss', () => {
  const fix = (league: SmallLeague) => correct(league, '05', [0, 2]);

  test('gives 7–2, keeps the title and holds the Power Score back on every page', async ({
    page,
  }) => {
    await open(page, fix);

    await page.goto('/teams');
    await expect(main(page)).toContainText('7–2');
    await expect(main(page)).toContainText('6–2');
    await expect(main(page)).not.toContainText(OLD);
    await expect(main(page)).not.toContainText('81.0');

    await page.goto(TEAM);
    await expect(main(page)).toContainText('Last season · Fall 2026 · Champion');
    await expect(main(page)).toContainText('The record is counted again from the results.');
    await expect(lastRecord(page)).toContainText('7-2');
    await expect(page.locator('#performance').getByText('Under review')).toBeVisible();
    // Between seasons Career & Achievements is open: its chart holds the old score back too.
    await expect(main(page).getByRole('img', { name: /^Line chart/u })).toHaveAccessibleName(
      /Fall 2026 under review, Champion/u
    );
    await expect(main(page)).toContainText(
      'A result changed after the season closed: Fall 2026. These career figures count the new result. The ones that it leaves open are under review.'
    );

    await page.goto('/history');
    await expect(main(page)).toContainText('7-2 · Competitive');
    await expect(main(page)).not.toContainText(OLD);

    await page.goto('/insights');
    await expect(main(page)).toContainText('7–2');
    await expect(main(page)).toContainText('Under review: Power Score.');
    await expect(main(page)).not.toContainText(OLD);
  });

  test('gives 7–2 on the card, in the picture and in the copied words', async ({ page }) => {
    await open(page, fix);
    await page.goto(`${TEAM}?card=last`);
    await expect(card(page)).toContainText('A first title, in two finals.');
    await expect(card(page).getByRole('definition')).toHaveText(['3–1', '4–1', '7–2']);

    // The card with the plain record says the number in its headline and its body too.
    await page.getByLabel('What the card says').selectOption({ label: 'Plain record' });
    await expect(card(page)).toContainText('7–2 in Fall 2026.');
    await expect(card(page)).not.toContainText(OLD);
    const picture = await pictureText(page);
    expect(picture).toContain('7–2');
    expect(picture).not.toMatch(OLD);
    const copied = await copiedText(page);
    expect(copied).toContain('7–2');
    expect(copied).not.toMatch(OLD);
  });

  test('gives the same career figures on the team page, Compare, the table and the Record Book', async ({
    page,
  }) => {
    await open(page, fix);

    await page.goto(TEAM);
    await expect(careerTile(page, 'Career Record')).toContainText('7-2');
    await expect(careerTile(page, 'Career Games')).toContainText('15-6');
    await expect(careerTile(page, 'Career Power Score')).toContainText('Under review');
    // The title came from the bracket, and that did not change.
    await expect(page.locator('#career')).toContainText('Championships');
    await expect(page.locator('#career')).toContainText(/Champion/);

    await page.goto(COMPARE);
    await expect(main(page)).toContainText('2–2');
    await expect(compareRow(page, 'Match Record')).toContainText('7-2');
    await expect(compareRow(page, 'Match Record')).toContainText('6-2');
    await expect(compareRow(page, 'Win %')).toContainText('77.8%');
    // Both old scores are out: no number, no place and nobody ahead.
    await expect(compareRow(page, 'Power Score').getByText('Under review')).toHaveCount(2);
    await expect(compareRow(page, 'Power Score')).not.toContainText(/\d/);
    await expect(main(page)).not.toContainText(OLD);

    await page.goto(CAREER_TABLE);
    const table = main(page).getByRole('table').filter({ hasText: 'Aces' });
    const row = (name: string) => table.getByRole('row').filter({ hasText: name });
    await expect(row('Aces')).toContainText('7-2');
    await expect(row('Aces')).toContainText('Under review');
    await expect(row('Bulls')).toContainText('6-2');
    // The Aces and the Bulls can be on either side of the Chips. The Dukes are last for sure.
    await expect(row('Chips').getByRole('cell').first()).toHaveText('–');
    await expect(row('Dukes').getByRole('cell').first()).toHaveText('4');
    await expect(table).not.toContainText(OLD);
    await page.getByRole('button', { name: /Career Power Score Trends/ }).click();
    await expect(main(page)).toContainText(
      'Power Score under review: Aces (Fall 2026), Bulls (Fall 2026).'
    );

    await page.goto('/history#record-book');
    await expect(bookEntry(page, 'Most career match wins')).toContainText('7–2 career');
    await expect(bookEntry(page, 'Most championships')).toContainText('Aces');
    await expect(bookEntry(page, 'Highest season Power Score')).toContainText('Under review');
    await expect(main(page)).not.toContainText(OLD);
  });

  test('a link that was copied before the correction opens with the new record', async ({
    page,
  }) => {
    const league = await open(page);
    await page.goto(`${TEAM}?card=last`);
    await page.getByLabel('What the card says').selectOption({ label: 'Plain record' });
    // The new words come one step after the choice: a press before them copies the old ones.
    await expect(card(page)).toContainText('8–1 in Fall 2026.');
    const before = await copiedText(page);
    expect(before).toContain('8–1');
    expect(await pictureText(page)).toContain('8–1');
    const link = before.split('\n').at(-1) ?? '';
    expect(link).toContain(SEASON);

    fix(league);
    await page.goto('about:blank');
    await page.goto(link);
    await expect(card(page)).toContainText('7–2 in Fall 2026.');
    await expect(card(page)).not.toContainText(OLD);
    expect(await pictureText(page)).not.toMatch(OLD);
    expect(await copiedText(page)).not.toMatch(OLD);
  });
});

test.describe('the last final turned into a loss', () => {
  const fix = (league: SmallLeague) => correct(league, '17', [2, 0]);

  test('names no finish, and says the old record nowhere on the card', async ({ page }) => {
    await open(page, fix);
    await page.goto(`${TEAM}?card=last`);
    await expect(card(page)).toContainText('so this card names no finish.');
    await expect(card(page).getByRole('definition')).toHaveText(['4–0', '3–2', '7–2']);
    await expect(card(page)).not.toContainText(OLD);
    await expect(card(page)).not.toContainText(/champion|title/i);
    expect(await pictureText(page)).not.toMatch(/8–1|champion|title/i);
    expect(await copiedText(page)).not.toMatch(/8–1|champion|title/i);
  });

  test('names no finish on the team page, Teams, History and Insights', async ({ page }) => {
    await open(page, fix);
    await page.goto(TEAM);
    await expect(main(page)).toContainText('Last season · Fall 2026 · Place under review');
    await expect(lastRecord(page)).toContainText('7-2');
    await page.goto('/teams');
    await expect(main(page)).toContainText('7–2');
    await expect(main(page)).not.toContainText(OLD);
    for (const path of ['/history', '/insights']) {
      await page.goto(path);
      await expect(main(page)).toContainText('Competitive result under review');
      await expect(main(page)).not.toContainText(OLD);
    }
  });
});

test('a title in doubt is nobody’s: no seal, no leader and no zero', async ({ page }) => {
  await open(page, (league) => correct(league, '17', [2, 0]));
  await page.goto(TEAM);
  await expect(careerTile(page, 'Runner-ups')).toContainText('Under review');
  await expect(careerTile(page, 'Career Record')).toContainText('7-2');
  await expect(page.locator('#career')).toContainText('Place under review');
  await expect(page.locator('#career')).not.toContainText(/champion ·|CHAMPION/);

  await page.goto(COMPARE);
  await expect(compareRow(page, 'Championships').getByText('Under review')).toHaveCount(2);
  await expect(compareRow(page, 'Championships')).not.toContainText(/\d/);

  await page.goto('/history#record-book');
  await expect(bookEntry(page, 'Most championships')).toContainText('Under review');
});

test('a career with an unknown record is out of every comparison', async ({ page }) => {
  await open(page, (league) => {
    correct(league, '05', [0, 2]);
    league.matches_archive = league.matches_archive.filter(({ id }) => !id.startsWith('00000001'));
  });
  await page.goto(COMPARE);
  await expect(compareRow(page, 'Match Record')).toContainText('Under review');
  await expect(compareRow(page, 'Match Record')).toContainText('6-2');
  await expect(main(page)).not.toContainText(OLD);
  await page.goto(CAREER_TABLE);
  await expect(await careerCell(page, 'Aces', 'Record')).toHaveText('Under review');
  await expect(main(page)).not.toContainText(OLD);
  await page.goto('/history#record-book');
  // The Aces have six or seven wins. The Bulls have six: nobody can say who leads.
  await expect(bookEntry(page, 'Most career match wins')).toContainText('Under review');
});

test('a result that says less than the record says gives no number', async ({ page }) => {
  // One win is gone and one more is a loss: nobody can say what the record is.
  await open(page, (league) => {
    correct(league, '05', [0, 2]);
    league.matches_archive = league.matches_archive.filter(({ id }) => !id.startsWith('00000001'));
  });
  await page.goto(`${TEAM}?card=last`);
  await page.getByLabel('What the card says').selectOption({ label: 'Plain record' });
  await expect(card(page)).toContainText('Record under review');
  await expect(card(page)).not.toContainText(OLD);
  expect(await pictureText(page)).not.toMatch(OLD);
  expect(await copiedText(page)).not.toMatch(OLD);
  await page.goto('/teams');
  await expect(main(page)).toContainText('Under review');
  await expect(main(page)).not.toContainText(OLD);
});

test('an incomplete archive that denies nothing keeps the stored record', async ({ page }) => {
  await open(page, (league) => {
    league.matches_archive = [];
  });
  await page.goto('/teams');
  await expect(main(page)).toContainText('8–1');
  await page.goto(`${TEAM}?card=last`);
  await expect(card(page)).toContainText('8–1');
  await expect(main(page)).not.toContainText('Under review');
});
