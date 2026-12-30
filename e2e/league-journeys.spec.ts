import { mkdirSync } from 'node:fs';
import { join } from 'node:path';

import type { Page, Route } from '@playwright/test';
import { expect, test } from '@playwright/test';

import { fulfillRows, fulfillServerError, LEAGUE_TIME_ZONE, uuid } from './helpers/leagueMocks';
import { jsonResponse, stubSupabase } from './helpers/supabaseMocks';

/**
 * The league's own pages in the off-season (no season in play), on a phone,
 * against a made-up league. Every request is answered here.
 *
 * 1. Teams directory -> a team -> its champion seal -> that season's bracket
 *    -> Back to the team.
 * 2. History -> the Record Book (it reads nothing while closed) -> "How this
 *    is counted" -> a holder's team page. One record failing does not take
 *    the other three with it, and Try again brings it back.
 */

const SHOTS_DIR = process.env.JOURNEY_SHOTS ?? '/tmp/shots/journeys';
mkdirSync(SHOTS_DIR, { recursive: true });
const shot = (page: Page, name: string) =>
  page.screenshot({ path: join(SHOTS_DIR, `${name}.png`) });

const preflight = (route: Route) =>
  route.request().method() === 'OPTIONS' ? route.fulfill(jsonResponse(null, 204)) : null;

/** An address decoded, so filters read as written (`id=eq.…`, `select=a,b`). */
const decoded = (url: string) => {
  try {
    return decodeURIComponent(url);
  } catch {
    // A stray `%` (not ours): leave the address as it came.
    return url;
  }
};
const urlOf = (route: Route) => decoded(route.request().url());

// ---------------------------------------------------------------------------
// A made-up league between seasons
// ---------------------------------------------------------------------------

const FALL = {
  id: uuid(601),
  name: 'Fall 2026',
  is_active: false,
  is_archived: true,
  playoffs_active: false,
  start_date: '2026-09-03',
  end_date: '2026-11-19',
  created_at: '2026-08-01T00:00:00.000Z',
  champion_team_id: null,
  runner_up_team_id: null,
  confirmation_open: false,
};
const SPRING = {
  ...FALL,
  id: uuid(602),
  name: 'Spring 2026',
  start_date: '2026-03-05',
  end_date: '2026-05-21',
  created_at: '2026-02-01T00:00:00.000Z',
};
const SEASONS = [FALL, SPRING];

const COMPETITIVE = {
  id: uuid(611),
  name: 'Competitive',
  display_division: 'Competitive',
  division_weight: 1,
  created_at: '2026-01-01T00:00:00.000Z',
};
const RECREATIONAL = {
  id: uuid(612),
  name: 'Recreational',
  display_division: 'Recreational',
  division_weight: 0.35,
  created_at: '2026-01-01T00:00:00.000Z',
};
const DIVISIONS = [COMPETITIVE, RECREATIONAL];

const team = (n: number, name: string, division: typeof COMPETITIVE) => ({
  id: uuid(n),
  name,
  division,
});
const HAWKS = team(621, 'Harbor Hawks', COMPETITIVE);
const OWLS = team(622, 'Quarry Owls', COMPETITIVE);
const FOXES = team(623, 'Mill Street Foxes', RECREATIONAL);
// Joined after Fall: no season row anywhere.
const NEW_TEAM = team(624, 'Ridge Line Crew', RECREATIONAL);
const TEAMS = [HAWKS, OWLS, FOXES, NEW_TEAM];

/** `v_team_details` off-season: no current record, no current Power Score. */
const teamDetailsRow = (t: (typeof TEAMS)[number]) => ({
  team_id: t.id,
  name: t.name,
  logo_url: null,
  image_url: null,
  wins: 0,
  losses: 0,
  game_wins: 0,
  game_losses: 0,
  division_id: t.division.id,
  divisionname: t.division.name,
  sos: null,
  power_score: null,
  career_power_score: null,
  win_percentage: 0,
  game_win_percentage: 0,
  players: [],
  created_at: '2026-01-01T00:00:00.000Z',
  close_match_losses: 0,
});

/** The `teams` table, for the reads that embed a team's division. */
const teamsTableRow = (t: (typeof TEAMS)[number]) => ({
  id: t.id,
  name: t.name,
  logo_url: null,
  image_url: null,
  division_id: t.division.id,
  divisions: { name: t.division.name, division_weight: t.division.division_weight },
});

const seasonStat = (
  t: (typeof TEAMS)[number],
  season: typeof FALL,
  wins: number,
  losses: number,
  extra: { power_score: number; champion?: boolean; runner_up?: boolean; playoff_rank?: number }
) => ({
  team_id: t.id,
  season_id: season.id,
  match_wins: wins,
  match_losses: losses,
  game_wins: wins * 2,
  game_losses: losses * 2,
  power_score: extra.power_score,
  career_power_score: null,
  champion: extra.champion ?? false,
  runner_up: extra.runner_up ?? false,
  playoff_rank: extra.playoff_rank ?? null,
  sos: 0.5,
  division_name: t.division.name,
  seasons: { name: season.name, start_date: season.start_date },
});

const SEASON_STATS = [
  seasonStat(HAWKS, FALL, 9, 3, { power_score: 0.712, champion: true, playoff_rank: 1 }),
  seasonStat(HAWKS, SPRING, 6, 6, { power_score: 0.5 }),
  seasonStat(OWLS, FALL, 8, 4, { power_score: 0.655, runner_up: true, playoff_rank: 2 }),
  seasonStat(FOXES, FALL, 7, 5, { power_score: 0.48 }),
];

/** Newest season first, as the per-team read orders them. */
const newestFirst = (a: (typeof SEASON_STATS)[number], b: (typeof SEASON_STATS)[number]) =>
  b.seasons.start_date.localeCompare(a.seasons.start_date);

const FALL_BRACKET = {
  id: uuid(631),
  title: 'Competitive Fall 2026',
  format: 'Double Elimination',
  state: 'completed',
  challonge_tournament_id: null,
  uses_brackets_manager: true,
  season_id: FALL.id,
  division_id: COMPETITIVE.id,
  divisions: {
    name: COMPETITIVE.name,
    display_division: COMPETITIVE.display_division,
    division_weight: COMPETITIVE.division_weight,
  },
  wb_champion_id: HAWKS.id,
  wb_champion: { name: HAWKS.name, logo_url: null, image_url: null },
  bracket_data: null,
  created_at: '2026-11-20T00:00:00.000Z',
};

/** The Fall final: Harbor Hawks beat Quarry Owls. */
const PLAYOFF_MATCHES = [
  {
    id: uuid(641),
    bracket_id: FALL_BRACKET.id,
    round: 1,
    position: 1,
    match_type: 'finals',
    team1_id: HAWKS.id,
    team2_id: OWLS.id,
    winner_id: HAWKS.id,
    loser_id: OWLS.id,
    team1_score: 2,
    team2_score: 1,
    brackets: { season_id: FALL.id, uses_brackets_manager: true },
  },
];

/** Fall's regular season, archived: an early loss, then three wins in a row. */
const archived = (n: number, date: string, winner: typeof HAWKS, loser: typeof HAWKS) => ({
  id: uuid(n),
  season_id: FALL.id,
  date,
  team1_id: winner.id,
  team2_id: loser.id,
  winner_id: winner.id,
  loser_id: loser.id,
  team1_game_wins: 2,
  team2_game_wins: 0,
  iscompleted: true,
});
const ARCHIVED_MATCHES = [
  archived(651, '2026-09-24T23:30:00.000Z', OWLS, HAWKS),
  archived(652, '2026-10-01T23:30:00.000Z', HAWKS, OWLS),
  archived(653, '2026-10-08T23:30:00.000Z', HAWKS, FOXES),
  archived(654, '2026-10-15T23:30:00.000Z', HAWKS, OWLS),
];

const CHAMPION_SEAL = {
  id: uuid(661),
  team_id: HAWKS.id,
  badge_type: 'competitive_champion',
  season_id: FALL.id,
  awarded_at: '2026-11-20T03:00:00.000Z',
  metadata: { division_name: 'Competitive' },
  is_active: true,
  created_at: '2026-11-20T03:00:00.000Z',
  seasons: { start_date: FALL.start_date, name: FALL.name },
};

/** The one team a read names by id (`eq.<id>`), or null for a list read. */
const namedTeam = (url: string) => TEAMS.find((t) => url.includes(t.id)) ?? null;

/** Serve the off-season league. The matches tables stay empty (no season in play). */
const mockOffSeasonLeague = async (page: Page) => {
  await page.route(/\/rest\/v1\/seasons/, (route) => {
    const url = urlOf(route);
    if (
      url.includes('is_active=eq.true') ||
      url.includes('playoffs_active=eq.true') ||
      url.includes('confirmation_open=eq.true')
    ) {
      return preflight(route) ?? fulfillRows(route, []);
    }
    const named = SEASONS.filter((season) => url.includes(`id=eq.${season.id}`));
    return preflight(route) ?? fulfillRows(route, /[?&]id=eq\./.test(url) ? named : SEASONS);
  });

  await page.route(
    /\/rest\/v1\/divisions/,
    (route) => preflight(route) ?? fulfillRows(route, DIVISIONS)
  );

  await page.route(/\/rest\/v1\/v_team_details/, (route) => {
    const url = urlOf(route);
    const named = TEAMS.filter((t) => url.includes(t.id) || url.includes(t.name));
    return (
      preflight(route) ?? fulfillRows(route, (named.length ? named : TEAMS).map(teamDetailsRow))
    );
  });

  await page.route(
    /\/rest\/v1\/teams\?/,
    (route) => preflight(route) ?? fulfillRows(route, TEAMS.map(teamsTableRow))
  );

  await page.route(/\/rest\/v1\/team_season_stats/, (route) => {
    const url = urlOf(route);
    let rows = [...SEASON_STATS].sort(newestFirst);
    if (url.includes('team_id=eq.')) {
      const oneTeam = namedTeam(url);
      rows = rows.filter((row) => row.team_id === oneTeam?.id);
    }
    if (url.includes('champion=eq.true')) rows = rows.filter((row) => row.champion);
    return preflight(route) ?? fulfillRows(route, rows);
  });

  await page.route(/\/rest\/v1\/team_badge_events/, (route) => {
    const oneTeam = namedTeam(urlOf(route));
    return (
      preflight(route) ??
      fulfillRows(
        route,
        [CHAMPION_SEAL].filter((seal) => !oneTeam || seal.team_id === oneTeam.id)
      )
    );
  });

  await page.route(/\/rest\/v1\/playoff_matches/, (route) => {
    const oneTeam = namedTeam(urlOf(route));
    const rows = PLAYOFF_MATCHES.filter(
      (match) => !oneTeam || match.team1_id === oneTeam.id || match.team2_id === oneTeam.id
    );
    return preflight(route) ?? fulfillRows(route, rows);
  });

  await page.route(/\/rest\/v1\/brackets/, (route) => {
    const url = urlOf(route);
    const filtered = /[?&](season_)?id=eq\./.test(url);
    const rows = [FALL_BRACKET].filter(
      (b) =>
        !filtered || url.includes(`id=eq.${b.id}`) || url.includes(`season_id=eq.${b.season_id}`)
    );
    return preflight(route) ?? fulfillRows(route, rows);
  });

  // One empty stage, so an opened bracket loads (its drawing is not under test).
  await page.route(/\/rest\/v1\/stage/, (route) => {
    const url = urlOf(route);
    const rows = url.includes(FALL_BRACKET.id)
      ? [{ id: 1, name: 'Main', type: 'double_elimination', tournament_id: FALL_BRACKET.id }]
      : [];
    return preflight(route) ?? fulfillRows(route, rows);
  });

  await page.route(
    /\/rest\/v1\/matches_archive/,
    (route) => preflight(route) ?? fulfillRows(route, ARCHIVED_MATCHES)
  );
};

test.use({
  timezoneId: LEAGUE_TIME_ZONE,
  viewport: { width: 390, height: 844 },
  isMobile: true,
  hasTouch: true,
});

test.beforeEach(async ({ page }) => {
  // Sunday noon Eastern, between seasons.
  await page.clock.setFixedTime(new Date('2026-12-20T17:00:00Z'));
  await stubSupabase(page);
  // Realtime is a websocket, which the HTTP stubs do not catch.
  await page.routeWebSocket(/supabase\.co/, (ws) => ws.close());
  await mockOffSeasonLeague(page);
});

const scrollY = (page: Page) => page.evaluate(() => Math.round(window.scrollY));

// ---------------------------------------------------------------------------
// 1. Directory -> team -> seal -> bracket -> Back
// ---------------------------------------------------------------------------

test.describe('Teams directory to a title bracket and back, off-season', () => {
  test('shows last season, opens the seal’s bracket, and Back lands on the team', async ({
    page,
  }) => {
    await page.goto('/teams');

    // A phone opens on By Division with only the first division open. The
    // member picks All Teams to see every card.
    await page.getByRole('button', { name: /^View:/ }).click();
    await page.getByRole('menuitem', { name: 'All Teams' }).click();
    await expect(page.getByRole('button', { name: /^View:/ })).toHaveText(/All/);

    // Each card names its last season and record, never this season's 0-0.
    const card = (name: string) =>
      page.locator('.paper-box').filter({ has: page.getByRole('heading', { name }) });
    await expect(card('Harbor Hawks')).toContainText('Fall 2026');
    await expect(card('Harbor Hawks')).toContainText('9–3');
    await expect(card('Mill Street Foxes')).toContainText('7–5');
    await expect(card('Ridge Line Crew')).toContainText('No games yet');
    await expect(page.getByText(/^0-0$/)).toHaveCount(0);
    await shot(page, 'j4-teams-offseason');

    await card('Harbor Hawks').getByRole('link', { name: 'Harbor Hawks' }).last().click();
    await page.waitForURL('**/teams/harbor-hawks');
    const teamHeading = page.getByRole('heading', { level: 1, name: 'Harbor Hawks' });
    await expect(teamHeading).toBeVisible();

    // The team page shows the same last season and record as the card did
    // (the card prints the record with an en dash, the team page a hyphen).
    const performance = page.locator('#performance');
    await expect(performance).toContainText('Last season · Fall 2026');
    await expect(performance).toContainText('9-3');

    // The trophy case: one champion seal, a real button.
    const seal = page.getByRole('button', {
      name: 'Competitive Champion, Fall 2026',
      exact: true,
    });
    await seal.click();
    const dialog = page.getByRole('dialog', { name: 'Competitive Champion' });
    await expect(dialog).toBeVisible();
    await expect(dialog).toContainText('Fall 2026');
    const bracketLink = dialog.getByRole('link', { name: 'View Fall 2026 bracket' });
    await expect(bracketLink).toHaveAttribute(
      'href',
      `/playoffs?season=${FALL.id}&bracket=${FALL_BRACKET.id}`
    );
    await shot(page, 'j4-seal-dialog');
    const scrollAtSeal = await scrollY(page);

    await bracketLink.click();
    await expect(page).toHaveURL(
      new RegExp(`/playoffs\\?season=${FALL.id}&bracket=${FALL_BRACKET.id}$`)
    );
    await expect(page.getByRole('button', { name: 'Back to brackets' })).toBeVisible();
    await expect(page.getByLabel('Season:')).toHaveText(/Fall 2026/);
    await shot(page, 'j4-bracket');

    await page.goBack();

    await expect(page).toHaveURL(/\/teams\/harbor-hawks$/);
    await expect(teamHeading).toBeVisible();
    // The dialog does not come back on its own, and nothing is left behind it.
    await expect(page.getByRole('dialog')).toHaveCount(0);
    // The reader is where they left: the seal is on screen, at about the
    // same place, ready to press again.
    await expect(seal).toBeInViewport();
    expect(Math.abs((await scrollY(page)) - scrollAtSeal)).toBeLessThan(200);
    await expect(page.locator('body')).not.toHaveAttribute('data-scroll-locked', /.+/);
    // No dialog lock left on the page: it still scrolls and takes taps.
    expect(await page.evaluate(() => getComputedStyle(document.body).pointerEvents)).not.toBe(
      'none'
    );
    await shot(page, 'j4-back-on-team');
  });
});

// ---------------------------------------------------------------------------
// 2. History -> Record Book -> "How this is counted" -> a holder
// ---------------------------------------------------------------------------

/**
 * The reads of the league's results. The seasons check their figures against
 * them, after their own rows are there, and the Record Book uses the same one
 * read. The page reads the seasons with the same columns, so seasons are not on
 * this list. It also reads the playoff results of the last two seasons, one
 * season at a time, to check the champions it names.
 */
const RECORD_READS = [
  /\/rest\/v1\/matches_archive/,
  /\/rest\/v1\/playoff_matches\?(?!.*brackets\.season_id=eq\.)/,
  /\/rest\/v1\/teams\?/,
  /\/rest\/v1\/brackets\?select=id,season_id(&|$)/,
  /\/rest\/v1\/team_season_stats\?select=team_id,season_id,champion,power_score/,
];

const RECORD_TITLES = [
  'Most championships',
  'Most career match wins',
  'Longest winning streak in one season',
  'Highest season Power Score',
];

/** One season's own rows, which the list shows. */
const SEASON_ROWS = /\/rest\/v1\/team_season_stats\?.*season_id=eq\./;
/** The career read behind Most career match wins (its own teams query). */
const CAREER_READ = /\/rest\/v1\/teams\?select=id,divisions\(division_weight\)/;

const recordBook = (page: Page) =>
  page.locator('section').filter({
    has: page.getByRole('button', { name: /League Record Book/ }),
  });

const openHistory = async (page: Page) => {
  await page.goto('/history');
  await expect(page.getByRole('heading', { name: 'Completed seasons' })).toBeVisible();
};

test.describe('History Record Book, off-season', () => {
  test('adds no read while closed, shows four records, explains them, and links the holder', async ({
    page,
  }) => {
    const reads: string[] = [];
    page.on('request', (request) => {
      if (request.method() === 'GET') reads.push(decoded(request.url()));
    });
    const isResults = (url: string) =>
      RECORD_READS.some((pattern) => pattern.test(url)) && !CAREER_READ.test(url);

    await openHistory(page);
    await page.waitForLoadState('networkidle');
    const toggle = page.getByRole('button', { name: /League Record Book/ });
    await expect(toggle).toHaveAttribute('aria-expanded', 'false');
    // The seasons came first, then the results, each part once. The closed book adds nothing.
    const results = reads.filter(isResults);
    expect(results.some((url) => url.includes('matches_archive'))).toBe(true);
    expect(new Set(results).size).toBe(results.length);
    expect(reads.findIndex(isResults)).toBeGreaterThan(
      reads.findIndex((url) => SEASON_ROWS.test(url))
    );
    expect(reads.filter((url) => CAREER_READ.test(url))).toEqual([]);

    await toggle.click();
    await expect(toggle).toHaveAttribute('aria-expanded', 'true');
    const book = recordBook(page);

    // Four records, in the book's order, each with its value and holder.
    await expect(book.getByText('15 wins')).toBeVisible();
    expect(await book.locator('ol > li h3').allTextContents()).toEqual(RECORD_TITLES);
    await expect(book.getByText('1 title')).toBeVisible();
    await expect(book.getByText('4 straight wins')).toBeVisible();
    await expect(book.getByText('71.2 Power Score')).toBeVisible();
    await expect(book).toContainText('Across 2 completed seasons: Spring 2026 to Fall 2026.');
    // The streak's proof opens in place: the holder's season, every match in
    // the order the record counted it, the 4-match run marked.
    const streakMatches = book.getByRole('button', {
      name: 'See the season (5 matches), Harbor Hawks, Fall 2026',
    });
    await expect(streakMatches).toHaveAttribute('aria-expanded', 'false');
    await streakMatches.click();
    await expect(streakMatches).toHaveAttribute('aria-expanded', 'true');
    const seasonList = book.getByRole('list', {
      name: 'Harbor Hawks, Fall 2026, every match in order',
    });
    await expect(seasonList.getByRole('listitem')).toHaveText([
      '09.24.26LLost vs Quarry Owls',
      '10.01.26WWon vs Quarry Owls, in the run',
      '10.08.26WWon vs Mill Street Foxes, in the run',
      '10.15.26WWon vs Quarry Owls, in the run',
      'PlayoffsWWon vs Quarry Owls, in the run',
    ]);
    // Opening the book read the career totals, and the results not again.
    expect(reads.some((url) => CAREER_READ.test(url))).toBe(true);
    expect(reads.filter((url) => results.includes(url))).toEqual(results);
    await shot(page, 'j5-record-book');

    // How each record is counted: one closed panel at the foot.
    const how = book.getByRole('button', { name: 'How this is counted' });
    const method = book.getByText(/Match wins in a row inside one season/);
    await expect(how).toHaveAttribute('aria-expanded', 'false');
    await expect(method).toBeHidden();
    await how.click();
    await expect(how).toHaveAttribute('aria-expanded', 'true');
    await expect(method).toBeVisible();
    await shot(page, 'j5-how-counted');
    await how.click();
    await expect(how).toHaveAttribute('aria-expanded', 'false');
    await expect(method).toBeHidden();

    // A holder's name goes to the team page.
    await book.getByRole('link', { name: 'Harbor Hawks' }).first().click();
    await expect(page).toHaveURL(new RegExp(`/teams/${HAWKS.id}$`));
    await expect(page.getByRole('heading', { level: 1, name: 'Harbor Hawks' })).toBeVisible();
  });

  test('a failed career read shows Try again there; the other records stay', async ({ page }) => {
    let failCareer = true;
    // Matched on the decoded address: the browser sends `(` and `,` encoded.
    await page.route(
      (url) => CAREER_READ.test(decoded(url.href)),
      (route) =>
        failCareer && route.request().method() !== 'OPTIONS'
          ? fulfillServerError(route)
          : route.fallback()
    );

    await openHistory(page);
    await page.getByRole('button', { name: /League Record Book/ }).click();
    const book = recordBook(page);

    // The app retries once before it gives up, so this can take a second.
    const failed = book.getByText('Career wins did not load.');
    await expect(failed).toBeVisible({ timeout: 10_000 });
    await expect(book.getByText('1 title')).toBeVisible();
    await expect(book.getByText('4 straight wins')).toBeVisible();
    await expect(book.getByText('71.2 Power Score')).toBeVisible();
    await expect(book.getByText('15 wins')).toHaveCount(0);
    await shot(page, 'j5-career-failed');

    failCareer = false;
    await book.getByRole('button', { name: 'Try again' }).click();

    await expect(book.getByText('15 wins')).toBeVisible();
    await expect(failed).toBeHidden();
    await expect(book.getByText('1 title')).toBeVisible();
    await shot(page, 'j5-career-recovered');
  });
});
