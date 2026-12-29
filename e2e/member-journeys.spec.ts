import { mkdirSync } from 'node:fs';
import { join } from 'node:path';

import type { Locator, Page, Route } from '@playwright/test';
import { expect, test } from '@playwright/test';

import {
  fulfillRows,
  LEAGUE_TIME_ZONE,
  leagueTime,
  matchRow,
  mockLeague,
  SEASON,
  seedMemberAuth,
  teamNamed,
  uuid,
} from './helpers/leagueMocks';
import { AUTH_STORAGE_KEY, jsonResponse, stubSupabase } from './helpers/supabaseMocks';

/**
 * A player's phone on league night, in a real browser against a made-up
 * league. Every request is answered here; nothing reaches a real backend.
 *
 * 1. Account switch: a second member never sees the first member's team,
 *    not even while their own team is still loading.
 * 2. Member night: two matches tonight, one final, both final, the next
 *    morning, and the 16-hour line where an unscored match becomes owed.
 * 3. Blind Draw: the saved "live" button on draw night, and what replaces it
 *    once the night's Eastern day is over.
 * 4. Score form: its code fails to download; Close and Try again both work.
 *
 * The clock is fixed per step (league time, America/New_York), so "tonight"
 * and "the next morning" are the same on every run.
 */

/** Where the key frames are saved for the review package (all made-up data). */
const SHOTS_DIR = process.env.JOURNEY_SHOTS ?? '/tmp/shots/journeys';
mkdirSync(SHOTS_DIR, { recursive: true });
const shot = (page: Page, name: string) =>
  page.screenshot({ path: join(SHOTS_DIR, `${name}.png`) });

/** A preflight answer, or null when the request still needs one. */
const preflight = (route: Route) =>
  route.request().method() === 'OPTIONS' ? route.fulfill(jsonResponse(null, 204)) : null;

test.use({
  timezoneId: LEAGUE_TIME_ZONE,
  viewport: { width: 390, height: 844 },
  isMobile: true,
  hasTouch: true,
});

test.beforeEach(async ({ page }) => {
  await stubSupabase(page);
  // Realtime is a websocket, which the HTTP stubs do not catch. Close it, so
  // no page reaches a real server. Realtime is not under test.
  await page.routeWebSocket(/supabase\.co/, (ws) => ws.close());
});

// ---------------------------------------------------------------------------
// 1. Account switch
// ---------------------------------------------------------------------------

/** Far past any fixed clock below, so no session ever looks expired. */
const SESSION_EXPIRES_AT = Math.floor(Date.parse('2030-01-01T00:00:00Z') / 1000);

const makeMember = (n: number, email: string, team: { id: string; name: string }) => ({
  token: `e2e-token-${n}`,
  team,
  user: {
    id: uuid(n),
    aud: 'authenticated',
    role: 'authenticated',
    email,
    app_metadata: { provider: 'email', providers: ['email'] },
    user_metadata: {},
    created_at: '2026-01-01T00:00:00.000Z',
  },
});

type Member = ReturnType<typeof makeMember>;

const MEMBER_A = makeMember(7001, 'member-a@example.com', {
  id: uuid(7101),
  name: 'Alpha Lanterns',
});
const MEMBER_B = makeMember(7002, 'member-b@example.com', {
  id: uuid(7102),
  name: 'Bravo Kettles',
});
const MEMBERS = [MEMBER_A, MEMBER_B];

const sessionFor = (member: Member) => ({
  access_token: member.token,
  refresh_token: `${member.token}-refresh`,
  token_type: 'bearer',
  expires_in: 3600,
  expires_at: SESSION_EXPIRES_AT,
  user: member.user,
});

const membershipRow = (member: Member) => ({
  id: uuid(member.user.id === MEMBER_A.user.id ? 7201 : 7202),
  user_id: member.user.id,
  team_id: member.team.id,
  joined_at: '2026-01-01T00:00:00.000Z',
  is_approved: true,
  approved_by: null,
  approved_at: '2026-01-01T00:00:00.000Z',
  rejected_at: null,
  rejected_by: null,
  team: {
    id: member.team.id,
    name: member.team.name,
    logo_url: null,
    image_url: null,
    division_id: uuid(11),
    wins: 0,
    losses: 0,
    game_wins: 0,
    game_losses: 0,
  },
});

/** The member a REST read is about: its `user_id=eq.` or `id=eq.` filter. */
const memberInUrl = (route: Route) => {
  const url = route.request().url();
  return MEMBERS.find((member) => url.includes(`eq.${member.user.id}`));
};

/** Milliseconds B's team membership takes to answer. */
const SLOW_MEMBERSHIP_MS = 3000;

/**
 * Two members' auth, answered by token and by user id. Member A starts signed
 * in (seeded once, so the sign-out sticks); member B signs in through the form.
 */
const mockTwoMembers = async (page: Page) => {
  await page.addInitScript(
    ({ key, session }) => {
      if (window.sessionStorage.getItem('e2e-seeded')) return;
      window.sessionStorage.setItem('e2e-seeded', '1');
      window.localStorage.setItem(key, JSON.stringify(session));
    },
    { key: AUTH_STORAGE_KEY, session: sessionFor(MEMBER_A) }
  );

  await page.route(/\/auth\/v1\/user/, (route) => {
    const auth = route.request().headers()['authorization'] ?? '';
    const member = MEMBERS.find((m) => auth === `Bearer ${m.token}`);
    return (
      preflight(route) ??
      (member
        ? route.fulfill(jsonResponse(member.user))
        : route.fulfill(jsonResponse({ code: 401, msg: 'Invalid token' }, 401)))
    );
  });

  // Password sign-in. Only member B signs in through the form.
  await page.route(/\/auth\/v1\/token/, (route) => {
    if (route.request().method() === 'OPTIONS') return preflight(route);
    const body = route.request().postDataJSON() as { email?: string } | null;
    const member = MEMBERS.find((m) => m.user.email === body?.email);
    return member
      ? route.fulfill(jsonResponse(sessionFor(member)))
      : route.fulfill(
          jsonResponse({ error: 'invalid_grant', error_description: 'Invalid login' }, 400)
        );
  });

  await page.route(/\/auth\/v1\/logout/, (route) => route.fulfill(jsonResponse(null, 204)));

  await page.route(/\/rest\/v1\/profiles/, (route) => {
    const member = memberInUrl(route);
    return (
      preflight(route) ??
      fulfillRows(
        route,
        member
          ? [
              {
                id: member.user.id,
                username: member.user.email.split('@')[0],
                full_name: null,
                avatar_url: null,
                created_at: '2026-01-01T00:00:00.000Z',
                is_admin: false,
              },
            ]
          : []
      )
    );
  });

  await page.route(/\/rest\/v1\/team_memberships/, async (route) => {
    if (route.request().method() === 'OPTIONS') return preflight(route);
    const member = memberInUrl(route);
    if (member === MEMBER_B) {
      await new Promise((resolve) => setTimeout(resolve, SLOW_MEMBERSHIP_MS));
    }
    return fulfillRows(route, member ? [membershipRow(member)] : []);
  });
};

declare global {
  interface Window {
    /** Set by the account-switch test when the first member's team shows up. */
    __e2eSawFirstTeam?: boolean;
  }
}

test.describe('1. Account switch on a shared phone', () => {
  test('the next member never sees the last member’s team while theirs loads', async ({ page }) => {
    // Sunday, off-season: no active season, so Home has no match card to wait on.
    await page.clock.setFixedTime(new Date('2026-12-20T15:00:00Z'));
    await mockTwoMembers(page);

    await page.goto('/');

    // The masthead's title is the member's team, one link to its page.
    const mastheadA = page.getByRole('heading', { level: 1, name: /Alpha Lanterns/ });
    await expect(mastheadA).toBeVisible();
    await expect(
      mastheadA.getByRole('link', { name: 'Alpha Lanterns, your team' })
    ).toHaveAttribute('href', '/teams/alpha-lanterns');
    await shot(page, 'j1-member-a');

    // Member A signs out.
    await page.getByRole('button', { name: 'User menu' }).click();
    await page.getByRole('menuitem', { name: 'Sign out' }).click();
    await expect(page.getByRole('link', { name: 'Join the League' }).first()).toBeVisible();
    await expect
      .poll(() =>
        page.evaluate((name) => document.body.innerHTML.includes(name), MEMBER_A.team.name)
      )
      .toBe(false);

    // From here on, note any moment the first member's team is in the page:
    // text, labels or links, shown or not.
    await page.evaluate((name) => {
      window.__e2eSawFirstTeam = false;
      const check = () => {
        if (document.body.innerHTML.includes(name)) window.__e2eSawFirstTeam = true;
      };
      new MutationObserver(check).observe(document.body, {
        subtree: true,
        childList: true,
        characterData: true,
        attributes: true,
      });
    }, MEMBER_A.team.name);

    // Member B signs in on the same phone, through the sign-in form.
    await page.getByRole('button', { name: 'Sign in' }).first().click();
    await page.waitForURL('**/auth');
    const form = page.locator('form').filter({ has: page.getByLabel('Password') });
    await form.getByLabel('Email').fill(MEMBER_B.user.email);
    await form.getByLabel('Password').fill('made-up-password');
    const signedInAt = Date.now();
    await form.getByRole('button', { name: 'Sign in' }).click();

    // Home again. B's team is still loading: the masthead holds an empty band.
    await page.waitForURL((url) => url.pathname === '/');
    const placeholder = page.locator('[data-hero="placeholder"]');
    await expect(placeholder).toBeVisible();
    await shot(page, 'j1-switch-loading');

    const mastheadB = page.getByRole('heading', { level: 1, name: /Bravo Kettles/ });
    await expect(mastheadB).toBeVisible({ timeout: SLOW_MEMBERSHIP_MS + 7000 });
    await expect(mastheadB.getByRole('link', { name: 'Bravo Kettles, your team' })).toHaveAttribute(
      'href',
      '/teams/bravo-kettles'
    );
    // The slow answer really was slow: the wait above covered it.
    expect(Date.now() - signedInAt).toBeGreaterThan(SLOW_MEMBERSHIP_MS - 500);
    await shot(page, 'j1-member-b');

    expect(await page.evaluate(() => window.__e2eSawFirstTeam)).toBe(false);
  });
});

// ---------------------------------------------------------------------------
// 2. Member night
// ---------------------------------------------------------------------------

const MY_TEAM = teamNamed('Rail Riders');
const EARLY_OPPONENT = teamNamed('Bag Bandits');
const LATE_OPPONENT = teamNamed('Corn Stars');
const NEXT_OPPONENT = teamNamed('Hole Hunters');

/** Thursday's league night, and the next one after the holiday break. */
const NIGHT = '2026-12-17';
const NEXT_NIGHT = '2027-01-07';

const EARLY = matchRow(7301, MY_TEAM, EARLY_OPPONENT, leagueTime(NIGHT, 19, 0), 1);
// The member's team listed second, as the schedule often has it.
const LATE = matchRow(7302, LATE_OPPONENT, MY_TEAM, leagueTime(NIGHT, 20, 30), 2);
const NEXT = matchRow(7303, MY_TEAM, NEXT_OPPONENT, leagueTime(NEXT_NIGHT, 19, 0), 1);

/** A `matches` row, scheduled or final. */
type MatchRowData = Omit<
  ReturnType<typeof matchRow>,
  'iscompleted' | 'winner_id' | 'loser_id' | 'team1_game_wins' | 'team2_game_wins'
> & {
  iscompleted: boolean;
  winner_id: string | null;
  loser_id: string | null;
  team1_game_wins: number | null;
  team2_game_wins: number | null;
};

/** A match saved as final, with `winner` taking the games given. */
const final = (
  match: MatchRowData,
  winnerId: string,
  team1Games: number,
  team2Games: number
): MatchRowData => ({
  ...match,
  iscompleted: true,
  winner_id: winnerId,
  loser_id: winnerId === match.team1_id ? match.team2_id : match.team1_id,
  team1_game_wins: team1Games,
  team2_game_wins: team2Games,
});

/** Early match: Rail Riders win 2-1. Late match: Corn Stars win 2-0. */
const EARLY_WON = final(EARLY, MY_TEAM.team_id, 2, 1);
const LATE_LOST = final(LATE, LATE_OPPONENT.team_id, 2, 0);

/** Serve `rows` as the team's matches; swap them between steps. */
const serveMatches = async (page: Page, initial: MatchRowData[]) => {
  let rows = initial;
  await page.route(/\/rest\/v1\/matches/, (route) => {
    // The report form reads its one match again before it sends.
    const id = new URL(route.request().url()).searchParams.get('id')?.replace(/^eq\./, '');
    const asked = id ? rows.filter((row) => row.id === id) : rows;
    return preflight(route) ?? fulfillRows(route, asked);
  });
  return (next: MatchRowData[]) => {
    rows = next;
  };
};

/** Load Home at a fixed league time. */
const openHomeAt = async (page: Page, isoTime: string) => {
  await page.clock.setFixedTime(new Date(isoTime));
  await page.goto('/');
};

const yourMatches = (page: Page) =>
  page
    .locator('section.paper-section')
    .filter({ has: page.getByRole('heading', { name: 'Your matches' }) });

const scoreLinks = (page: Page) =>
  yourMatches(page).getByRole('link', { name: /^Score match, Rail Riders vs / });

test.describe('2. Member night on a phone', () => {
  test.beforeEach(async ({ page }) => {
    await seedMemberAuth(page, MY_TEAM);
    await mockLeague(page);
  });

  test('two matches tonight, one final, both final, and the next morning', async ({ page }) => {
    const setMatches = await serveMatches(page, [EARLY, LATE, NEXT]);

    // Thursday 6:15 PM: both matches still to play.
    await openHomeAt(page, leagueTime(NIGHT, 18, 15));
    const card = yourMatches(page);
    await expect(card).toContainText('Tonight ·');
    // The masthead names the season being played, never "Off-season" beside
    // tonight's matches (the mock once hid the active season from this read).
    await expect(page.getByText(new RegExp(`^${SEASON.name}`)).first()).toBeVisible();
    await expect(page.getByText('Off-season', { exact: true })).toHaveCount(0);
    await expect(card.getByText('Bag Bandits', { exact: true })).toBeVisible();
    await expect(card.getByText('Corn Stars', { exact: true })).toBeVisible();
    await expect(scoreLinks(page)).toHaveCount(2);
    await expect(
      card.getByRole('link', { name: 'Score match, Rail Riders vs Bag Bandits' })
    ).toBeVisible();
    await expect(
      card.getByRole('link', { name: 'Score match, Rail Riders vs Corn Stars' })
    ).toBeVisible();
    // Next week is not on tonight's card.
    await expect(card.getByText('Hole Hunters')).toHaveCount(0);
    await shot(page, 'j2-tonight');

    // 8:15 PM: the 7:00 match is final (won 2-1). Only the 8:30 keeps Score.
    setMatches([EARLY_WON, LATE, NEXT]);
    await openHomeAt(page, leagueTime(NIGHT, 20, 15));
    await expect(card.getByText('W 2–1')).toBeVisible();
    await expect(scoreLinks(page)).toHaveCount(1);
    await expect(scoreLinks(page)).toHaveAccessibleName('Score match, Rail Riders vs Corn Stars');
    await shot(page, 'j2-first-final');

    // 10:30 PM: both final. The label prints the night's record; the next
    // night is one line under the results.
    setMatches([EARLY_WON, LATE_LOST, NEXT]);
    await openHomeAt(page, leagueTime(NIGHT, 22, 30));
    const expectNightDone = async () => {
      await expect(card.getByText('W 2–1')).toBeVisible();
      await expect(card.getByText('L 0–2')).toBeVisible();
      await expect(card.getByText('night record 1 win, 1 loss')).toBeAttached();
      await expect(scoreLinks(page)).toHaveCount(0);
      const nextLine = card.getByRole('link', { name: /^Next · / });
      await expect(nextLine).toHaveAttribute('href', `/schedule?date=${NEXT_NIGHT}`);
    };
    await expectNightDone();
    await shot(page, 'j2-night-done');

    // Friday 9 AM: the results are still on the card, not replaced by next week.
    await openHomeAt(page, leagueTime('2026-12-18', 9, 0));
    await expect(card).not.toContainText('Tonight');
    await expectNightDone();
    await shot(page, 'j2-next-morning');
  });

  test('an unscored match is owed 16 hours after its start, not a minute before', async ({
    page,
  }) => {
    // The 7:00 PM match was never scored; the 8:30 PM one is final.
    await serveMatches(page, [EARLY, LATE_LOST, NEXT]);
    const card = yourMatches(page);
    const owed = card.getByText(/^Score owed · /);

    // 15 h 59 min after 7:00 PM: still Thursday's card, with its Score action.
    await openHomeAt(page, leagueTime('2026-12-18', 10, 59));
    await expect(
      card.getByRole('link', { name: 'Score match, Rail Riders vs Bag Bandits' })
    ).toBeVisible();
    await expect(card.getByText('L 0–2')).toBeVisible();
    await expect(owed).toHaveCount(0);
    await shot(page, 'j2-owed-not-yet');

    // 16 h 1 min after: the match is owed, and the card moves on to next week.
    await openHomeAt(page, leagueTime('2026-12-18', 11, 1));
    await expect(owed).toBeVisible();
    await expect(owed).toContainText('vs Bag Bandits');
    await expect(
      card.getByRole('button', { name: /^Report final score, Rail Riders vs Bag Bandits, / })
    ).toBeVisible();
    await expect(
      card.getByRole('link', { name: /^Live scoring, Rail Riders vs Bag Bandits, / })
    ).toHaveAttribute('href', `/matches/${EARLY.id}/live`);
    await expect(
      card.getByRole('link', { name: 'Score match, Rail Riders vs Hole Hunters' })
    ).toBeVisible();
    await shot(page, 'j2-score-owed');
  });

  test('the final score of an owed match is sent from its line, and still waits after a reload', async ({
    page,
  }) => {
    await serveMatches(page, [EARLY, LATE_LOST, NEXT]);
    // The league holds the report once it is sent.
    let held: { match_id: string }[] = [];
    await page.route(
      /\/rest\/v1\/score_submissions/,
      (route) => preflight(route) ?? fulfillRows(route, held)
    );
    await page.route(/\/functions\/v1\/submit-score-report\?request_id=/, (route) => {
      if (route.request().method() === 'OPTIONS') return preflight(route);
      held = [{ match_id: EARLY.id }];
      return route.fulfill(jsonResponse({ success: true }));
    });
    const card = yourMatches(page);
    const correction = card.getByRole('button', {
      name: /^Send correction, Rail Riders vs Bag Bandits, /,
    });

    await openHomeAt(page, leagueTime('2026-12-18', 11, 1));
    await card
      .getByRole('button', { name: /^Report final score, Rail Riders vs Bag Bandits, / })
      .tap();
    const dialog = page.getByRole('dialog', { name: 'Report Match Score' });
    await dialog.getByLabel(/Your Name/).fill('Made-up Reporter');
    await dialog.getByLabel(/Score Report/).fill('Rail Riders beat Bag Bandits 2-1.');
    await dialog.getByRole('button', { name: 'Submit Report' }).tap();

    await expect(dialog).toBeHidden();
    await expect(card.getByText(/^Sent for review · /)).toContainText('vs Bag Bandits');
    await expect(correction).toBeFocused();
    await shot(page, 'j2-score-sent');

    await openHomeAt(page, leagueTime('2026-12-18', 11, 5));
    await expect(card.getByText(/^Sent for review · /)).toBeVisible();
    await expect(card.getByText(/^Score owed/)).toHaveCount(0);
    await correction.tap();
    await expect(page.getByRole('dialog', { name: 'Send a correction' })).toContainText(
      'It does not replace the first one.'
    );
  });
});

// ---------------------------------------------------------------------------
// 3. Blind Draw
// ---------------------------------------------------------------------------

/** Thursday 7 PM Eastern. */
const DRAW_START = '2026-12-18T00:00:00.000Z';

const blindDrawCard = (isActiveEvent: boolean) => ({
  id: uuid(7401),
  slug: 'blind-draw',
  title: 'Thursday Blind Draw',
  subtitle: null,
  body: 'Come solo, get a random partner.',
  cta_label: 'View Live Blind Draw',
  cta_url: '/live',
  background_color: null,
  text_color: null,
  accent_color: null,
  image_url: null,
  icon_name: null,
  is_visible: true,
  sort_order: 1,
  target_type: 'none',
  target_id: null,
  card_type: 'event',
  metadata: {
    is_active_event: isActiveEvent,
    check_in_time: '2026-12-17T23:30:00.000Z',
    start_time: DRAW_START,
    buy_in: '$10',
    payouts: 'Top 3',
    past_winners: [],
  },
  created_at: '2026-12-01T00:00:00.000Z',
  updated_at: '2026-12-01T00:00:00.000Z',
});

const LIVE_ON = {
  id: uuid(7402),
  enabled: true,
  title: 'Live Blind Draw',
  dashboard_url: 'https://scoreholio.com/e2e-made-up-dashboard' as string | null,
  bracket_url: null,
  court_urls: [],
  overlay_game_id: null,
  overlay_courts: [],
  updated_at: '2026-12-17T22:00:00.000Z',
};
/** Switched on, with nothing to show. */
const LIVE_EMPTY = { ...LIVE_ON, dashboard_url: null };

/**
 * Serve one Blind Draw card and the live page's settings. An empty settings
 * list is how a visitor sees the live page switched off (the row is hidden).
 */
const mockBlindDraw = async (
  page: Page,
  { active, live }: { active: boolean; live: (typeof LIVE_ON)[] }
) => {
  let settingsReads = 0;
  await page.route(
    /\/rest\/v1\/hero_cards/,
    (route) => preflight(route) ?? fulfillRows(route, [blindDrawCard(active)])
  );
  await page.route(/\/rest\/v1\/scoreholio_live_settings/, (route) => {
    if (route.request().method() !== 'OPTIONS') settingsReads += 1;
    return preflight(route) ?? fulfillRows(route, live);
  });
  // The live page frames the made-up dashboard: answer it here, never online.
  await page.route(/scoreholio\.com/, (route) =>
    route.fulfill({ status: 200, contentType: 'text/html', body: '<html></html>' })
  );
  return { settingsReads: () => settingsReads };
};

/** Home at a fixed time, once the card and (when asked) the live settings are in. */
const openDrawCard = async (page: Page, isoTime: string, waitForSettings: boolean) => {
  await page.clock.setFixedTime(new Date(isoTime));
  const settings = waitForSettings
    ? page.waitForResponse(
        (response) =>
          response.url().includes('/rest/v1/scoreholio_live_settings') &&
          response.request().method() === 'GET'
      )
    : null;
  await page.goto('/');
  await expect(page.getByRole('heading', { name: 'Thursday Blind Draw' })).toBeVisible();
  await settings;
};

/**
 * Puts the card's button in the middle of the screen for its shot. "If needed"
 * left it under the fixed bottom tab bar, so the two shots came out the same.
 * Instant: the page scrolls smoothly, and a shot mid-scroll would miss it.
 */
const centerInView = (button: Locator) =>
  button.evaluate((el) => el.scrollIntoView({ block: 'center', behavior: 'instant' }));

const liveLabel = (page: Page) => page.getByRole('link', { name: 'View Live Blind Draw' });
const openLivePage = (page: Page) => page.getByRole('link', { name: 'Open live page' });

test.describe('3. Blind Draw card through the week', () => {
  test('draw night: the saved live button shows', async ({ page }) => {
    await mockBlindDraw(page, { active: true, live: [LIVE_ON] });
    // Thursday 9 PM Eastern: the draw is on.
    await openDrawCard(page, '2026-12-18T02:00:00.000Z', true);

    await expect(liveLabel(page)).toBeVisible();
    await expect(liveLabel(page)).toHaveAttribute('href', '/live');
    await expect(openLivePage(page)).toHaveCount(0);
    await centerInView(liveLabel(page));
    await shot(page, 'j3-draw-night');
  });

  test('two days later, still open: the date once, results first, no live link', async ({
    page,
  }) => {
    const draw = await mockBlindDraw(page, { active: true, live: [LIVE_ON] });
    // Saturday noon Eastern: the night is over but the admin has not closed it.
    await openDrawCard(page, '2026-12-19T17:00:00.000Z', false);

    // The live page is one for the whole site, so it may show another week.
    await expect(liveLabel(page)).toHaveCount(0);
    await expect(openLivePage(page)).toHaveCount(0);
    expect(draw.settingsReads()).toBe(0);
    const card = page.locator('.paper-ink').filter({ hasText: 'Thursday Blind Draw' });
    await expect(card.getByText(/^Last draw was on/)).toBeVisible();
    await expect(card.getByText('THU 12.17.26')).toHaveCount(1);
    await centerInView(card.getByText(/^Last draw was on/));
    await shot(page, 'j3-day-over');

    // The old times are one press away, not on the card at first.
    const checkIn = card.getByText('6:30 PM EST');
    await expect(checkIn).toBeHidden();
    await card.getByText('Event details').tap();
    await expect(checkIn).toBeVisible();
  });

  test('closed by the admin: no live link at all', async ({ page }) => {
    const draw = await mockBlindDraw(page, { active: false, live: [LIVE_ON] });
    await openDrawCard(page, '2026-12-19T17:00:00.000Z', false);

    await expect(liveLabel(page)).toHaveCount(0);
    await expect(openLivePage(page)).toHaveCount(0);
    // A closed night never asks for the live settings.
    expect(draw.settingsReads()).toBe(0);
    await shot(page, 'j3-closed');
  });

  test('live page off, or on with nothing to show: no live link', async ({ page }) => {
    let live: (typeof LIVE_ON)[] = [];
    await mockBlindDraw(page, { active: true, live: [] });
    // Registered last, so this handler (with the swappable answer) wins.
    await page.route(
      /\/rest\/v1\/scoreholio_live_settings/,
      (route) => preflight(route) ?? fulfillRows(route, live)
    );

    // Draw night, Thursday 9 PM Eastern: the one time the live settings are
    // read. (Once the night's day is over they are not read at all.)
    await openDrawCard(page, '2026-12-18T02:00:00.000Z', true);
    await expect(liveLabel(page)).toHaveCount(0);
    await expect(openLivePage(page)).toHaveCount(0);
    await shot(page, 'j3-live-off');

    live = [LIVE_EMPTY];
    await openDrawCard(page, '2026-12-18T02:00:00.000Z', true);
    await expect(liveLabel(page)).toHaveCount(0);
    await expect(openLivePage(page)).toHaveCount(0);
  });
});

// ---------------------------------------------------------------------------
// 4. Score form download failure
// ---------------------------------------------------------------------------

const PENDING_MATCH = {
  id: uuid(7501),
  team1_id: uuid(7511),
  team2_id: uuid(7512),
  team1_name: 'Delta Porch Lights',
  team2_name: 'Echo Bag Tossers',
  team1_logo: null,
  team2_logo: null,
  date: '2026-12-11T00:00:00.000Z',
  location: 'Court 3',
};

/**
 * The score form's own code: the source module under `npm run dev`, the
 * built chunk in a production build.
 */
const SCORE_FORM_CODE = /\/ScoreSubmissionModal[^/]*\.(?:tsx|js)(?:\?|$)/;

test.describe('4. Score form that fails to download', () => {
  test('says so, closes, and opens on Try again once the code arrives', async ({ page }) => {
    await page.clock.setFixedTime(new Date('2026-12-12T15:00:00Z'));
    await page.route(
      /\/rest\/v1\/v_pending_matches/,
      (route) => preflight(route) ?? fulfillRows(route, [PENDING_MATCH])
    );
    // The signal drops just as the form's code is asked for.
    let blocked = 0;
    const block = (route: Route) => {
      blocked += 1;
      return route.abort('internetdisconnected');
    };
    await page.route(SCORE_FORM_CODE, block);

    await page.goto('/');
    const report = page.getByRole('button', {
      name: 'Report score, Delta Porch Lights vs Echo Bag Tossers',
    });
    await report.tap();

    const failed = page.getByRole('alert').filter({ hasText: 'The score form didn’t load.' });
    await expect(failed).toBeVisible();
    await expect(failed.getByRole('button', { name: 'Try again' })).toBeVisible();
    await expect(failed.getByRole('button', { name: 'Close' })).toBeVisible();
    expect(blocked).toBeGreaterThan(0);
    await shot(page, 'j6-score-form-failed');

    // Close puts the page back as it was.
    await failed.getByRole('button', { name: 'Close' }).tap();
    await expect(failed).toBeHidden();
    await expect(report).toBeVisible();

    // Still offline: a second tap fails the same way, and says so again.
    await report.tap();
    await expect(failed).toBeVisible();

    // The signal is back. Try again opens the form, ready to type in.
    await page.unroute(SCORE_FORM_CODE, block);
    await failed.getByRole('button', { name: 'Try again' }).tap();

    const dialog = page.getByRole('dialog', { name: 'Report Match Score' });
    await expect(dialog).toBeVisible();
    await expect(failed).toBeHidden();
    const name = dialog.getByLabel(/Your Name/);
    await name.fill('Made-up Reporter');
    await expect(name).toHaveValue('Made-up Reporter');
    await shot(page, 'j6-score-form-recovered');
  });
});
