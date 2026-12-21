import type { Page, Route } from '@playwright/test';

import { AUTH_STORAGE_KEY, jsonResponse } from './supabaseMocks';

/**
 * A small, made-up league for specs that need real-looking pages: one active
 * season, two divisions, sixteen teams and a schedule. Every name and id here is
 * invented. Call `stubSupabase` first, then `mockLeague`, so these handlers win
 * over the catch-all and nothing reaches a real backend.
 */

/** League time. Pages read nights and time slots in this zone. */
export const LEAGUE_TIME_ZONE = 'America/New_York';

/** A fixed, valid UUID for the nth made-up record (services reject other ids). */
export const uuid = (n: number) => `00000000-0000-4000-8000-${String(n).padStart(12, '0')}`;

/** Today plus `days`, as the league's yyyy-MM-dd. Keeps the nights near "now". */
export const leagueDay = (days: number) => {
  const today = new Intl.DateTimeFormat('en-CA', { timeZone: LEAGUE_TIME_ZONE }).format(new Date());
  const [year, month, day] = today.split('-').map(Number);
  const date = new Date(Date.UTC(year, month - 1, day + days));
  return date.toISOString().slice(0, 10);
};

/** The UTC instant for a wall-clock time in league time on `day` (handles daylight saving). */
export const leagueTime = (day: string, hour: number, minute: number) => {
  const [year, month, date] = day.split('-').map(Number);
  for (const offset of [4, 5]) {
    const candidate = new Date(Date.UTC(year, month - 1, date, hour + offset, minute));
    const shownHour = Number(
      new Intl.DateTimeFormat('en-US', {
        timeZone: LEAGUE_TIME_ZONE,
        hour: 'numeric',
        hourCycle: 'h23',
      }).format(candidate)
    );
    if (shownHour === hour) return candidate.toISOString();
  }
  throw new Error(`No league-time offset fits ${day} ${hour}:${minute}`);
};

/**
 * Answer a PostgREST read. `.single()` asks for one object (its Accept header
 * says so) and fails on anything else, so it gets the first row.
 */
export const fulfillRows = (route: Route, rows: unknown[]) => {
  const accept = route.request().headers()['accept'] ?? '';
  if (accept.includes('vnd.pgrst.object')) {
    return rows.length
      ? route.fulfill(jsonResponse(rows[0]))
      : route.fulfill(
          jsonResponse({ code: 'PGRST116', message: 'No rows', details: null, hint: null }, 406)
        );
  }
  return route.fulfill(jsonResponse(rows));
};

/** A PostgREST-style failure, as a dropped database call would answer. */
export const fulfillServerError = (route: Route) =>
  route.fulfill(
    jsonResponse({ code: '57014', message: 'canceling statement', details: null, hint: null }, 500)
  );

export const SEASON = {
  id: uuid(1),
  name: 'E2E Fall Season',
  is_active: true,
  is_archived: false,
  playoffs_active: false,
  start_date: leagueDay(-60),
  end_date: null,
  created_at: '2026-01-01T00:00:00.000Z',
  champion_team_id: null,
  runner_up_team_id: null,
  confirmation_open: false,
};

export const DIVISIONS = [
  {
    id: uuid(11),
    name: 'Competitive',
    division_weight: 3,
    display_division: 'Competitive',
    created_at: '2026-01-01T00:00:00.000Z',
  },
  {
    id: uuid(12),
    name: 'Recreational',
    division_weight: 1,
    display_division: 'Recreational',
    created_at: '2026-01-01T00:00:00.000Z',
  },
];

const TEAM_NAMES = {
  Competitive: [
    'Rail Riders',
    'Bag Bandits',
    'Corn Stars',
    'Hole Hunters',
    'Board Bosses',
    'Air Mail',
    'Drop Shots',
    'Slide Rules',
  ],
  Recreational: [
    'Lucky Tosses',
    'Sunday Swingers',
    'Back Porch',
    'Tailgaters',
    'Bean Counters',
    'Soft Landing',
    'Grass Stains',
    'Late Starters',
  ],
};

/** One row of `v_team_details`, the shape Standings and the team page read. */
export interface TeamRow {
  team_id: string;
  name: string;
  logo_url: null;
  image_url: null;
  wins: number;
  losses: number;
  game_wins: number;
  game_losses: number;
  division_id: string;
  divisionname: string;
  sos: number;
  power_score: number;
  career_power_score: number;
  win_percentage: number;
  game_win_percentage: number;
  players: never[];
  created_at: string;
  close_match_losses: number;
}

/**
 * Sixteen teams. Power score falls with the list order and SOS rises, so a
 * sort by SOS turns the table upside down: easy to tell apart on screen.
 */
export const TEAMS: TeamRow[] = DIVISIONS.flatMap((division, divisionIndex) =>
  TEAM_NAMES[division.name as keyof typeof TEAM_NAMES].map((name, index) => {
    const wins = 8 - index;
    const losses = index + 1;
    return {
      team_id: uuid(100 + divisionIndex * 10 + index),
      name,
      logo_url: null,
      image_url: null,
      wins,
      losses,
      game_wins: wins * 2,
      game_losses: losses * 2,
      division_id: division.id,
      divisionname: division.name,
      sos: Number((0.4 + index * 0.03).toFixed(3)),
      power_score: Number((80 - divisionIndex * 20 - index * 3.5).toFixed(1)),
      career_power_score: 50,
      win_percentage: wins / (wins + losses),
      game_win_percentage: wins / (wins + losses),
      players: [],
      created_at: '2026-01-01T00:00:00.000Z',
      close_match_losses: 0,
    };
  })
);

export const teamNamed = (name: string) => {
  const team = TEAMS.find((row) => row.name === name);
  if (!team) throw new Error(`No made-up team named ${name}`);
  return team;
};

const embedTeam = (team: TeamRow) => ({
  team_id: team.team_id,
  name: team.name,
  image_url: null,
  logo_url: null,
  divisionname: team.divisionname,
  division_id: team.division_id,
  power_score: team.power_score,
  sos: team.sos,
});

/** One `matches` row with both teams joined in, as the Schedule reads it. */
export const matchRow = (
  id: number,
  team1: TeamRow,
  team2: TeamRow,
  date: string,
  court: number
) => ({
  id: uuid(id),
  team1_id: team1.team_id,
  team2_id: team2.team_id,
  team1_score: null,
  team2_score: null,
  date,
  location: `Court ${court}`,
  iscompleted: false,
  winner_id: null,
  loser_id: null,
  round_number: null,
  position: null,
  bracket_id: null,
  match_type: 'regular',
  next_match_id: null,
  next_loser_match_id: null,
  best_of: 3,
  team1_game_wins: null,
  team2_game_wins: null,
  season_id: SEASON.id,
  metadata: null,
  created_at: '2026-01-01T00:00:00.000Z',
  team1: embedTeam(team1),
  team2: embedTeam(team2),
});

/** League nights at 6:30, 7:30 and 8:30 PM. */
export const SLOTS = [
  { hour: 18, minute: 30, label: '6:30 PM' },
  { hour: 19, minute: 30, label: '7:30 PM' },
  { hour: 20, minute: 30, label: '8:30 PM' },
];

/**
 * Every team plays once per slot on each night: four Competitive and four
 * Recreational matches per slot, the opponents rotating from slot to slot.
 */
export const scheduleFor = (nights: string[]) => {
  let next = 1000;
  return nights.flatMap((night) =>
    SLOTS.flatMap((slot, slotIndex) =>
      DIVISIONS.flatMap((division) => {
        const teams = TEAMS.filter((team) => team.division_id === division.id);
        return [0, 1, 2, 3].map((pair) => {
          const home = teams[pair];
          const away = teams[4 + ((pair + slotIndex) % 4)];
          next += 1;
          return matchRow(next, home, away, leagueTime(night, slot.hour, slot.minute), pair + 1);
        });
      })
    )
  );
};

interface LeagueOptions {
  /** The `matches` rows the Schedule and team pages read. Default: none. */
  matches?: unknown[];
}

/**
 * Serve the made-up league. The `matches` handler is returned so a spec can
 * swap what it answers (for example, to fail a refresh).
 */
export const mockLeague = async (page: Page, { matches = [] }: LeagueOptions = {}) => {
  await page.route(/\/rest\/v1\/seasons/, (route) => {
    if (route.request().method() === 'OPTIONS') return route.fulfill(jsonResponse(null, 204));
    const url = route.request().url();
    // The participation card asks for an active season with confirmation open
    // (`confirmation_open=eq.true`); this one is not. Every season read also
    // selects the confirmation_open column, so match the filter, not the
    // column name: matching the name hid the active season from the active
    // season read too, and the pages read "Off-season" beside tonight's matches.
    const isActiveSeasonRead =
      url.includes('is_active=eq.true') && !url.includes('confirmation_open=eq.true');
    return fulfillRows(route, isActiveSeasonRead ? [SEASON] : []);
  });

  await page.route(/\/rest\/v1\/divisions/, (route) => {
    if (route.request().method() === 'OPTIONS') return route.fulfill(jsonResponse(null, 204));
    return fulfillRows(route, DIVISIONS);
  });

  await page.route(/\/rest\/v1\/v_team_details/, (route) => {
    if (route.request().method() === 'OPTIONS') return route.fulfill(jsonResponse(null, 204));
    // The team page asks for one team; answer with that one when it is named.
    const url = decodeURIComponent(route.request().url());
    const named = TEAMS.filter((team) => url.includes(team.team_id) || url.includes(team.name));
    return fulfillRows(route, named.length ? named : TEAMS);
  });

  await page.route(/\/rest\/v1\/matches/, (route) => {
    if (route.request().method() === 'OPTIONS') return route.fulfill(jsonResponse(null, 204));
    return fulfillRows(route, matches);
  });
};

export interface MemberTeam {
  team_id: string;
  name: string;
  division_id: string;
}

/**
 * Fake a signed-in player on an approved team. Like `seedAdminAuth`, the gate
 * is client-side: a session in storage, the user, a profile and a membership.
 */
export const seedMemberAuth = async (page: Page, team: MemberTeam) => {
  const user = {
    id: uuid(9001),
    aud: 'authenticated',
    role: 'authenticated',
    email: 'e2e-member@example.com',
    app_metadata: { provider: 'email', providers: ['email'] },
    user_metadata: {},
    created_at: '2026-01-01T00:00:00.000Z',
  };

  await page.addInitScript(
    ({ key, seededUser }) => {
      window.localStorage.setItem(
        key,
        JSON.stringify({
          access_token: 'e2e-access-token',
          refresh_token: 'e2e-refresh-token',
          expires_in: 3600,
          expires_at: Math.floor(Date.now() / 1000) + 3600,
          token_type: 'bearer',
          user: seededUser,
        })
      );
    },
    { key: AUTH_STORAGE_KEY, seededUser: user }
  );

  await page.route(/\/auth\/v1\/user/, (route) => {
    if (route.request().method() === 'OPTIONS') return route.fulfill(jsonResponse(null, 204));
    return route.fulfill(jsonResponse(user));
  });

  await page.route(/\/rest\/v1\/profiles/, (route) => {
    if (route.request().method() === 'OPTIONS') return route.fulfill(jsonResponse(null, 204));
    return fulfillRows(route, [
      {
        id: user.id,
        username: 'e2e_member',
        full_name: 'E2E Member',
        avatar_url: null,
        created_at: '2026-01-01T00:00:00.000Z',
        is_admin: false,
      },
    ]);
  });

  await page.route(/\/rest\/v1\/team_memberships/, (route) => {
    if (route.request().method() === 'OPTIONS') return route.fulfill(jsonResponse(null, 204));
    return fulfillRows(route, [
      {
        id: uuid(9002),
        user_id: user.id,
        team_id: team.team_id,
        joined_at: '2026-01-01T00:00:00.000Z',
        is_approved: true,
        approved_by: null,
        approved_at: '2026-01-01T00:00:00.000Z',
        rejected_at: null,
        rejected_by: null,
        team: {
          id: team.team_id,
          name: team.name,
          logo_url: null,
          image_url: null,
          division_id: team.division_id,
          wins: 0,
          losses: 0,
          game_wins: 0,
          game_losses: 0,
        },
      },
    ]);
  });

  return user;
};
