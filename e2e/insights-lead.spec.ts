import { expect, type Page, test } from '@playwright/test';

import { jsonResponse, stubSupabase } from './helpers/supabaseMocks';

/**
 * The lead story of Insights and the matches behind it. "See the 14 matches"
 * went to Compare, and the reader had to find the match list there. The list
 * now opens at once, and Back from the opponent's page finds it as it was left.
 *
 * The series is real: 3 Amigos and Pepperoni Cheesers, 7–7 in matches, as it
 * was stored on the morning after they met in week 4 of Fall 2026.
 */

const AMIGOS = '9ee2b996-99f6-446c-be20-8255ca75d8c8';
const CHEESERS = 'c9d644a4-4e5a-43a0-9805-9d93299cda35';
const PAIR = { team1: AMIGOS, team2: CHEESERS };
const NAMES: Record<string, string> = {
  [AMIGOS]: '3 Amigos',
  [CHEESERS]: 'Pepperoni Cheesers',
};

/** Friday, 10 AM in the league. */
const MORNING_AFTER = new Date('2026-10-23T14:00:00Z');

const SEASONS = [
  ['Spring 2025', '2025-04-24'],
  ['Summer 1 2025', '2025-06-12'],
  ['Summer 2 2025', '2025-08-07'],
  ['Fall 2025', '2025-10-02'],
  ['Winter 1 2026', '2026-01-08'],
  ['Winter 2 2026', '2026-03-05'],
  ['Spring 2026', '2026-04-23'],
  ['Summer 1 2026', '2026-06-18'],
  ['Summer 2 2026', '2026-08-13'],
  ['Fall 2026', '2026-10-01'],
].map(([name, start_date]) => ({
  id: `season-${start_date}`,
  name,
  start_date,
  end_date: null,
  is_active: name === 'Fall 2026',
  is_archived: false,
  playoffs_active: false,
  created_at: `${start_date}T00:00:00Z`,
}));
const seasonAt = (date: string) =>
  SEASONS.filter(({ start_date }) => start_date <= date.slice(0, 10)).pop() ?? SEASONS[0];

/** 'UTC time | games of 3 Amigos - games of Pepperoni Cheesers'. */
const REGULAR = `
2026-10-22T23:30 | 0-2
2026-08-14T00:00 | 2-1
2026-06-26T00:00 | 0-2
2026-05-14T23:30 | 2-0
2026-04-03T00:00 | 1-2
2026-01-30T00:00 | 2-1
2025-10-31T00:30 | 2-0
2025-08-07T23:30 | 1-2
2025-06-26T23:30 | 2-0
2025-04-24T04:00 | 2-0`;
/** 'season | half round | games'. The day of a playoff match is the day its row was made. */
const PLAYOFFS = `
Summer 2 2026 | winners 1 | 1-2
Summer 1 2026 | losers 2 | 1-2
Winter 1 2026 | winners 2 | 0-2
Summer 2 2025 | winners 2 | 2-0`;

/** Made up: 3 Amigos won three and tied one, then lost seven playoff matches. */
const TIED_REGULAR = `
2026-10-22T23:30 | 1-1
2026-08-14T00:00 | 2-1
2026-05-14T23:30 | 2-0
2025-10-31T00:30 | 2-0`;
const LOST_PLAYOFFS = ['Summer 2 2026', 'Summer 1 2026', 'Winter 1 2026', 'Summer 2 2025']
  .flatMap((name, index) => [
    `${name} | winners 1 | 0-2`,
    index < 3 ? `${name} | losers 1 | 1-2` : '',
  ])
  .filter(Boolean)
  .join('\n');

const readRows = (text: string) =>
  text
    .trim()
    .split('\n')
    .map((line) => line.split('|').map((part) => part.trim()));

/** Both ways round: the side a team is stored on must not matter. */
const readMatch = (index: number, games: string, date: string) => {
  const [amigos, cheesers] = games.split('-').map(Number);
  const isSwapped = index % 2 === 1;
  const [team1_id, team2_id] = isSwapped ? [CHEESERS, AMIGOS] : [AMIGOS, CHEESERS];
  const better = amigos > cheesers ? AMIGOS : CHEESERS;
  const winner_id = amigos === cheesers ? null : better;
  return {
    date,
    team1_id,
    team2_id,
    team1_name: NAMES[team1_id],
    team2_name: NAMES[team2_id],
    winner_id,
    loser_id: winner_id && (winner_id === AMIGOS ? CHEESERS : AMIGOS),
    winner_name: winner_id && NAMES[winner_id],
    location: null,
    iscompleted: true,
    team1_game_wins: isSwapped ? cheesers : amigos,
    team2_game_wins: isSwapped ? amigos : cheesers,
    team1_score: isSwapped ? cheesers : amigos,
    team2_score: isSwapped ? amigos : cheesers,
  };
};

const readRegular = (text: string) =>
  readRows(text).map(([time, games], index) => ({
    id: `regular-${index}`,
    season_id: seasonAt(time).id,
    ...readMatch(index, games, `${time}:00+00:00`),
  }));
const readPlayoffs = (text: string) =>
  readRows(text).map(([name, place, games], index) => {
    const season = SEASONS.find((row) => row.name === name) ?? SEASONS[0];
    const [match_type, round] = place.split(' ');
    return {
      id: `playoff-${index}`,
      bracket_id: `bracket-${season.id}`,
      match_type,
      round: Number(round),
      position: 1,
      brackets: { wb_champion_id: null, seasons: season },
      ...readMatch(index, games, `${season.start_date}T12:00:00+00:00`),
    };
  });

const regular = readRegular(REGULAR);
const playoffs = readPlayoffs(PLAYOFFS);

const teamRow = (id: string) => ({
  team_id: id,
  id,
  name: NAMES[id],
  logo_url: null,
  image_url: null,
  wins: 2,
  losses: 2,
  game_wins: 5,
  game_losses: 5,
  division_id: 'competitive',
  divisionname: 'Competitive',
  sos: 0.5,
  power_score: 0.5,
  career_power_score: 0.5,
  win_percentage: 0.5,
  game_win_percentage: 0.5,
  players: [],
  created_at: '2025-01-01T00:00:00.000Z',
  close_match_losses: 0,
});

const stubLeague = async (page: Page, played = { regular, playoffs }) => {
  await stubSupabase(page);
  const answer = (path: RegExp, rows: (url: URL) => unknown) =>
    page.route(path, (route) =>
      route.fulfill(
        route.request().method() === 'OPTIONS'
          ? jsonResponse(null, 204)
          : jsonResponse(rows(new URL(route.request().url())))
      )
    );
  /** The rows an `eq.` or `in.` filter on `column` leaves. */
  const only = <T extends object>(rows: T[], url: URL, column: keyof T & string) => {
    const filter = url.searchParams.get(column);
    return filter ? rows.filter((row) => filter.includes(String(row[column]))) : rows;
  };
  const teams = Object.keys(NAMES).map(teamRow);
  await answer(/\/rest\/v1\/v_team_details/, (url) => only(teams, url, 'team_id'));
  await answer(/\/rest\/v1\/teams\?/, (url) => only(teams, url, 'id'));
  await answer(/\/rest\/v1\/seasons/, (url) =>
    only(only(SEASONS, url, 'is_active'), url, 'playoffs_active')
  );
  await answer(/\/rest\/v1\/brackets/, () =>
    SEASONS.map(({ id }) => ({ id: `bracket-${id}`, season_id: id }))
  );
  await answer(/\/rest\/v1\/matches\?/, () => played.regular.slice(0, 1));
  await answer(/\/rest\/v1\/matches_archive/, () => played.regular.slice(1));
  await answer(/\/rest\/v1\/playoff_matches/, (url) =>
    url.searchParams.has('bracket_id') ? [] : only(played.playoffs, url, 'id')
  );
  await answer(/\/rpc\/get_head_to_head_records/, () => [
    {
      team_id: AMIGOS,
      opponent_id: CHEESERS,
      matches_played: 14,
      wins: 7,
      losses: 7,
      game_wins: 18,
      game_losses: 16,
      win_pct: 50,
      last_played_at: null,
    },
  ]);
  await answer(/\/rpc\/get_opponent_match_history/, () => [...played.regular, ...played.playoffs]);
};

const openInsights = async (page: Page) => {
  await page.setViewportSize({ width: 390, height: 844 });
  await page.clock.setFixedTime(MORNING_AFTER);
  await stubLeague(page);
  await page.goto('/insights');
  const lead = page.getByRole('region', { name: /7 wins each/ });
  await expect(lead).toBeVisible();
  return lead;
};

const seeMatches = (page: Page) => page.getByRole('link', { name: /See the 14 matches/ });
const log = (page: Page) =>
  page.getByRole('dialog', { name: 'Head-to-Head vs Pepperoni Cheesers' });
const seeTeamPage = async (page: Page) => {
  await expect(page).toHaveURL(new RegExp(`/teams/${CHEESERS}`));
  await expect(page.getByRole('heading', { level: 1, name: 'Pepperoni Cheesers' })).toBeVisible();
};
const params = (page: Page) => Object.fromEntries(new URL(page.url()).searchParams);

test.describe('Insights: the lead story and its matches', () => {
  test('one tap opens the 14 matches the story counts', async ({ page }) => {
    const lead = await openInsights(page);
    await expect(lead.getByRole('heading')).toHaveText(
      '7 wins each. Pepperoni Cheesers won 3 of the 4 playoff matches.'
    );
    await expect(lead.getByText('Week 4 · Head to head, all seasons')).toBeVisible();

    await seeMatches(page).click();
    await expect(log(page).getByText('14 matches · Games 18–16')).toBeVisible();
    await expect(log(page).getByRole('listitem')).toHaveCount(14);
    await log(page)
      .getByRole('button', { name: /^Regular/ })
      .click();
    await expect(log(page).getByText('6–4', { exact: true }).first()).toBeVisible();
    await expect(log(page).getByRole('listitem')).toHaveCount(10);
    await log(page)
      .getByRole('button', { name: /^Playoffs/ })
      .click();
    await expect(log(page).getByText('1–3', { exact: true }).first()).toBeVisible();
    await expect(log(page).getByRole('listitem')).toHaveCount(4);
  });

  test('Playoffs, the opponent, then Back: the pair, the filter, the totals and the focus', async ({
    page,
  }) => {
    await openInsights(page);
    await seeMatches(page).click();
    await log(page)
      .getByRole('button', { name: /^Playoffs/ })
      .click();
    const totals = log(page).getByText('4 matches · Games 4–6');
    await expect(totals).toBeVisible();
    const before = await log(page).innerText();

    await log(page).getByRole('link', { name: 'Pepperoni Cheesers' }).press('Enter');
    await seeTeamPage(page);
    await page.goBack();

    await expect(totals).toBeVisible();
    expect(params(page)).toMatchObject(PAIR);
    await expect(log(page).getByRole('button', { name: /^Playoffs/ })).toHaveAttribute(
      'aria-pressed',
      'true'
    );
    expect(await log(page).innerText()).toBe(before);
    await expect(log(page).getByRole('link', { name: 'Pepperoni Cheesers' })).toBeFocused();
  });

  test('closing the list leaves plain Compare, and one Back returns to Insights', async ({
    page,
  }) => {
    await openInsights(page);
    await seeMatches(page).click();
    await expect(log(page)).toBeVisible();
    await page.keyboard.press('Escape');
    await expect(log(page)).toBeHidden();
    expect(params(page)).toEqual(PAIR);
    const button = page.getByRole('button', { name: '14 decided matches' });
    await expect(button).toBeFocused();
    await expect(page.getByText('Games 18–16')).toBeVisible();
    // Closed for good: a reload does not open it again.
    await page.reload();
    await expect(button).toBeVisible();
    await expect(log(page)).toBeHidden();

    await page.goBack();
    await expect(seeMatches(page)).toBeVisible();
  });

  test('ordinary Compare opens no list, and its button works as before', async ({ page }) => {
    await page.setViewportSize({ width: 390, height: 844 });
    await page.clock.setFixedTime(MORNING_AFTER);
    await stubLeague(page);
    await page.goto(`/compare?${new URLSearchParams(PAIR)}`);
    const button = page.getByRole('button', { name: '14 decided matches' });
    await expect(button).toBeVisible();
    await expect(log(page)).toBeHidden();

    await button.click();
    await log(page).getByRole('link', { name: 'Pepperoni Cheesers' }).click();
    await seeTeamPage(page);
    await page.goBack();
    await expect(button).toBeFocused();
    await expect(log(page)).toBeHidden();
    expect(params(page)).toEqual(PAIR);
  });

  test('says "From the archive", with the day, once the story is a week old', async ({ page }) => {
    const lead = await openInsights(page);
    await expect(lead.getByText(/^Week 4/)).toBeVisible();

    // A week later another match is the newest one of the season.
    const later = { ...regular[0], id: 'later', date: '2026-10-29T23:30:00+00:00' };
    const other = { ...later, team1_id: 'team-x', team2_id: 'team-y', winner_id: 'team-x' };
    await page.route(/\/rest\/v1\/matches\?/, (route) =>
      route.fulfill(jsonResponse([other, regular[0]]))
    );
    await page.clock.setFixedTime(new Date('2026-10-30T14:00:00Z'));
    await page.reload();
    await expect(lead.getByText('From the archive · Last met October 22, 2026')).toBeVisible();
  });

  test('names a tie in the story, and its link holds the tie too', async ({ page }) => {
    await page.setViewportSize({ width: 390, height: 844 });
    await page.clock.setFixedTime(MORNING_AFTER);
    await stubLeague(page, {
      regular: readRegular(TIED_REGULAR),
      playoffs: readPlayoffs(LOST_PLAYOFFS),
    });
    await page.goto('/insights');
    const lead = page.getByRole('region', { name: /^Pepperoni Cheesers won 7/ });
    await expect(lead.getByRole('heading')).toHaveText(
      'Pepperoni Cheesers won 7 of 10 decided matches. 3 Amigos won 3 and tied 1 of the 4 regular-season matches.'
    );
    await expect(lead.getByText('Regular season · 1 tie', { exact: true })).toBeVisible();
    await expect(
      lead.getByText('Regular season: 3 Amigos 3, Pepperoni Cheesers 0, 1 tie.')
    ).toBeAttached();
    await lead.screenshot({ path: '/tmp/shots/insights-tie.png' });

    await lead.getByRole('link', { name: 'See the 11 matches' }).click();
    await expect(log(page).getByRole('listitem')).toHaveCount(11);
    await log(page).screenshot({ path: '/tmp/shots/insights-tie-log.png' });
    await page.goBack();
    await expect(lead.getByRole('link', { name: 'See the 11 matches' })).toBeFocused();
  });
});
