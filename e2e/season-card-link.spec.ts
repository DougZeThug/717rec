import { readFileSync, writeFileSync } from 'node:fs';

import { expect, type Page, test } from '@playwright/test';

import { FALL_2026, fall2026Tables, findMatch, stubFall2026, teamId } from './helpers/fall2026';
import { jsonResponse } from './helpers/supabaseMocks';

/**
 * The link the three pilot teams get, in a real browser: what the first screen
 * shows, how a choice gets into the address, and what leaves the page. The
 * audited outcomes include a seeded path with synthetic regular-season fill rows.
 */

const CUZZO = "Cuzzo's Clinic";
const DOGS = 'Hole Enchilada Dogs';
const KITTIES = 'Corn Kitties';
const BANDITS = 'Sweat Bandits';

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

  test('shows all four sweeps and the decisive 2–1 in an unbeaten title run', async ({ page }) => {
    await page.setViewportSize(PHONE);
    await stubFall2026(page, BANDITS);
    const card = await openCard(page, BANDITS);
    await expect(card.getByText('Seeded seventh. Finished first.')).toBeVisible();
    await expect(card.getByText(/10–1 in playoff games/)).toBeVisible();
    await expect(card.getByRole('definition')).toHaveText(['5–7', '5–0', '10–7']);
    await expect(card.getByRole('listitem')).toHaveText([
      /beat No. 10 The Undigestibles 2–0/,
      /beat No. 2 Baggin Rights 2–0/,
      /beat No. 3 Happy Valley Hole Hunters 2–0/,
      /beat No. 8 Toss D.Bag 2–0/,
      /Grand Final: beat No. 4 Wrong Hole 2–1. Won the title./,
    ]);
    await expect(card.getByText('2–1', { exact: true })).toHaveClass(/bg-paper-orange/);
  });

  test('keeps the two title sentences together on desktop and reflows at 320px', async ({
    page,
  }) => {
    for (const [team, words] of [
      [CUZZO, 'Eight titles. This one took two finals.'],
      [DOGS, 'They both swept us. We beat both for the title.'],
    ]) {
      await page.setViewportSize(WIDE);
      await stubFall2026(page, team);
      const card = await openCard(page, team);
      const title = card.getByText(words);
      await expect(title).toBeVisible();
      await page.evaluate(() => document.fonts.ready);
      const lines = await title.evaluate((element) => {
        const style = getComputedStyle(element);
        return [style.whiteSpace, Math.round(element.clientHeight / parseFloat(style.lineHeight))];
      });
      expect(lines).toEqual(['pre-line', 2]);
      await page.setViewportSize({ width: 320, height: 800 });
      await expect(title).toHaveCSS('white-space', 'normal');
      expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBe(320);
    }
  });

  test('offers the runner-up route as well as the original October night', async ({ page }) => {
    const team = 'Here for Fireball';
    await stubFall2026(page, team);
    const card = await openCard(page, team);
    await picker(page).selectOption('runner-up');
    await expect(card.getByText('One game from forcing a reset.')).toBeVisible();
    await expect(card.getByRole('listitem').last()).toContainText(
      /Grand Final: lost to Hole Enchilada Dogs 1–2/
    );
    await picker(page).selectOption({ label: 'The night of October 8' });
    await expect(card.getByText('Two matches, both won 2–1.')).toBeVisible();
  });

  test('withholds a corrected championship across the linked profile, but keeps earlier titles', async ({
    page,
  }) => {
    const tables = fall2026Tables(CUZZO);
    const final = tables.playoffs.find((row) => row.id.startsWith('caa82185'));
    if (!final) throw new Error('missing reset final');
    Object.assign(final, { winner_id: final.team1_id, team1_score: 2, team2_score: 1 });
    await stubFall2026(page, CUZZO, { tables });
    const badges = tables.stats.slice(0, 2).map(({ season_id, seasons }) => ({
      id: season_id,
      team_id: teamId(CUZZO),
      badge_type: 'competitive_champion',
      season_id,
      seasons,
      awarded_at: seasons.start_date,
      is_active: true,
    }));
    await page.route(/\/rest\/v1\/team_badge_events/, (route) =>
      route.fulfill(
        route.request().method() === 'OPTIONS' ? jsonResponse(null, 204) : jsonResponse(badges)
      )
    );
    // Detect even a short-lived stale row while the card proof is still loading.
    await page.addInitScript(() => {
      new MutationObserver(() => {
        if (
          [...document.querySelectorAll('#career li')].some((row) =>
            /Fall 2026\s*Champion/.test(row.textContent ?? '')
          )
        )
          document.documentElement.dataset.staleFinish = 'shown';
      }).observe(document, { subtree: true, childList: true, characterData: true });
    });
    const card = await openCard(page, CUZZO, `?card=${FALL_2026}&moment=title`);
    await expect(card).toContainText('finish is unverified');
    const career = page.getByRole('region', { name: 'Career & Achievements' });
    await expect(career.getByRole('listitem').first()).toContainText('Place under review');
    await expect(career.getByRole('listitem').filter({ hasText: 'Champion' })).toHaveCount(7);
    await expect(career.getByText('Championships').locator('../..')).toContainText('7');
    const chart = career.getByRole('img', { name: /Line chart/ });
    await expect(chart).toHaveAccessibleName(/Fall 2026/);
    await expect(chart).not.toHaveAccessibleName(/Fall 2026[^;]*Champion/);
    await expect(career.getByRole('button', { name: /Summer 2 2026/ })).toHaveCount(1);
    await expect(career.getByRole('button', { name: /Fall 2026/ })).toHaveCount(0);
    await expect(page.locator('html')).not.toHaveAttribute('data-stale-finish', 'shown');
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

    await expect(picker(page)).toHaveValue('first-win-ours');
    await picker(page).selectOption('first-win');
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
    await expect(page).toHaveURL(/\/compare.*matches=all/);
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
  test('copies one fact and the pinned address, leaving the scores on the card', async ({
    page,
    context,
  }) => {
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
    await expect(page.getByText('Eight titles. This one took two finals.')).toBeVisible();
  });

  test('keeps the regular-season scope in the Game 3 message', async ({ page, context }) => {
    await context.grantPermissions(['clipboard-read', 'clipboard-write']);
    const team = 'Seize the Maize';
    await stubFall2026(page, team);
    await openCard(page, team);
    await page.getByRole('button', { name: 'Copy text and link' }).click();
    await expect(page.getByText('Text and link copied.')).toBeVisible();
    const text = await page.evaluate(() => navigator.clipboard.readText());
    expect(text.split('\n')).toEqual([
      'Seize the Maize · Fall 2026',
      'Regular season · 4–0 when it went to Game 3.',
      `${new URL(page.url()).origin}/teams/${teamId(team)}?card=${FALL_2026}&moment=game-3`,
    ]);
    if (process.env.AUDIT_SHOTS) writeFileSync(process.env.AUDIT_SHOTS + '/maize.txt', text);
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

  for (const [team, filename] of [
    [DOGS, 'hole-enchilada-dogs'],
    [CUZZO, 'cuzzos-clinic'],
    [BANDITS, 'sweat-bandits'],
  ]) {
    test(`saves ${team} at 1080 by 1350, with the words inside the frame`, async ({ page }) => {
      await stubFall2026(page, team);
      await openCard(page, team);
      const downloading = page.waitForEvent('download');
      await page.getByRole('button', { name: 'Save picture' }).click();
      const download = await downloading;
      // It says what the browser can know: the download began.
      await expect(page.getByText(/^Picture made\. The download started/)).toBeVisible();
      expect(download.suggestedFilename()).toBe(`${filename}-fall-2026.png`);
      const png = readFileSync(await download.path());
      await test.info().attach(filename, { body: png, contentType: 'image/png' });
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
          const found = new Set<number>();
          for (let i = 0; i < pixels.length; i += 4) {
            found.add((pixels[i] << 16) | (pixels[i + 1] << 8) | pixels[i + 2]);
            if (found.size > 10) break;
          }
          return found.size;
        };
        // All three championship pictures retain an orange score in the final row.
        const orange = context.getImageData(880, 1000, 120, 124).data;
        const hasFinal = orange.some(
          (red, i) => i % 4 === 0 && red === 229 && orange[i + 1] === 109 && orange[i + 2] === 18
        );
        return {
          hasFinal,
          size: [image.naturalWidth, image.naturalHeight],
          // One flat color in each margin: nothing ran over the edge.
          margins: [
            colorsIn(0, 0, 60, canvas.height),
            colorsIn(canvas.width - 60, 0, 60, canvas.height),
            colorsIn(0, canvas.height - 60, canvas.width, 60),
          ],
          middle: colorsIn(72, 600, 936, 500),
        };
      }, png.toString('base64'));
      expect(seen.hasFinal).toBe(true);
      expect(seen.size).toEqual([1080, 1350]);
      expect(seen.margins).toEqual([1, 1, 1]);
      expect(seen.middle).toBeGreaterThan(10);
    });
  }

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
