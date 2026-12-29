import { expect as check, test } from '@playwright/test';

import { FALL_2026, INTERMEDIATE, stubFall2026, teamId } from './helpers/fall2026';
import { jsonResponse } from './helpers/supabaseMocks';

const expect = check.configure({ timeout: 15000 });
test.use({ viewport: { width: 390, height: 844 }, reducedMotion: 'reduce' });
test('a title opens the team’s recorded path, with a keyboard jump to the full bracket and Back to the card', async ({
  page,
}) => {
  const team = 'Sweat Bandits';
  await stubFall2026(page, team);
  const url = '/teams/' + teamId(team) + '?card=' + FALL_2026;
  await page.goto(url);
  const link = page
    .getByRole('article', { name: team })
    .getByRole('link', { name: 'See the bracket' });
  await expect(link).toHaveAttribute(
    'href',
    '/playoffs?season=' + FALL_2026 + '&bracket=' + INTERMEDIATE + '&team=' + teamId(team)
  );
  await link.focus();
  const scroll = await page.evaluate(() => window.scrollY);
  await link.press('Enter');
  const path = page.getByRole('region', { name: team + ' playoff path' });
  await expect(path).toBeVisible();
  await expect(path.getByRole('listitem')).toHaveCount(5);
  await expect(path.getByRole('listitem').last()).toContainText(/Grand Final.*Wrong Hole.*2–1/);
  if (process.env.AUDIT_SHOTS)
    await page.screenshot({ path: process.env.AUDIT_SHOTS + '/path.png' });
  await path.getByRole('button', { name: /Full bracket/ }).press('Enter');
  await expect(page.getByRole('heading', { name: 'Full bracket' })).toBeFocused();
  await page.goBack();
  await expect(link).toBeFocused();
  await expect(page).toHaveURL(url);
  await expect
    .poll(async () => Math.abs((await page.evaluate(() => window.scrollY)) - scroll))
    .toBeLessThan(6);
});

test('a past date opens only that league night ahead of the season recap', async ({ page }) => {
  const team = "Cuzzo's Clinic";
  await stubFall2026(page, team);
  const names = [team, 'Offdogs', 'Pepperoni Cheesers'];
  await page.route(/\/rest\/v1\/teams\?/, (r) =>
    r.fulfill(jsonResponse(names.map((name) => ({ id: teamId(name), name }))))
  );
  await page.route(/\/rest\/v1\/team_season_stats\?/, (r) =>
    r.fulfill(
      jsonResponse(
        names.map((name) => ({
          team_id: teamId(name),
          season_id: FALL_2026,
          division_name: 'Competitive',
          champion: name === team,
          match_wins: 1,
          match_losses: 1,
          game_wins: 3,
          game_losses: 2,
          teams: { name },
        }))
      )
    )
  );
  await page.route(/\/rest\/v1\/team_timeslots/, (r) =>
    r.fulfill(
      jsonResponse([
        {
          id: teamId(team),
          team_id: teamId(team),
          match_date: '2026-10-15',
          timeslot: '19:30:00',
          teams: { name: team },
        },
      ])
    )
  );
  await page.goto('/schedule?date=2026-10-15');
  await page.getByRole('tab', { name: /Completed/i }).click();
  const recap = page.getByRole('link', { name: 'View Fall 2026 recap' });
  await expect(recap).toHaveAttribute('href', '/history?date=2026-10-15#season-' + FALL_2026);
  await recap.click();
  await expect(page.getByRole('heading', { name: /October 15/ })).toBeVisible();
  const games = page.getByRole('link', { name: /Open match log/ });
  await expect(games).toHaveCount(2);
  await expect(games.last()).toHaveAttribute(
    'href',
    '/compare?team1=' + teamId(team) + '&team2=' + teamId(names[2]) + '&matches=all'
  );
  if (process.env.AUDIT_SHOTS)
    await page.screenshot({ path: process.env.AUDIT_SHOTS + '/history.png' });
  await page.goBack();
  await expect(page).toHaveURL(/date=2026-10-15/);
  await expect(recap).toBeFocused();
});
