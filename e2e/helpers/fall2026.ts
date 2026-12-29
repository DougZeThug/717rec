import type { Page } from '@playwright/test';

import { jsonResponse, stubSupabase } from './supabaseMocks';

/**
 * Fall 2026 season-card fixtures. The first five teams have their stored
 * results. Sweat Bandits use the audited path and totals plus synthetic
 * regular-season fill rows. Production rules know no team or season by name.
 */

export const FALL_2026 = '02572002-9c31-467c-99db-bd3bbf2cdf7c';

/** name: [id, division, place, wins, losses]. Place 1 is the champion. */
const TEAMS: Record<string, [string, string, number | null, number?, number?]> = {
  "Cuzzo's Clinic": ['ad4ec289-fd85-4322-8ebb-68647607de23', 'Competitive', 1, 15, 4],
  'Hole Enchilada Dogs': ['fb49f793-8416-4957-8f89-2a4687646f65', 'Recreational', 1, 7, 8],
  'Corn Kitties': ['ea3b15e7-8bc7-467c-85fc-7f91e89742a1', 'Recreational', 5, 3, 9],
  'Seize the Maize': ['8c5adea2-09b7-4298-83dc-295dae74fdb8', 'Competitive', 4, 10, 6],
  'Here for Fireball': ['c577e0f9-6700-4220-a902-b368ca915bbd', 'Recreational', 2, 8, 8],
  'Sweat Bandits': ['4ce38a7a-df7b-4d71-a17c-b8be65e342fe', 'Intermediate', 1, 10, 7],
  '"T" Baggers': ['e71ca822-d1f1-44d1-8b6c-a0bdab252e88', 'Competitive', 2],
  Offdogs: ['77110b92-d2d8-495b-afed-cac65deb6253', 'Competitive', 3],
  '3 Amigos': ['9ee2b996-99f6-446c-be20-8255ca75d8c8', 'Competitive', 5],
  'Degeneration X': ['c6cbef2e-db26-4407-9c31-af44e50b2735', 'Competitive', 5],
  'Pepperoni Cheesers': ['c9d644a4-4e5a-43a0-9805-9d93299cda35', 'Competitive', 7],
  'Hole Violators': ['f243ccec-9f41-4899-8170-d98812373012', 'Competitive', 7],
  'Buttery Nips': ['01ec006b-6ee3-47b3-ac8d-f93cc11d3460', 'Competitive', 9],
  'Hole Burners': ['a8822ac7-598c-4ac3-86b9-05bf7e1ee7e1', 'Competitive', 9],
  'On a Mission': ['00def929-de16-4f59-933f-ae0247b04358', 'Intermediate', 9],
  'Cornelius Bag': ['08e7592f-68d9-4633-90ac-320abd6d48c9', 'Intermediate', 5],
  'Wrong Hole': ['0c7261b9-db22-48d1-8487-ba9eeb90fbef', 'Intermediate', 2],
  'Double Trouble': ['31e0e752-e0fc-4bd1-892f-3b7123ad72b7', 'Recreational', 4],
  'The Cornholy Trinity': ['34b1dacf-0c30-4a4c-8228-432701868f34', 'Intermediate', 9],
  'Zoo Pals': ['56387477-8ba1-43b7-a307-414926ca5f79', 'Hidden', null],
  'Toss D.Bag': ['5df437df-d777-48d1-88ea-e41bc73bd095', 'Intermediate', 3],
  'Sha-Bags': ['89542d8e-7673-46ab-bdb3-9274ec89ef85', 'Intermediate', 7],
  'Smooth Sliders': ['8aef742f-f7d7-4996-a2bb-96a430b5e005', 'Intermediate', 5],
  'Happy Valley Hole Hunters': ['a484a124-89f8-468d-9ebb-2709ad47c7f5', 'Intermediate', 4],
  'Tom & Tom': ['aaa86740-56e6-4482-b589-2a292f69692e', 'Intermediate', 9],
  'Baggin Rights': ['b85c4d7b-3305-48c1-9186-555ee3a21421', 'Intermediate', 7],
  'The Undigestibles': ['c08fd547-4938-48dc-9b9d-dca99f7a1f09', 'Intermediate', 9],
  'Burning Holes & Taking Souls': ['eb7976c7-fc7f-40e9-926d-d8bd1754003d', 'Recreational', 3],
};

/** Titles won before Fall 2026: [team, season, start date, division]. */
const EARLIER_TITLES = [
  ["Cuzzo's Clinic", 'Summer 2 2026', '2026-08-13', 'Competitive'],
  ["Cuzzo's Clinic", 'Spring 2026', '2026-04-23', 'Competitive'],
  ["Cuzzo's Clinic", 'Winter 2 2026', '2026-03-05', 'Competitive'],
  ["Cuzzo's Clinic", 'Winter 1 2026', '2026-01-08', 'Competitive'],
  ["Cuzzo's Clinic", 'Summer 2 2025', '2025-08-07', 'Competitive'],
  ["Cuzzo's Clinic", 'Summer 1 2025', '2025-06-12', 'Competitive'],
  ["Cuzzo's Clinic", 'Spring 2025', '2025-04-24', 'Competitive'],
  ['Here for Fireball', 'Summer 1 2025', '2025-06-12', 'Recreational'],
];

/** 'id UTC-time | team 1 | games | team 2', by date. */
const REGULAR = `
f070aabb 2026-10-01T22:30 | Seize the Maize | 0-2 | Offdogs
aca3104b 2026-10-01T23:00 | Buttery Nips | 0-2 | Seize the Maize
d15115b5 2026-10-02T00:30 | Sha-Bags | 2-0 | Corn Kitties
3c6ef83f 2026-10-02T01:00 | Double Trouble | 2-0 | Corn Kitties
b2d5dbe3 2026-10-08T22:30 | Hole Burners | 0-2 | Cuzzo's Clinic
2795ef9f 2026-10-08T23:00 | 3 Amigos | 1-2 | Cuzzo's Clinic
83704eba 2026-10-08T23:30 | Seize the Maize | 2-0 | On a Mission
851908cc 2026-10-08T23:30 | Buttery Nips | 0-2 | Cuzzo's Clinic
5e54fbf2 2026-10-09T00:00 | Degeneration X | 0-2 | Cuzzo's Clinic
a81e6e52 2026-10-09T00:00 | Seize the Maize | 2-1 | Wrong Hole
82855822 2026-10-09T00:30 | Corn Kitties | 1-2 | Here for Fireball
75e0e692 2026-10-09T01:00 | Smooth Sliders | 1-2 | Here for Fireball
686a39ba 2026-10-09T01:00 | Corn Kitties | 0-2 | Baggin Rights
c3140cab 2026-10-15T23:30 | Here for Fireball | 2-0 | Hole Enchilada Dogs
85367c7b 2026-10-15T23:30 | Cuzzo's Clinic | 1-2 | Offdogs
d4373dab 2026-10-16T00:00 | Here for Fireball | 0-2 | Happy Valley Hole Hunters
d041eea8 2026-10-16T00:00 | Cuzzo's Clinic | 2-0 | Pepperoni Cheesers
dc06d822 2026-10-16T00:00 | Hole Enchilada Dogs | 1-2 | The Undigestibles
47b5c6e7 2026-10-16T00:30 | Corn Kitties | 2-0 | Hole Enchilada Dogs
fb4aea6b 2026-10-16T00:30 | Seize the Maize | 2-0 | Sha-Bags
fbdd14c5 2026-10-16T01:00 | Hole Enchilada Dogs | 0-2 | Happy Valley Hole Hunters
89be3851 2026-10-16T01:00 | Corn Kitties | 1-2 | Cornelius Bag
6a6678cd 2026-10-16T01:00 | Seize the Maize | 2-1 | The Cornholy Trinity
4be7e648 2026-10-22T22:30 | Burning Holes & Taking Souls | 0-2 | Here for Fireball
113580a6 2026-10-22T22:30 | Cuzzo's Clinic | 2-1 | Hole Violators
554828e4 2026-10-22T22:30 | Seize the Maize | 0-2 | "T" Baggers
7faab3b1 2026-10-22T23:00 | Double Trouble | 1-2 | Here for Fireball
d46d72cf 2026-10-22T23:00 | Seize the Maize | 0-2 | Cuzzo's Clinic
d82b3e86 2026-10-22T23:30 | Here for Fireball | 0-2 | Wrong Hole
34e2fa9e 2026-10-23T00:00 | Here for Fireball | 0-2 | Sweat Bandits
aa75b49a 2026-10-23T00:30 | Corn Kitties | 0-2 | The Cornholy Trinity
2e8ca8b1 2026-10-23T00:30 | Cornelius Bag | 0-2 | Hole Enchilada Dogs
af463d99 2026-10-23T01:00 | Corn Kitties | 2-1 | Smooth Sliders
4183ab89 2026-10-23T01:00 | Hole Enchilada Dogs | 2-0 | Tom & Tom
084c685e 2026-10-29T22:30 | Cuzzo's Clinic | 2-0 | Smooth Sliders
18ef898f 2026-10-29T23:00 | Cuzzo's Clinic | 0-2 | "T" Baggers
18e61f59 2026-10-29T23:30 | Hole Enchilada Dogs | 2-0 | Sweat Bandits
e3da68eb 2026-10-29T23:30 | Cuzzo's Clinic | 2-0 | Toss D.Bag
347fc639 2026-10-30T00:00 | Baggin Rights | 2-0 | Hole Enchilada Dogs
3910a4d5 2026-10-30T00:00 | Cuzzo's Clinic | 1-2 | On a Mission
4e880828 2026-10-30T00:30 | Seize the Maize | 0-2 | 3 Amigos
21688dd6 2026-10-30T00:30 | Cornelius Bag | 2-1 | Here for Fireball
ec65c245 2026-10-30T00:30 | Hole Enchilada Dogs | 0-2 | Sha-Bags
ba2446c9 2026-10-30T01:00 | Here for Fireball | 2-1 | Tom & Tom
c897c983 2026-10-30T01:00 | Sweat Bandits | 1-2 | Seize the Maize
09cb51c3 2026-10-30T01:00 | Hole Enchilada Dogs | 0-2 | The Cornholy Trinity
a757a2c5 2026-11-05T23:30 | Here for Fireball | 1-2 | On a Mission
9fcc9cfe 2026-11-06T00:00 | Here for Fireball | 0-2 | Toss D.Bag
aede3218 2026-11-06T00:30 | Burning Holes & Taking Souls | 1-2 | Corn Kitties
409a27ba 2026-11-06T01:00 | Buttery Nips | 2-1 | Corn Kitties
15742058 2026-11-06T01:30 | Seize the Maize | 2-1 | Happy Valley Hole Hunters
ffa84ad7 2026-11-06T01:30 | Hole Enchilada Dogs | 2-0 | Double Trouble
3697cbe4 2026-11-06T02:00 | Hole Enchilada Dogs | 0-2 | Seize the Maize`;

// Nine synthetic rows complete the audited 5–7 aggregate. Their opponents,
// dates and games are test scaffolding, never evidence about a real match.
const BANDITS_FILL = `
f0000001 2026-10-02T00:00 | Sweat Bandits | 2-0 | Smooth Sliders
f0000002 2026-10-02T01:00 | Sweat Bandits | 0-2 | On a Mission
f0000003 2026-10-09T00:00 | Sweat Bandits | 2-0 | Smooth Sliders
f0000004 2026-10-09T01:00 | Sweat Bandits | 0-2 | On a Mission
f0000005 2026-10-16T00:00 | Sweat Bandits | 2-0 | Smooth Sliders
f0000006 2026-10-16T01:00 | Sweat Bandits | 0-2 | On a Mission
f0000007 2026-10-23T01:00 | Sweat Bandits | 2-0 | Smooth Sliders
f0000008 2026-11-06T00:00 | Sweat Bandits | 0-2 | On a Mission
f0000009 2026-11-06T01:00 | Sweat Bandits | 0-2 | On a Mission`;

export const INTERMEDIATE = '53093299-2ccd-4b03-bd71-38311439b629';
const COMPETITIVE = '355b23d4-0b81-4c1e-a706-01d50b41b4dc';
const RECREATIONAL = 'b7959ca5-ab6a-41f4-aefb-99d934bb4e7a';

/** 'id half round | team 1 | games | team 2'. No team 2 is a bye, no games is not played. */
const PLAYOFFS: Record<string, string> = {
  // The five matches and six seeds in the audit. IDs here are synthetic.
  [INTERMEDIATE]: `
f1000001 winners 1 | Sweat Bandits | 2-0 | The Undigestibles
f1000002 winners 2 | Sweat Bandits | 2-0 | Baggin Rights
f1000003 winners 3 | Sweat Bandits | 2-0 | Happy Valley Hole Hunters
f1000004 winners 4 | Sweat Bandits | 2-0 | Toss D.Bag
f1000005 finals 1 | Sweat Bandits | 2-1 | Wrong Hole
f1000006 finals 2 | Sweat Bandits | | Wrong Hole`,
  [COMPETITIVE]: `
bc78a5ac winners 1 | Degeneration X | |
406de345 winners 1 | 3 Amigos | 2-1 | Hole Burners
9a006f94 winners 1 | Seize the Maize | |
2f32436e winners 1 | Cuzzo's Clinic | |
6a6281a7 winners 1 | Offdogs | |
9f049497 winners 1 | "T" Baggers | |
7a89ba85 winners 1 | Hole Violators | |
fa3af400 winners 1 | Pepperoni Cheesers | 2-0 | Buttery Nips
69151a79 winners 2 | Cuzzo's Clinic | 2-1 | Hole Violators
4235edb2 winners 2 | "T" Baggers | 2-0 | 3 Amigos
bdbff1af winners 2 | Offdogs | 2-0 | Pepperoni Cheesers
bd194921 winners 2 | Degeneration X | 1-2 | Seize the Maize
a0b33083 winners 3 | Offdogs | 2-0 | Seize the Maize
59921bf8 winners 3 | "T" Baggers | 2-0 | Cuzzo's Clinic
1e48b0a1 winners 4 | "T" Baggers | 2-0 | Offdogs
4de68eef losers 1 | Hole Burners | |
6f69a3ad losers 1 | Buttery Nips | |
7b8d20b1 losers 2 | Degeneration X | |
b3b2cbf8 losers 2 | Hole Violators | |
5c101001 losers 2 | Pepperoni Cheesers | 2-0 | Hole Burners
4935e6ab losers 2 | 3 Amigos | 2-0 | Buttery Nips
0029eedb losers 3 | 3 Amigos | 2-0 | Hole Violators
f78cfc3b losers 3 | Pepperoni Cheesers | 0-2 | Degeneration X
b5e44dbe losers 4 | Cuzzo's Clinic | 2-0 | Degeneration X
464021f7 losers 4 | Seize the Maize | 2-0 | 3 Amigos
841bf9ff losers 5 | Seize the Maize | 0-2 | Cuzzo's Clinic
29cd657a losers 6 | Offdogs | 0-2 | Cuzzo's Clinic
8d3ab3e7 finals 1 | "T" Baggers | 0-2 | Cuzzo's Clinic
caa82185 finals 2 | "T" Baggers | 0-2 | Cuzzo's Clinic`,
  [RECREATIONAL]: `
da486d01 winners 1 | Hole Enchilada Dogs | |
c3a5a7f0 winners 1 | Corn Kitties | |
db494d13 winners 1 | Double Trouble | 0-2 | Burning Holes & Taking Souls
b4249d18 winners 1 | Here for Fireball | |
f61f3ad9 winners 2 | Hole Enchilada Dogs | 2-0 | Corn Kitties
85d0ad99 winners 2 | Here for Fireball | 2-0 | Burning Holes & Taking Souls
26aa3f4b winners 3 | Here for Fireball | 0-2 | Hole Enchilada Dogs
5f2718c2 losers 1 | Double Trouble | |
5a7366b5 losers 2 | Corn Kitties | 0-2 | Double Trouble
ef91f6ec losers 2 | Burning Holes & Taking Souls | |
0c8a8c53 losers 3 | Double Trouble | 1-2 | Burning Holes & Taking Souls
d85a353b losers 4 | Here for Fireball | 2-0 | Burning Holes & Taking Souls
7dab90fc finals 1 | Hole Enchilada Dogs | 2-1 | Here for Fireball
54464e4c finals 2 | Hole Enchilada Dogs | | Here for Fireball`,
};

const idOf = (name: string): string => TEAMS[name][0];
/** A match id in the table's own shape: the first part is the real one. */
const matchId = (short: string) => `${short}-0000-4000-8000-000000000000`;

const readRow = (line: string) => {
  const [head, team1, games, team2] = line.split('|').map((part) => part.trim());
  const [first, second] = games ? games.split('-').map(Number) : [null, null];
  const isBye = !team2;
  let winner: string | null = isBye ? idOf(team1) : null;
  if (first !== null && second !== null) winner = idOf(first > second ? team1 : team2);
  return {
    head: head.split(' '),
    team1_id: idOf(team1),
    team2_id: isBye ? null : idOf(team2),
    winner_id: winner,
    games: [first, second],
  };
};

const regular = (REGULAR + BANDITS_FILL)
  .trim()
  .split('\n')
  .map((line) => {
    const { head, games, ...sides } = readRow(line);
    return {
      id: matchId(head[0]),
      season_id: FALL_2026,
      date: `${head[1]}:00+00:00`,
      iscompleted: true,
      team1_game_wins: games[0],
      team2_game_wins: games[1],
      ...sides,
    };
  });

const playoffs = Object.entries(PLAYOFFS).flatMap(([bracketId, rows]) =>
  rows
    .trim()
    .split('\n')
    .map((line) => {
      const { head, games, ...sides } = readRow(line);
      return {
        id: matchId(head[0]),
        bracket_id: bracketId,
        match_type: head[1],
        round: Number(head[2]),
        position: 1,
        team1_score: games[0],
        team2_score: games[1],
        brackets: {
          season_id: FALL_2026,
          format: 'Double Elimination',
          uses_brackets_manager: true,
        },
        ...sides,
      };
    })
);

const season = (name: string, start: string) => ({
  name,
  start_date: start,
  is_active: false,
  playoffs_active: false,
});

const statRows = (team: string) => {
  const [, division, place, wins, losses] = TEAMS[team];
  return [
    {
      season_id: FALL_2026,
      match_wins: wins,
      match_losses: losses,
      champion: place === 1,
      runner_up: place === 2,
      playoff_rank: place,
      division_name: division,
      seasons: season('Fall 2026', '2026-10-01'),
    },
    ...EARLIER_TITLES.filter(([name]) => name === team).map(([, name, start, division_name]) => ({
      season_id: `${start}-title`,
      match_wins: 12,
      match_losses: 3,
      champion: true,
      runner_up: false,
      playoff_rank: 1,
      division_name,
      seasons: season(name, start),
    })),
  ];
};

const fieldRows = Object.values(TEAMS).map(([team_id, division_name, place]) => ({
  team_id,
  season_id: FALL_2026,
  runner_up: place === 2,
  champion: place === 1,
  playoff_rank: place,
  division_name,
}));

/** The tables one card is read from, for a spec to correct before the page opens. */
export const fall2026Tables = (team: string) => ({
  stats: structuredClone(statRows(team)),
  seeds: {
    'Sweat Bandits': 7,
    'The Undigestibles': 10,
    'Baggin Rights': 2,
    'Happy Valley Hole Hunters': 3,
    'Toss D.Bag': 8,
    'Wrong Hole': 4,
  } as Record<string, number>,
  field: structuredClone(fieldRows),
  regular: structuredClone(
    regular.filter(
      (row) =>
        [row.team1_id, row.team2_id].includes(idOf(team)) &&
        (team === 'Sweat Bandits' || !row.id.startsWith('f000000'))
    )
  ),
  playoffs: structuredClone(playoffs),
});
export type Fall2026Tables = ReturnType<typeof fall2026Tables>;

export const teamId = idOf;
export const findMatch = (tables: Fall2026Tables, short: string) => {
  const found = tables.regular.find(({ id }) => id === matchId(short));
  if (!found) throw new Error(`no match ${short}`);
  return found;
};

interface Stub {
  tables?: Fall2026Tables;
  /** The address of a team's art, or null for initials. */
  logoOf?: (name: string) => string | null;
}

/** Answer everything a season card's page asks, from the rows above. Nothing else is stored. */
export const stubFall2026 = async (
  page: Page,
  team: string,
  { tables = fall2026Tables(team), logoOf = () => null }: Stub = {}
) => {
  await stubSupabase(page);
  const answer = (path: RegExp, rows: (url: URL) => unknown) =>
    page.route(path, (route) =>
      route.fulfill(
        route.request().method() === 'OPTIONS'
          ? jsonResponse(null, 204)
          : jsonResponse(rows(new URL(route.request().url())))
      )
    );
  const division = TEAMS[team][1];
  const brackets: Record<string, string> = {
    Recreational: RECREATIONAL,
    Competitive: COMPETITIVE,
    Intermediate: INTERMEDIATE,
  };
  const bracket = brackets[division];
  const people = Object.entries(TEAMS)
    .filter(([, [, name]]) => name === division)
    .map(([name, [team_id]], i) => ({
      id: i + 1,
      tournament_id: bracket,
      team_id,
      name,
      position: tables.seeds[name] ?? null,
    }));
  await answer(/\/rest\/v1\/participant\?/, () => people);
  await answer(/\/rest\/v1\/v_team_details/, (url) => {
    const only = url.searchParams.get('team_id');
    return Object.entries(TEAMS)
      .filter(([, [id]]) => !only || only.includes(id))
      .map(([name, [id, division]]) => ({
        team_id: id,
        name,
        logo_url: logoOf(name),
        image_url: logoOf(name),
        // Between two seasons nobody has a result.
        wins: 0,
        losses: 0,
        game_wins: 0,
        game_losses: 0,
        division_id: division,
        divisionname: division,
        sos: null,
        power_score: null,
        career_power_score: null,
        win_percentage: null,
        game_win_percentage: null,
        players: [],
        created_at: '2025-01-01T00:00:00.000Z',
        close_match_losses: 0,
      }));
  });
  await answer(/\/rest\/v1\/team_season_stats/, (url) => {
    if (url.searchParams.get('champion') === 'eq.true')
      return tables.field.filter((row) => row.champion);
    return url.searchParams.has('team_id') ? tables.stats : tables.field;
  });
  await answer(/\/rest\/v1\/seasons\?/, (url) =>
    url.searchParams.get('is_active') === 'eq.true' ||
    url.searchParams.get('playoffs_active') === 'eq.true'
      ? []
      : [
          {
            ...season('Fall 2026', '2026-10-01'),
            id: FALL_2026,
            end_date: '2026-12-01',
            is_archived: true,
          },
        ]
  );
  const group = { id: matchId('f2000001'), name: division, display_division: division };
  const champ = tables.field.find((row) => row.champion && row.division_name === division);
  await answer(/\/rest\/v1\/divisions\?/, () => [group]);
  await answer(/\/rest\/v1\/brackets\?/, () => [
    {
      id: bracket,
      title: `${division} Fall 2026`,
      season_id: FALL_2026,
      state: 'completed',
      format: 'Double Elimination',
      uses_brackets_manager: true,
      bracket_data: null,
      division_id: group.id,
      divisions: group,
      created_at: '2026-11-20T00:00:00.000Z',
      wb_champion_id: champ?.team_id,
      wb_champion: people.find((p) => p.team_id === champ?.team_id),
    },
  ]);
  await answer(/\/rest\/v1\/stage\?/, () => [
    {
      id: 1,
      name: 'Main',
      type: 'double_elimination',
      tournament_id: bracket,
      number: 1,
      settings: { grandFinal: 'double' },
    },
  ]);
  await answer(/\/rest\/v1\/teams\?/, () => people.map((p) => ({ id: p.team_id, name: p.name })));
  const groups = ['winners', 'losers', 'finals'];
  const rounds = new Map<number, { id: number; group_id: number; number: number }>();
  const counts = new Map<number, number>();
  const matches = tables.playoffs
    .filter((row) => row.bracket_id === bracket)
    .map((row, index) => {
      const group_id = groups.indexOf(row.match_type) + 1;
      const round_id = 100 * group_id + row.round;
      rounds.set(round_id, { id: round_id, group_id, number: row.round });
      const number = (counts.get(round_id) ?? 0) + 1;
      counts.set(round_id, number);
      const result = (id: string | null) => {
        if (!id) return 'bye';
        if (!row.winner_id) return null;
        return id === row.winner_id ? 'win' : 'loss';
      };
      return {
        id: index + 1,
        stage_id: 1,
        group_id,
        round_id,
        number,
        child_count: 0,
        status: row.winner_id ? 4 : 0,
        opponent1_id: people.find((p) => p.team_id === row.team1_id)?.id ?? null,
        opponent2_id: people.find((p) => p.team_id === row.team2_id)?.id ?? null,
        opponent1_score: row.team1_score,
        opponent2_score: row.team2_score,
        opponent1_result: result(row.team1_id),
        opponent2_result: result(row.team2_id),
      };
    });
  await answer(/\/rest\/v1\/group\?/, () =>
    groups.map((_, i) => ({ id: i + 1, number: i + 1, stage_id: 1 }))
  );
  await answer(/\/rest\/v1\/round\?/, () => [...rounds.values()]);
  await answer(/\/rest\/v1\/match\?/, () => matches);
  await answer(/\/rest\/v1\/matches_archive/, () => tables.regular);
  await answer(/\/rest\/v1\/playoff_matches/, (url) => {
    const inBrackets = url.searchParams.get('bracket_id');
    if (inBrackets) return tables.playoffs.filter((row) => inBrackets.includes(row.bracket_id));
    return tables.playoffs.filter(
      (row) => row.winner_id !== null && [row.team1_id, row.team2_id].includes(idOf(team))
    );
  });
};
