import type { Page } from '@playwright/test';

import { jsonResponse, stubSupabase } from './supabaseMocks';

/**
 * Fall 2026 as it is stored: the six teams whose season cards the specs open,
 * every team they met, and the three brackets with their seeds. Test data only: no rule in the app
 * knows a team or a season by name.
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

/** Every team that the app lists, by name. */
export const LISTED_TEAMS = Object.keys(TEAMS).filter((name) => TEAMS[name][1] !== 'Hidden');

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
26e1b21c 2026-10-08T23:30 | Sweat Bandits | 2-0 | Wrong Hole
5e54fbf2 2026-10-09T00:00 | Degeneration X | 0-2 | Cuzzo's Clinic
a81e6e52 2026-10-09T00:00 | Seize the Maize | 2-1 | Wrong Hole
53890774 2026-10-09T00:00 | Cornelius Bag | 2-0 | Sweat Bandits
82855822 2026-10-09T00:30 | Corn Kitties | 1-2 | Here for Fireball
0d099b78 2026-10-09T00:30 | Sha-Bags | 1-2 | Sweat Bandits
75e0e692 2026-10-09T01:00 | Smooth Sliders | 1-2 | Here for Fireball
686a39ba 2026-10-09T01:00 | Corn Kitties | 0-2 | Baggin Rights
5baf1b2b 2026-10-09T01:00 | Sweat Bandits | 2-1 | Happy Valley Hole Hunters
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
20283bf6 2026-10-22T23:30 | Sweat Bandits | 1-2 | Toss D.Bag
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
d41c834e 2026-10-30T00:00 | Hole Burners | 2-0 | Sweat Bandits
4e880828 2026-10-30T00:30 | Seize the Maize | 0-2 | 3 Amigos
21688dd6 2026-10-30T00:30 | Cornelius Bag | 2-1 | Here for Fireball
ec65c245 2026-10-30T00:30 | Hole Enchilada Dogs | 0-2 | Sha-Bags
7529c827 2026-10-30T00:30 | The Cornholy Trinity | 0-2 | Sweat Bandits
ba2446c9 2026-10-30T01:00 | Here for Fireball | 2-1 | Tom & Tom
c897c983 2026-10-30T01:00 | Sweat Bandits | 1-2 | Seize the Maize
09cb51c3 2026-10-30T01:00 | Hole Enchilada Dogs | 0-2 | The Cornholy Trinity
a757a2c5 2026-11-05T23:30 | Here for Fireball | 1-2 | On a Mission
9fcc9cfe 2026-11-06T00:00 | Here for Fireball | 0-2 | Toss D.Bag
aede3218 2026-11-06T00:30 | Burning Holes & Taking Souls | 1-2 | Corn Kitties
409a27ba 2026-11-06T01:00 | Buttery Nips | 2-1 | Corn Kitties
15742058 2026-11-06T01:30 | Seize the Maize | 2-1 | Happy Valley Hole Hunters
ffa84ad7 2026-11-06T01:30 | Hole Enchilada Dogs | 2-0 | Double Trouble
85823a00 2026-11-06T01:30 | Sweat Bandits | 0-2 | Baggin Rights
3697cbe4 2026-11-06T02:00 | Hole Enchilada Dogs | 0-2 | Seize the Maize
1147ce5e 2026-11-06T02:00 | Sweat Bandits | 0-2 | Degeneration X`;

const COMPETITIVE = '355b23d4-0b81-4c1e-a706-01d50b41b4dc';
export const RECREATIONAL = 'b7959ca5-ab6a-41f4-aefb-99d934bb4e7a';
export const INTERMEDIATE = '53093299-2ccd-4b03-bd71-38311439b629';

/** The teams of each bracket, first seed to last. */
const SEEDS: Record<string, string[]> = {
  [COMPETITIVE]: [
    '"T" Baggers',
    'Offdogs',
    'Degeneration X',
    "Cuzzo's Clinic",
    'Hole Violators',
    'Seize the Maize',
    'Pepperoni Cheesers',
    '3 Amigos',
    'Hole Burners',
    'Buttery Nips',
  ],
  [INTERMEDIATE]: [
    'Cornelius Bag',
    'Baggin Rights',
    'Happy Valley Hole Hunters',
    'Wrong Hole',
    'Sha-Bags',
    'Smooth Sliders',
    'Sweat Bandits',
    'Toss D.Bag',
    'On a Mission',
    'The Undigestibles',
    'Tom & Tom',
    'The Cornholy Trinity',
  ],
  [RECREATIONAL]: [
    'Here for Fireball',
    'Hole Enchilada Dogs',
    'Corn Kitties',
    'Double Trouble',
    'Burning Holes & Taking Souls',
  ],
};

/** 'id half round | team 1 | games | team 2'. No team 2 is a bye, no games is not played. */
const PLAYOFFS: Record<string, string> = {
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
  [INTERMEDIATE]: `
d0609ddb winners 1 | Cornelius Bag | |
e3fb0edf winners 1 | Toss D.Bag | 2-0 | On a Mission
a4664bd0 winners 1 | Wrong Hole | |
05dbd471 winners 1 | Sha-Bags | 2-0 | The Cornholy Trinity
151ebe5c winners 1 | Baggin Rights | |
eeee8aa9 winners 1 | Sweat Bandits | 2-0 | The Undigestibles
d63e1828 winners 1 | Happy Valley Hole Hunters | |
97b07044 winners 1 | Smooth Sliders | 2-0 | Tom & Tom
d6958b6c winners 2 | Cornelius Bag | 0-2 | Toss D.Bag
a13250b9 winners 2 | Wrong Hole | 2-1 | Sha-Bags
13c43172 winners 2 | Baggin Rights | 0-2 | Sweat Bandits
69133136 winners 2 | Happy Valley Hole Hunters | 2-0 | Smooth Sliders
1b9c1ae4 winners 3 | Toss D.Bag | 2-0 | Wrong Hole
d22f2f9f winners 3 | Sweat Bandits | 2-0 | Happy Valley Hole Hunters
ec5690b1 winners 4 | Toss D.Bag | 0-2 | Sweat Bandits
c700579f losers 1 | On a Mission | |
b335c985 losers 1 | The Cornholy Trinity | |
70221824 losers 1 | The Undigestibles | |
5d1ff9ab losers 1 | Tom & Tom | |
b04734ec losers 2 | Sha-Bags | 2-0 | Tom & Tom
ea94c6d6 losers 2 | Cornelius Bag | 2-0 | The Undigestibles
5de56f36 losers 2 | Smooth Sliders | 2-1 | The Cornholy Trinity
5d7921d2 losers 2 | Baggin Rights | 2-0 | On a Mission
21d41c73 losers 3 | Sha-Bags | 0-2 | Cornelius Bag
2353f27f losers 3 | Smooth Sliders | 2-1 | Baggin Rights
c992c6d9 losers 4 | Happy Valley Hole Hunters | 2-1 | Cornelius Bag
0de7646c losers 4 | Wrong Hole | 2-1 | Smooth Sliders
eb6e0223 losers 5 | Happy Valley Hole Hunters | 0-2 | Wrong Hole
1b307719 losers 6 | Toss D.Bag | 0-2 | Wrong Hole
c998f22f finals 1 | Sweat Bandits | 2-1 | Wrong Hole
4085dbc9 finals 2 | Sweat Bandits | | Wrong Hole`,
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

const regular = REGULAR.trim()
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
      // Not copied from the league: a spec that shows it sets it.
      power_score: null as number | null,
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
      power_score: null,
      seasons: season(name, start),
    })),
  ];
};

const fieldRows = Object.values(TEAMS).map(([team_id, division_name, place]) => ({
  team_id,
  champion: place === 1,
  playoff_rank: place,
  division_name,
}));

/** The lists the brackets were made from. */
const participants = Object.entries(SEEDS).flatMap(([tournament_id, names]) =>
  names.map((name, index) => ({ tournament_id, team_id: idOf(name), name, position: index + 1 }))
);

/** The tables one card is read from, for a spec to correct before the page opens. */
export const fall2026Tables = (team: string) => ({
  stats: structuredClone(statRows(team)),
  field: structuredClone(fieldRows),
  regular: structuredClone(
    regular.filter((row) => [row.team1_id, row.team2_id].includes(idOf(team)))
  ),
  playoffs: structuredClone(playoffs),
  participants: structuredClone(participants),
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
  /** An older team with the same name, which the readable address then opens. */
  hasNamesake?: boolean;
}

/** The teams as the app lists them, one team when the read asks for one. */
const teamView = (url: URL, logoOf: (name: string) => string | null = () => null) => {
  const only = /[0-9a-f-]{36}/.exec(url.searchParams.get('team_id') ?? '')?.[0];
  return Object.entries(TEAMS)
    .filter(([, [id]]) => !only || id === only)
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
};

/** Answer everything a season card's page asks, from the rows above. Nothing else is stored. */
export const stubFall2026 = async (
  page: Page,
  team: string,
  { tables = fall2026Tables(team), logoOf = () => null, hasNamesake = false }: Stub = {}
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
  await answer(/\/rest\/v1\/v_team_details/, (url) => {
    const teams = teamView(url, logoOf);
    const isList = !url.searchParams.has('team_id');
    const [own] = teams.filter(({ team_id }) => team_id === idOf(team));
    return hasNamesake && isList
      ? [{ ...own, team_id: '00000000-0000-4000-8000-000000000001' }, ...teams]
      : teams;
  });
  await answer(/\/rest\/v1\/team_season_stats/, (url) =>
    url.searchParams.has('team_id') ? tables.stats : tables.field
  );
  await answer(/\/rest\/v1\/matches_archive/, () => tables.regular);
  await answer(/\/rest\/v1\/participant\?/, (url) =>
    tables.participants.filter((row) =>
      url.searchParams.get('tournament_id')?.includes(row.tournament_id)
    )
  );
  await answer(/\/rest\/v1\/playoff_matches/, (url) => {
    const inBrackets = url.searchParams.get('bracket_id');
    if (inBrackets) return tables.playoffs.filter((row) => inBrackets.includes(row.bracket_id));
    // The finals of the whole season: they say who may be called a champion.
    if (url.searchParams.has('match_type')) {
      return tables.playoffs.filter((row) => row.match_type === 'finals' && row.winner_id !== null);
    }
    return tables.playoffs.filter(
      (row) => row.winner_id !== null && [row.team1_id, row.team2_id].includes(idOf(team))
    );
  });
};

/** The cards of more teams, beside the one that `stubFall2026` opened: each by its own id. */
export const stubMoreCards = async (page: Page, cards: Record<string, Fall2026Tables | null>) => {
  await page.route(/\/rest\/v1\/(team_season_stats|matches_archive|playoff_matches)\?/, (route) => {
    const url = decodeURIComponent(route.request().url());
    const table = url.split('?')[0].split('/').pop();
    const asked = Object.entries(cards).find(([name]) => url.includes(idOf(name)));
    if (!asked || route.request().method() === 'OPTIONS') return route.fallback();
    const [name, tables] = asked;
    // Null: this team's rows cannot be read.
    if (!tables) return route.fulfill(jsonResponse({ message: 'down' }, 500));
    if (table === 'team_season_stats') return route.fulfill(jsonResponse(tables.stats));
    if (table === 'matches_archive') return route.fulfill(jsonResponse(tables.regular));
    return route.fulfill(
      jsonResponse(
        tables.playoffs.filter(
          (row) => row.winner_id && [row.team1_id, row.team2_id].includes(idOf(name))
        )
      )
    );
  });
};

const HALF_NUMBERS: Record<string, number> = { winners: 1, losers: 2, finals: 3 };
const BRACKET_NAMES: Record<string, string> = {
  [COMPETITIVE]: 'Competitive',
  [INTERMEDIATE]: 'Intermediate',
  [RECREATIONAL]: 'Recreational',
};

/** One bracket as the Playoffs page reads it: the tables of the bracket library. */
export const stubFall2026Bracket = async (
  page: Page,
  bracketId: string,
  stored: { wb_champion_id?: string | null } = {}
) => {
  const list = participants
    .filter((row) => row.tournament_id === bracketId)
    .map((row) => ({ ...row, id: row.position }));
  const seedOf = (id: string | null) => list.find((row) => row.team_id === id)?.id ?? null;
  const mine = playoffs.filter((row) => row.bracket_id === bracketId);
  // One stage with id 1. The number of a round starts again in each half; its id does not.
  const roundId = (half: string, round: number) => HALF_NUMBERS[half] * 100 + round;
  const matches = mine.map((row, index) => {
    const isWin = (id: string | null) => (row.winner_id && row.winner_id === id ? 'win' : null);
    const place = mine.filter(
      (other, at) => at <= index && other.match_type === row.match_type && other.round === row.round
    ).length;
    return {
      id: index + 1,
      stage_id: 1,
      group_id: HALF_NUMBERS[row.match_type],
      round_id: roundId(row.match_type, row.round),
      number: place,
      child_count: 0,
      status: row.winner_id ? 4 : 2,
      opponent1_id: seedOf(row.team1_id),
      opponent1_score: row.team1_score ?? null,
      opponent1_result: isWin(row.team1_id),
      opponent1_position: null,
      opponent2_id: seedOf(row.team2_id),
      opponent2_score: row.team2_score ?? null,
      opponent2_result: isWin(row.team2_id),
      opponent2_position: null,
    };
  });
  const rounds = [...new Set(matches.map((match) => match.round_id))].map((id) => ({
    id,
    group_id: Math.floor(id / 100),
    number: id % 100,
    stage_id: 1,
  }));
  const bracket = {
    id: bracketId,
    title: `${BRACKET_NAMES[bracketId]} Playoffs`,
    format: 'Double Elimination',
    state: 'completed',
    division_id: BRACKET_NAMES[bracketId],
    season_id: FALL_2026,
    divisions: { display_division: BRACKET_NAMES[bracketId], name: BRACKET_NAMES[bracketId] },
    challonge_tournament_id: null,
    uses_brackets_manager: true,
    wb_champion_id: mine.filter((row) => row.winner_id).at(-1)?.winner_id ?? null,
    wb_champion: null,
    bracket_data: null,
    participants: null,
    ...stored,
  };
  const teams = list.map(({ team_id, name }) => ({
    id: team_id,
    name,
    logo_url: null,
    image_url: null,
  }));
  const answer = (path: RegExp, rows: unknown[]) =>
    page.route(path, (route) => {
      const isOne = route.request().headers().accept?.includes('vnd.pgrst.object');
      return route.fulfill(
        route.request().method() === 'OPTIONS'
          ? jsonResponse(null, 204)
          : jsonResponse(isOne ? rows[0] : rows)
      );
    });
  await answer(/\/rest\/v1\/brackets\?/, [bracket]);
  await answer(/\/rest\/v1\/stage\?/, [
    {
      id: 1,
      name: bracket.title,
      type: 'double_elimination',
      tournament_id: bracketId,
      number: 1,
      settings: { grandFinal: 'double' },
    },
  ]);
  await answer(
    /\/rest\/v1\/group\?/,
    [1, 2, 3].map((id) => ({ id, number: id, stage_id: 1 }))
  );
  await answer(/\/rest\/v1\/round\?/, rounds);
  await answer(/\/rest\/v1\/match\?/, matches);
  await answer(/\/rest\/v1\/participant\?/, list);
  await answer(/\/rest\/v1\/teams\?/, teams);
};

/** The seasons before Fall 2026 whose Competitive title another team won. */
const OTHER_TITLES = [
  ['Offdogs', 'Fall 2025', '2025-10-02'],
  ["Baggin' & Braggin'", 'Summer 1 2026', '2026-06-18'],
];

/** The columns a read can ask for by value, answered as PostgREST would. */
const FILTERS = ['season_id', 'team_id', 'tournament_id', 'bracket_id', 'match_type'];
const keep = (url: URL, rows: Record<string, unknown>[]) => {
  // The season of a playoff match is on its bracket.
  const bracketSeason = url.searchParams.get('brackets.season_id');
  return rows.filter(
    (row) =>
      (!bracketSeason ||
        bracketSeason === `eq.${(row.brackets as { season_id: string }).season_id}`) &&
      !(url.searchParams.has('winner_id') && row.winner_id === null) &&
      FILTERS.every((column) => {
        const asked = url.searchParams.get(column);
        return !asked || !(column in row) || asked.includes(String(row[column]));
      })
  );
};

/** The playoffs with the second Competitive final corrected: Cuzzo's Clinic lost it. */
export const correctedFinal = () =>
  playoffs.map((row) =>
    row.id === matchId('caa82185')
      ? { ...row, team1_score: 2, team2_score: 1, winner_id: idOf('"T" Baggers') }
      : row
  );

/** The league's whole stored history, for the offseason edition of Insights. */
export const stubFall2026History = async (
  page: Page,
  { playoffRows = structuredClone(playoffs) }: { playoffRows?: typeof playoffs } = {}
) => {
  await stubSupabase(page);
  const known = Object.entries(TEAMS).filter(([, row]) => row[3] !== undefined);
  const others = OTHER_TITLES.map(([name, season_name, start]) => ({
    team_id: TEAMS[name]?.[0] ?? name,
    season_id: `${start}-title`,
    match_wins: 12,
    match_losses: 3,
    champion: true,
    runner_up: false,
    playoff_rank: 1,
    division_name: 'Competitive',
    seasons: season(season_name, start),
  }));
  const stats = [
    ...known.flatMap(([name, [team_id]]) => statRows(name).map((row) => ({ ...row, team_id }))),
    ...others,
  ];
  const seasons = new Map(
    stats.map((row) => [row.season_id, { id: row.season_id, ...row.seasons }])
  );
  const teams = [...Object.entries(TEAMS).map(([name, [id]]) => ({ id, name }))].concat({
    id: "Baggin' & Braggin'",
    name: "Baggin' & Braggin'",
  });
  const tables: Record<string, Record<string, unknown>[]> = {
    seasons: [...seasons.values()],
    teams,
    brackets: Object.keys(PLAYOFFS).map((id) => ({
      id,
      season_id: FALL_2026,
      format: 'Double Elimination',
    })),
    team_season_stats: stats.map((row) => ({
      ...row,
      teams: { name: teams.find(({ id }) => id === row.team_id)?.name, logo_url: null },
      power_score: null,
      game_wins: 0,
      game_losses: 0,
    })),
    matches_archive: regular,
    playoff_matches: playoffRows,
    participant: participants,
  };
  await page.route(
    /\/rest\/v1\/(seasons|teams|brackets|team_season_stats|matches_archive|playoff_matches|participant)\?/,
    (route) => {
      if (route.request().method() === 'OPTIONS') return route.fulfill(jsonResponse(null, 204));
      const url = new URL(route.request().url());
      // No season is live: the reads that ask for one get no row.
      const asksForLive = ['is_active', 'playoffs_active'].some((name) =>
        url.searchParams.has(name)
      );
      const rows = asksForLive ? [] : keep(url, tables[url.pathname.split('/').pop() ?? '']);
      const isOne = route.request().headers().accept?.includes('vnd.pgrst.object');
      return route.fulfill(jsonResponse(isOne ? (rows[0] ?? null) : rows));
    }
  );
};

/** One past league night: posted timeslots, and the stored results behind them. */
export const stubFall2026Night = async (page: Page, nightKey: string) => {
  await stubFall2026History(page);
  const fallRows = Object.entries(TEAMS).map(
    ([name, [id, division, place, won = 1, lost = 1]]) => ({
      team_id: id,
      season_id: FALL_2026,
      match_wins: won,
      match_losses: lost,
      game_wins: won * 2,
      game_losses: lost * 2,
      sos: null,
      power_score: null,
      champion: place === 1,
      runner_up: place === 2,
      division_name: division,
      playoff_rank: place,
      teams: { name, logo_url: null, image_url: null },
      seasons: { is_archived: false },
    })
  );
  await page.route(/\/rest\/v1\/team_season_stats\?.*is_archived/, (route) =>
    route.fulfill(jsonResponse(route.request().url().includes(FALL_2026) ? fallRows : []))
  );
  await page.route(/\/rest\/v1\/matches_archive\?.*date=gte/, (route) => {
    const [from, to] = new URL(route.request().url()).searchParams
      .getAll('date')
      .map((filter) => Date.parse(filter.slice(filter.indexOf('.') + 1)));
    const rows = regular.filter(({ date }) => Date.parse(date) >= from && Date.parse(date) < to);
    return route.fulfill(
      jsonResponse(rows.sort((a, b) => a.date.localeCompare(b.date) || a.id.localeCompare(b.id)))
    );
  });
  await page.route(/\/rest\/v1\/team_timeslots\?/, (route) => {
    const asked = new URL(route.request().url()).searchParams.get('match_date');
    const slots = Object.entries(TEAMS)
      .slice(0, 4)
      .map(([name, [team_id]], index) => ({
        id: `slot-${index}`,
        match_date: nightKey,
        timeslot: '6:30 PM',
        team_id,
        created_at: `${nightKey}T12:00:00Z`,
        is_back_to_back: false,
        is_double_header: false,
        pair_slot: null,
        match_sequence: null,
        teams: { id: team_id, name, logo_url: null, image_url: null },
      }));
    return route.fulfill(jsonResponse(asked && asked !== `eq.${nightKey}` ? [] : slots));
  });
};

/**
 * The match list of any two teams on Compare, from the rows above. `again`
 * stores one more meeting of a match's two teams, half an hour later.
 */
export const stubFall2026Series = async (page: Page, { again }: { again?: string } = {}) => {
  const extra = regular
    .filter(({ id }) => again && id === matchId(again))
    .map((row) => ({
      ...row,
      id: matchId('0000d0b1'),
      date: new Date(Date.parse(row.date) + 30 * 60_000).toISOString(),
      team1_game_wins: 2,
      team2_game_wins: 0,
      winner_id: row.team1_id,
    }));
  const all = [
    ...[...regular, ...extra].map((row) => ({ ...row, isPlayoff: false })),
    ...playoffs
      .filter((row) => row.team2_id && row.winner_id && row.team1_score !== null)
      .map((row) => ({
        ...row,
        date: '2026-11-12T12:00:00Z',
        team1_game_wins: row.team1_score,
        team2_game_wins: row.team2_score,
        isPlayoff: true,
      })),
  ];
  const met = (one: string) =>
    all.filter(({ team1_id, team2_id }) => [team1_id, team2_id].includes(one));
  const reply = (path: RegExp, rows: (url: URL, body: Record<string, string>) => unknown) =>
    page.route(path, (route) => {
      const request = route.request();
      if (request.method() === 'OPTIONS') return route.fulfill(jsonResponse(null, 204));
      const body = request.postData() ? (request.postDataJSON() as Record<string, string>) : {};
      return route.fulfill(jsonResponse(rows(new URL(request.url()), body)));
    });
  await reply(/\/rest\/v1\/v_team_details/, (url) => teamView(url));
  await reply(/\/rpc\/get_head_to_head_records/, (_url, { p_team_id: one }) => {
    const opponents = new Set(
      met(one).map((row) => (row.team1_id === one ? row.team2_id : row.team1_id))
    );
    return [...opponents].map((opponent_id) => {
      const played = met(one).filter((row) => [row.team1_id, row.team2_id].includes(opponent_id));
      const wins = played.filter(({ winner_id }) => winner_id === one).length;
      return {
        team_id: one,
        opponent_id,
        matches_played: played.length,
        wins,
        losses: played.length - wins,
        game_wins: 0,
        game_losses: 0,
        win_pct: null,
        last_played_at: null,
      };
    });
  });
  await reply(/\/rpc\/get_opponent_match_history/, (_url, body) =>
    met(body.p_team_id)
      .filter((row) => [row.team1_id, row.team2_id].includes(body.p_opponent_id))
      .sort((a, b) => b.date.localeCompare(a.date))
  );
  await reply(/\/rest\/v1\/playoff_matches\?.*[?&]id=in/, (url) =>
    playoffs
      .filter(({ id }) => url.searchParams.get('id')?.includes(id))
      .map((row) => ({
        ...row,
        brackets: {
          wb_champion_id: null,
          seasons: { id: FALL_2026, name: 'Fall 2026', start_date: '2026-10-01' },
        },
      }))
  );
  if (!extra.length) return;
  await page.route(/\/rest\/v1\/matches_archive\?.*date=gte/, (route) => {
    const night = regular.filter(
      ({ date }) => date.slice(0, 13) >= '2026-10-15T20' && date < '2026-10-16T04'
    );
    return route.fulfill(
      jsonResponse([...night, ...extra].sort((a, b) => Date.parse(a.date) - Date.parse(b.date)))
    );
  });
};
