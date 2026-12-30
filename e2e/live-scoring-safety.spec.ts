import { mkdirSync } from 'node:fs';
import { join } from 'node:path';

import type { Locator, Page } from '@playwright/test';
import { expect, test } from '@playwright/test';

import { uuid } from './helpers/leagueMocks';
import {
  AWAY,
  GAME_ID,
  HOME,
  type League,
  MATCH_ID,
  openMatch,
  type Row,
  savedRound,
  storedGame,
  tap,
} from './helpers/liveMatch';

/**
 * Undo, Save Round and End Game while the match changes under the scorer: the
 * other phone, a double press, a signal that goes and comes back. The league is
 * a made-up one in memory, so a test can be the other phone.
 */

const SHOTS_DIR = process.env.SAFETY_SHOTS ?? '/tmp/shots/live-scoring-safety';
mkdirSync(SHOTS_DIR, { recursive: true });

test.use({ viewport: { width: 390, height: 844 } });

const status = (page: Page) => page.getByTestId('round-status');
const undoButton = (page: Page) => page.getByRole('button', { name: 'Undo last round' });
const question = (page: Page) => page.getByRole('alertdialog', { name: 'Undo last round?' });
/** What the question turns into when something overtakes it. */
const outcome = (page: Page, name: string) => page.getByRole('alertdialog', { name });
const yes = (page: Page) => question(page).getByRole('button', { name: 'Undo round' });
const deletes = (league: League) =>
  league.roundWrites.filter(({ method }) => method === 'DELETE').map(({ url }) => url);
const saves = (league: League) => league.roundWrites.filter(({ method }) => method === 'POST');
const threeRounds = () => [savedRound(1, 5, 0), savedRound(2, 0, 4), savedRound(3, 6, 3)];

/** The other phone files a round, and this page hears about it. */
const otherPhoneSaves = (league: League, round: Row) => {
  league.rounds.push(round);
  league.live.send({ table: 'match_rounds', type: 'INSERT', record: round });
};
const otherPhoneRemoves = (league: League, id: unknown) => {
  league.rounds = league.rounds.filter((round) => round.id !== id);
  league.live.send({ table: 'match_rounds', type: 'DELETE', old: { id, match_id: MATCH_ID } });
};

test.describe('undo is about the round the scorer saw', () => {
  const open = async (page: Page) => {
    const league = await openMatch(page, { rounds: threeRounds(), isLive: true });
    await expect(page.getByText('Live updates: on')).toBeVisible();
    await undoButton(page).click();
    await expect(question(page)).toContainText('This removes round 3 (6–3) from Game 1.');
    return league;
  };

  test('a valid undo removes that one row, and the round can be entered again', async ({
    page,
  }) => {
    const league = await open(page);
    await yes(page).dblclick();
    await expect(page.getByText('Round 3', { exact: true })).toBeVisible();
    await expect(undoButton(page)).toBeEnabled();
    expect(deletes(league)).toHaveLength(1);
    expect(Object.fromEntries(deletes(league)[0].searchParams)).toMatchObject({
      id: `eq.${uuid(903)}`,
      game_id: `eq.${GAME_ID}`,
      round_number: 'eq.3',
      team1_score: 'eq.6',
      team2_score: 'eq.3',
    });
    expect(league.rounds.map(({ round_number }) => round_number)).toEqual([1, 2]);

    await tap(page, HOME.name, 0);
    await tap(page, AWAY.name, 9);
    await page.getByRole('button', { name: 'Save Round' }).click();
    await expect(status(page)).toHaveText('Round 3 saved to the league.');
    // The new round 3 can be undone at once, by its own id.
    await undoButton(page).click();
    await expect(question(page)).toContainText('This removes round 3 (0–9) from Game 1.');
  });

  test('round 4 arrives while the question is open', async ({ page }) => {
    const league = await open(page);
    otherPhoneSaves(league, savedRound(4, 0, 7));

    const saved = outcome(page, 'Round 4 was saved.');
    await expect(saved).toContainText('Nothing was removed.');
    await expect(saved).not.toContainText('This removes');
    await expect(saved.getByRole('button')).toHaveText(['Check score']);
    await page.screenshot({ path: join(SHOTS_DIR, 'undo-stopped-390.png') });

    // To the updated score, by keyboard too: the button has the focus already.
    await page.keyboard.press('Enter');
    await expect(saved).toHaveCount(0);
    await expect(
      page.getByRole('group', { name: `Game 1 score: ${HOME.name} 8, ${AWAY.name} 11` })
    ).toBeFocused();
    await undoButton(page).click();
    await expect(question(page)).toContainText('This removes round 4 (0–7) from Game 1.');
    await yes(page).click();
    await expect.poll(() => league.rounds.length).toBe(3);
    expect(deletes(league).map((url) => url.searchParams.get('id'))).toEqual([`eq.${uuid(904)}`]);
  });

  test('round 3 is removed and entered again with the same score', async ({ page }) => {
    const league = await open(page);
    otherPhoneRemoves(league, uuid(903));
    await expect(outcome(page, 'Round 3 is already removed.')).toBeVisible();
    otherPhoneSaves(league, savedRound(3, 6, 3, { id: uuid(913) }));
    await expect(outcome(page, 'Round 3 was entered again.')).toBeVisible();
    await expect(page.getByRole('button', { name: 'Undo round' })).toHaveCount(0);
    expect(deletes(league)).toHaveLength(0);
    expect(league.rounds).toHaveLength(3);
  });

  test('round 4 is saved, and this phone has not heard of it', async ({ page }) => {
    const league = await open(page);
    league.rounds.push(savedRound(4, 0, 7));
    await yes(page).click();

    await expect(page.getByText('The rounds changed', { exact: true })).toBeVisible();
    await expect(page.getByText(/Round 4 was saved\. Nothing was removed\./).first()).toBeVisible();
    await expect(page.getByText('Round 5', { exact: true })).toBeVisible();
    expect(deletes(league)).toHaveLength(0);
    expect(league.rounds).toHaveLength(4);
  });

  test('two scorers undo at the same moment: one round goes, not two', async ({ page }) => {
    const league = await open(page);
    // The other phone's undo lands after this phone has read the match.
    league.hold = (method) => {
      if (method === 'DELETE') league.rounds = league.rounds.filter(({ id }) => id !== uuid(903));
      return undefined;
    };
    await yes(page).click();
    await expect(page.getByText(/Round 3 is already removed\./).first()).toBeVisible();
    await expect(page.getByText('Round 3', { exact: true })).toBeVisible();
    expect(league.rounds.map(({ round_number }) => round_number)).toEqual([1, 2]);
  });

  test('no signal: nothing is sent, now or later', async ({ page, context }) => {
    const league = await open(page);
    await context.setOffline(true);
    await expect(outcome(page, 'There is no signal.')).toContainText('Nothing was removed.');
    await context.setOffline(false);
    await page.waitForTimeout(500);
    // The signal is back, and "Undo round" does not come back under the thumb.
    await expect(outcome(page, 'There is no signal.')).toBeVisible();
    await expect(page.getByRole('button', { name: 'Undo round' })).toHaveCount(0);
    expect(deletes(league)).toHaveLength(0);
  });

  test('the game ends on another phone: the question closes and says so', async ({ page }) => {
    const league = await open(page);
    const ended = storedGame(1, { status: 'completed', winner_team_id: HOME.team_id });
    league.games = [ended];
    league.live.send({ table: 'games', type: 'UPDATE', record: ended });
    await expect(page.getByText('The undo was closed. Nothing was removed.').first()).toBeVisible();
    await expect(question(page)).toHaveCount(0);
    expect(deletes(league)).toHaveLength(0);
  });
});

test.describe('one press of Save Round is one round', () => {
  /** Two presses in one browser task: no render, and no request, in between. */
  const pressTwice = (page: Page) =>
    page.getByRole('button', { name: 'Save Round' }).evaluate((button: HTMLButtonElement) => {
      button.click();
      button.click();
    });

  test('with a signal, and again after a refusal', async ({ page }) => {
    const league = await openMatch(page);
    await tap(page, HOME.name, 8);
    await tap(page, AWAY.name, 5);
    league.failNext = { code: '57014', status: 500 };
    await pressTwice(page);
    await expect(status(page)).toHaveText(/Round 1 did not save/, { timeout: 15_000 });
    expect(saves(league)).toHaveLength(1);
    expect(league.rounds).toHaveLength(0);

    await pressTwice(page);
    await expect(status(page)).toHaveText('Round 1 saved to the league.');
    await expect(page.getByText('This round was already saved.')).toHaveCount(0);
    expect(saves(league)).toHaveLength(2);
    expect(league.rounds).toHaveLength(1);
  });

  test('with no signal: one round held, one round sent, the next one free', async ({
    page,
    context,
  }) => {
    const league = await openMatch(page);
    await context.setOffline(true);
    await tap(page, HOME.name, 8);
    await tap(page, AWAY.name, 5);
    await pressTwice(page);
    await expect(status(page)).toHaveText(/1 round held, not sent/);
    await tap(page, HOME.name, 0);
    await tap(page, AWAY.name, 7);
    await pressTwice(page);
    await expect(status(page)).toHaveText(/2 rounds held, not sent/);

    await context.setOffline(false);
    await expect.poll(() => league.rounds.length, { timeout: 15_000 }).toBe(2);
    await page.waitForTimeout(500);
    expect(saves(league)).toHaveLength(2);
    expect(league.rounds.map((round) => [round.team1_score, round.team2_score])).toEqual([
      [8, 5],
      [0, 7],
    ]);
  });
});

test.describe('End Game stays where it is', () => {
  const endGame = (page: Page) => page.getByRole('button', { name: /^End Game \d$/ });
  /** Page pixels, so that a scroll does not count as a move. */
  const spot = (page: Page) =>
    endGame(page).evaluate((button) => {
      const box = button.getBoundingClientRect();
      return [box.x, box.y + window.scrollY, box.width, box.height].map(Math.round);
    });
  const heard = (page: Page) =>
    page
      .getByRole('status')
      .filter({ hasText: /^Game \d: .* won/ })
      .allTextContents();

  const FIRST = [savedRound(1, 12, 0), savedRound(2, 5, 0)];
  const SECOND = [savedRound(1, 0, 12), savedRound(2, 0, 5)];
  const wonFirst = storedGame(1, { status: 'completed', winner_team_id: AWAY.team_id });
  const inGame2 = (rounds: Row[]) => rounds.map((round) => ({ ...round, game_id: uuid(701) }));

  for (const { name, options, last, result, next, textSize } of [
    {
      name: 'the first team wins',
      options: { rounds: FIRST },
      last: [4, 0],
      result: `Game 1: ${HOME.name} won 21–0.`,
      next: 'Next: set up Game 2.',
      textSize: '100%',
    },
    {
      name: 'the second team wins the match',
      options: { rounds: inGame2(SECOND), games: [wonFirst, storedGame(2)] },
      last: [0, 4],
      result: `Game 2: ${AWAY.name} won 21–0.`,
      next: 'Next: review the match result.',
      textSize: '100%',
    },
    {
      name: 'text at 200%',
      options: { rounds: SECOND },
      last: [0, 4],
      result: `Game 1: ${AWAY.name} won 21–0.`,
      next: 'Next: set up Game 2.',
      textSize: '200%',
    },
  ]) {
    test(`at 320 px through no signal and back: ${name}`, async ({ page, context }) => {
      await page.setViewportSize({ width: 320, height: 568 });
      await page.emulateMedia({ reducedMotion: 'reduce' });
      await page.addInitScript((size) => {
        addEventListener('DOMContentLoaded', () => {
          document.documentElement.style.fontSize = size;
        });
      }, textSize);
      const league = await openMatch(page, options);
      let letGo: () => void = () => undefined;
      league.hold = (method) =>
        method === 'POST' ? new Promise((resolve) => (letGo = resolve)) : undefined;
      await context.setOffline(true);
      await tap(page, HOME.name, last[0]);
      await tap(page, AWAY.name, last[1]);
      for (const answer of await page.getByRole('button', { name: /in \/ \d on$/ }).all()) {
        await page.waitForTimeout(650);
        await answer.click();
        break;
      }
      await page.getByRole('button', { name: 'Save Round' }).click();
      // End Game can come up under the resting pointer. A hovered button is pressed in by
      // 2 px, which is not a move of the page.
      await page.mouse.move(0, 0);

      const note = page.getByTestId('end-game-note');
      await expect(note).toHaveText(/^Waiting for a signal/);
      await expect(endGame(page)).toBeDisabled();
      const before = await spot(page);
      expect(before[3]).toBeGreaterThanOrEqual(48);
      // Not settled: the held round can still be refused.
      expect(await heard(page)).toEqual([]);
      await endGame(page).scrollIntoViewIfNeeded();
      await page.screenshot({ path: join(SHOTS_DIR, `end-game-waiting-${textSize}.png`) });

      await context.setOffline(false);
      await expect(note).toHaveText(/^Waiting for the last round to be filed/);
      expect(await spot(page)).toEqual(before);
      await expect.poll(() => saves(league).length).toBe(1);
      letGo();
      await expect(endGame(page)).toBeEnabled({ timeout: 15_000 });
      await expect(note).toHaveText('Wrong score? Undo the last round instead of ending the game.');
      expect(await spot(page)).toEqual(before);
      expect(await heard(page)).toEqual([`${result} ${next}`]);
      await page.screenshot({ path: join(SHOTS_DIR, `end-game-ready-${textSize}.png`) });

      // The signal goes once more, with nothing held. Still in place, and said once.
      await context.setOffline(true);
      await expect(endGame(page)).toBeDisabled();
      expect(await spot(page)).toEqual(before);
      expect(await heard(page)).toEqual([`${result} ${next}`]);
      await context.setOffline(false);
      await expect(endGame(page)).toBeEnabled();
      expect(await spot(page)).toEqual(before);
      expect(
        await page.evaluate(() => document.documentElement.scrollWidth - window.innerWidth)
      ).toBeLessThanOrEqual(0);

      // Keyboard only: open, back out, and the focus is on the button again.
      await endGame(page).focus();
      await page.keyboard.press('Enter');
      const dialog = page.getByRole('alertdialog', { name: /^End Game \d\?/ });
      await expect(dialog).toContainText(next);
      await page.keyboard.press('Escape');
      await expect(endGame(page)).toBeFocused();
      expect(league.gameWrites).toHaveLength(0);
    });
  }
});

/**
 * The open questions, not the page behind them: at 200% text the page fitted a
 * 320 px phone while Undo ran 95 px and End Game 132 px past their own edge.
 */
test.describe('the open questions fit, and every word can be reached', () => {
  const setText = (page: Page, size: number, scheme: 'light' | 'dark') =>
    page.addInitScript(
      ([percent, theme]) => {
        localStorage.setItem('theme', theme);
        addEventListener('DOMContentLoaded', () => {
          document.documentElement.style.fontSize = percent;
        });
      },
      [`${size}%`, scheme] as const
    );

  /** Every way the open box can hide something from the reader. */
  const problems = (box: Locator) =>
    box.evaluate(async (dialog) => {
      // It grows in; measured half way, everything in it is smaller.
      await Promise.all(dialog.getAnimations().map((fade) => fade.finished));
      const found: string[] = [];
      if (dialog.scrollWidth > dialog.clientWidth) {
        found.push(`wider by ${dialog.scrollWidth - dialog.clientWidth}`);
      }
      const frame = dialog.getBoundingClientRect();
      if (frame.left < 0 || frame.right > innerWidth) found.push('past the side of the screen');
      if (frame.top < 0 || frame.bottom > innerHeight) found.push('past the top or bottom');
      // Room for the focus outline: 2px wide, 2px out.
      const edge = 4;
      for (const part of dialog.querySelectorAll<HTMLElement>('h2, p, button, li span')) {
        const at = part.getBoundingClientRect();
        if (!at.width) continue;
        if (part.scrollWidth > part.clientWidth + 1 && part.clientWidth) {
          found.push(`cut: ${part.textContent}`);
        }
        if (at.left - edge < frame.left || at.right + edge > frame.right) {
          found.push(`outside: ${part.textContent}`);
        }
        if (part.tagName === 'BUTTON') {
          if (at.height < 44) found.push(`small: ${part.textContent}`);
          part.scrollIntoView({ block: 'nearest' });
          const now = part.getBoundingClientRect();
          if (now.top < frame.top || now.bottom > frame.bottom) {
            found.push(`not reachable: ${part.textContent}`);
          }
        }
      }
      dialog.scrollTop = 0;
      return found;
    });

  const won = (side: 'HOME' | 'AWAY') =>
    side === 'HOME'
      ? [savedRound(1, 12, 0), savedRound(2, 9, 0)]
      : [savedRound(1, 0, 12), savedRound(2, 0, 9)];

  for (const { width, height } of [
    { width: 320, height: 568 },
    { width: 390, height: 844 },
    { width: 1440, height: 900 },
  ]) {
    for (const size of [100, 150, 200]) {
      const scheme = size === 150 ? 'dark' : 'light';
      const shot = (page: Page, name: string) =>
        page.screenshot({ path: join(SHOTS_DIR, `${name}-${width}-${size}.png`) });

      test(`Undo and its outcome at ${width} px, ${size}% text`, async ({ page }) => {
        await page.setViewportSize({ width, height });
        await page.emulateMedia({ reducedMotion: 'reduce' });
        await setText(page, size, scheme);
        const league = await openMatch(page, { rounds: threeRounds(), isLive: true });
        await expect(page.getByText('Live updates: on')).toBeVisible();
        await undoButton(page).click();
        await expect(question(page)).toBeVisible();
        expect(await problems(question(page))).toEqual([]);
        await shot(page, 'undo-open');

        otherPhoneSaves(league, savedRound(4, 0, 7));
        const saved = outcome(page, 'Round 4 was saved.');
        await expect(saved).toBeVisible();
        expect(await problems(saved)).toEqual([]);
        await shot(page, 'undo-overtaken');
      });

      for (const side of ['HOME', 'AWAY'] as const) {
        test(`End Game, ${side} won, at ${width} px, ${size}% text`, async ({ page, context }) => {
          await page.setViewportSize({ width, height });
          await page.emulateMedia({ reducedMotion: 'reduce' });
          await setText(page, size, scheme);
          await openMatch(page, { rounds: won(side) });
          await page.getByRole('button', { name: 'End Game 1' }).click();
          const box = page.getByRole('alertdialog', { name: /^End Game 1\?/ });
          await expect(box).toContainText('Next: set up Game 2.');
          expect(await problems(box)).toEqual([]);
          await shot(page, `end-game-${side}`);

          // The warning has its own room: "End game" does not move under a thumb.
          const end = box.getByRole('button', { name: 'End game' });
          const before = await end.boundingBox();
          await context.setOffline(true);
          await expect(box.getByRole('status')).toHaveText('Waiting for a signal.');
          expect(await end.boundingBox()).toEqual(before);
          expect(await problems(box)).toEqual([]);
          await shot(page, `end-game-${side}-no-signal`);
        });
      }
    }
  }

  test('the other phone takes the win back while End Game is asked', async ({ page }) => {
    const league = await openMatch(page, { rounds: won('HOME'), isLive: true });
    await expect(page.getByText('Live updates: on')).toBeVisible();
    await page.getByRole('button', { name: 'End Game 1' }).click();
    await expect(page.getByRole('alertdialog')).toBeVisible();
    otherPhoneRemoves(league, uuid(902));
    await expect(
      page.getByText('The question to end the game was closed. Check the score.').first()
    ).toBeVisible();
    await expect(page.getByRole('alertdialog')).toHaveCount(0);
    expect(league.gameWrites).toHaveLength(0);
  });

  test('Reopen, after the match is decided, at 320 px and 200% text', async ({ page }) => {
    await page.setViewportSize({ width: 320, height: 568 });
    await setText(page, 200, 'light');
    const over = (game: number) =>
      storedGame(game, {
        status: 'completed',
        winner_team_id: AWAY.team_id,
        team2_score: 21,
        completed_at: '2026-01-01T00:20:00Z',
      });
    await openMatch(page, { games: [over(1), over(2)] });
    await page.getByRole('button', { name: /^Reopen Game 2/ }).click();
    const box = page.getByRole('alertdialog', { name: 'Reopen Game 2?' });
    await expect(box).toBeVisible();
    expect(await problems(box)).toEqual([]);
  });
});
