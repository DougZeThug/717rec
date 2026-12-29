import { expect, type Page, test } from '@playwright/test';

import { FALL_2026, fall2026Tables, INTERMEDIATE, teamId } from './helpers/fall2026';
import { jsonResponse, stubSupabase } from './helpers/supabaseMocks';

const names = ["Cuzzo's Clinic", 'Sweat Bandits', 'Hole Enchilada Dogs'];
/** The three division title fixtures, plus both interruptions of the ten-season run. */
const stubEdition = async (page: Page) => {
  const cards = names.map(fall2026Tables);
  const { field, playoffs, seeds } = cards[1];
  const named = new Map([...names, 'Offdogs', 'Sha-Bags'].map((name) => [teamId(name), name]));
  const stats = cards.flatMap(({ stats }, i) =>
    stats.map((row) => ({ ...row, team_id: teamId(names[i]) }))
  );
  for (const [team, name, start] of [
    ['Offdogs', 'Fall 2025', '2025-10-02'],
    ['Sha-Bags', 'Summer 1 2026', '2026-06-18'],
  ]) {
    stats.push({
      ...stats[1],
      team_id: teamId(team),
      season_id: `${start}-title`,
      seasons: { ...stats[1].seasons, name, start_date: start },
    });
  }
  const tables: Record<string, unknown[]> = {
    teams: field.map(({ team_id }, i) => ({
      id: team_id,
      name: named.get(team_id) ?? `Opponent ${i}`,
    })),
    seasons: [
      ...new Map(
        stats.map((row) => [row.season_id, { id: row.season_id, ...row.seasons }])
      ).values(),
    ],
    team_season_stats: stats.map((row) => ({
      ...row,
      game_wins: 0,
      game_losses: 0,
      power_score: null,
    })),
    matches_archive: [
      ...new Map(cards.flatMap((card) => card.regular).map((row) => [row.id, row])).values(),
    ],
    playoff_matches: playoffs.filter((row) => row.winner_id),
    brackets: [...new Set(playoffs.map((row) => row.bracket_id))].map((id) => ({
      id,
      season_id: FALL_2026,
      format: 'Double Elimination',
      uses_brackets_manager: true,
      participant:
        id === INTERMEDIATE
          ? Object.entries(seeds).map(([team, position]) => ({ team_id: teamId(team), position }))
          : [],
    })),
  };
  await stubSupabase(page);
  await page.route(
    /\/rest\/v1\/(seasons|teams|team_season_stats|matches_archive|brackets|playoff_matches)\?/,
    (route) => {
      const { pathname, searchParams } = new URL(route.request().url());
      const live = searchParams.has('is_active') || searchParams.has('playoffs_active');
      return route.fulfill(
        route.request().method() === 'OPTIONS'
          ? jsonResponse(null, 204)
          : jsonResponse(live ? [] : tables[pathname.split('/').pop() ?? ''])
      );
    }
  );
};

test('a ten-season title strip followed by three champions and ordinary team links', async ({
  page,
}) => {
  await page.clock.setFixedTime(new Date('2026-12-29T16:00:00Z'));
  await stubEdition(page);
  await page.goto('/insights');
  const section = page
    .locator('section')
    .filter({ has: page.getByRole('heading', { name: 'Three ways to win it.' }) })
    .last();
  const dynasty = page
    .locator('section')
    .filter({ has: page.getByRole('heading', { name: 'The top title' }) })
    .last();
  await expect(dynasty.getByRole('listitem')).toHaveCount(10);
  await expect(section.getByRole('listitem')).toHaveCount(3);
  for (const [i, summary] of [
    'Two finals for title No. 8.',
    'Seeded seventh. Four sweeps, then a 2–1 final.',
    'Swept by both. Beat both for the title.',
  ].entries()) {
    const row = section.getByRole('listitem').nth(i);
    await expect(row.getByText(summary)).toBeVisible();
    await expect(row.getByRole('link', { name: names[i] })).toHaveAttribute(
      'href',
      `/teams/${teamId(names[i])}`
    );
  }
  for (const width of [390, 1440]) {
    await page.setViewportSize({ width, height: 1000 });
    await page.evaluate(() => document.fonts.ready);
    await expect.poll(() => page.evaluate(() => document.documentElement.scrollWidth)).toBe(width);
    if (process.env.INSIGHTS_SHOTS) {
      await section.evaluate((el) => el.scrollIntoView({ block: 'center', behavior: 'instant' }));
      await section.screenshot({ path: `${process.env.INSIGHTS_SHOTS}/champions-${width}.png` });
      await dynasty.evaluate((el) => el.scrollIntoView({ block: 'center', behavior: 'instant' }));
      await dynasty.screenshot({ path: `${process.env.INSIGHTS_SHOTS}/dynasty-${width}.png` });
    }
  }
});
