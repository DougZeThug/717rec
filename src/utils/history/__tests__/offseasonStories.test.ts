import { describe, expect, it } from 'vitest';

import { buildOffseasonStories } from '../offseasonStories';
import type {
  RecordBookSource,
  RecordPlayoffMatch,
  RecordRegularMatch,
  RecordSeason,
  RecordSeasonStat,
} from '../recordBook';

const TODAY = '2026-12-23';

const season = (id: string, name: string, startDate: string | null): RecordSeason => ({
  id,
  name,
  startDate,
  endDate: null,
  isActive: false,
  playoffsActive: false,
});

const S1 = season('s1', 'Spring 2026', '2026-03-05');
const S2 = season('s2', 'Summer 2026', '2026-06-04');
const S3 = season('s3', 'Fall 2026', '2026-09-03');

const TEAMS = [
  { id: 'a', name: 'Aces', logoUrl: 'aces.png' },
  { id: 'b', name: 'Bags' },
  { id: 'c', name: 'Corn' },
  { id: 'd', name: 'Dogs' },
  { id: 'e', name: 'Eagles' },
];

/** One season row. No match and no score, unless the test says so. */
const row = (
  teamId: string,
  seasonId: string,
  divisionName: string | null,
  extra: Partial<RecordSeasonStat> = {}
): RecordSeasonStat => ({
  teamId,
  seasonId,
  divisionName,
  champion: false,
  powerScore: null,
  matchWins: 0,
  matchLosses: 0,
  gameWins: 0,
  gameLosses: 0,
  ...extra,
});

const champ = (teamId: string, seasonId: string, divisionName: string | null) =>
  row(teamId, seasonId, divisionName, { champion: true });

let nextId = 0;
/** `aWins` matches won by the first team, then `bWins` won by the second. */
const meetings = (
  team1Id: string,
  team2Id: string,
  aWins: number,
  bWins: number,
  seasonId: string | null = 's3'
): RecordRegularMatch[] =>
  Array.from({ length: aWins + bWins }, (_, index) => {
    nextId += 1;
    return {
      id: `m${nextId}`,
      seasonId,
      date: '2026-09-10T23:00:00Z',
      team1Id,
      team2Id,
      winnerId: index < aWins ? team1Id : team2Id,
    };
  });

const playoff = (
  team1Id: string,
  team2Id: string | null,
  winnerId: string,
  bracketId: string | null = null
): RecordPlayoffMatch => {
  nextId += 1;
  return {
    id: `p${nextId}`,
    bracketId,
    round: 1,
    position: 1,
    matchType: 'winners',
    team1Id,
    team2Id,
    winnerId,
  };
};

const tell = (parts: Partial<RecordBookSource>) =>
  buildOffseasonStories(
    {
      seasons: [S3, S1, S2], // any order: the stories sort by start date
      teams: TEAMS,
      seasonStats: [],
      regularMatches: [],
      playoffMatches: [],
      brackets: [],
      ...parts,
    },
    TODAY
  );

describe('which seasons count', () => {
  const rows = [champ('a', 's1', 'Competitive'), champ('b', 's2', 'Competitive')];

  it('says how many finished seasons it reads', () => {
    expect(tell({ seasonStats: rows })?.coverage).toBe(
      'From 2 completed seasons: Spring 2026 to Summer 2026.'
    );
    expect(tell({ seasonStats: rows.slice(0, 1) })?.coverage).toBe(
      'From 1 completed season: Spring 2026.'
    );
  });

  it.each([
    ['the active season', { isActive: true }],
    ['a season with open playoffs', { playoffsActive: true }],
    ['a season that has not started', { startDate: '2027-01-07' }],
    ['a season with no start date', { startDate: null }],
  ])('leaves out %s', (_name, change) => {
    const stories = tell({
      seasons: [S1, S2, { ...S3, ...change }],
      seasonStats: [...rows, champ('c', 's3', 'Competitive')],
    });
    expect(stories?.seasonName).toBe('Summer 2026');
    expect(stories?.titleRace?.titles).toHaveLength(2);
  });

  it('skips a season with no team rows, and is null with nothing finished', () => {
    expect(tell({ seasonStats: rows })?.seasonName).toBe('Summer 2026');
    expect(tell({})).toBeNull();
  });

  it('has only what one bare season can tell', () => {
    expect(tell({ seasonStats: [row('a', 's3', 'Competitive')] })).toEqual({
      seasonName: 'Fall 2026',
      coverage: 'From 1 completed season: Fall 2026.',
      champions: null,
      titleRace: null,
      rivalries: null,
      numbers: [],
      gains: [],
      thirdGames: null,
    });
  });
});

describe('champions', () => {
  it('orders them by division, counts titles and marks a kept one', () => {
    const story = tell({
      seasonStats: [
        champ('a', 's1', 'Competitive'),
        champ('a', 's2', 'Competitive'),
        champ('c', 's3', 'Recreational High'),
        champ('b', 's3', 'Intermediate'),
        { ...champ('a', 's3', 'competitive '), matchWins: 15, matchLosses: 4 },
      ],
    })?.champions;

    expect(story?.headline).toBe('Three ways to win it.');
    expect(story?.champions.map(({ teamName, note }) => [teamName, note])).toEqual([
      ['Aces', 'Kept the title · 3rd on record'],
      ['Bags', 'First title on record'],
      ['Corn', 'First title on record'],
    ]);
    expect(story?.champions[0]).toMatchObject({ record: '15–4', logoUrl: 'aces.png' });
    expect(story?.champions[2].division).toBe('Recreational');
  });

  it('prints a verified reset, unbeaten run and answer from the same rows as the cards', () => {
    const play = (
      team: string,
      opponent: string,
      group: string,
      round: number,
      us = 2,
      them = 0
    ): RecordPlayoffMatch => ({
      ...playoff(team, opponent, us > them ? team : opponent, team),
      games: [us, them],
      matchType: group,
      round,
    });
    const data: Partial<RecordBookSource> = {
      teams: [...TEAMS, { id: 'f', name: 'Foxes' }, { id: 'g', name: 'Geese' }],
      seasonStats: [
        champ('a', 's1', 'Competitive'),
        { ...champ('a', 's3', 'Competitive'), matchWins: 3, matchLosses: 1 },
        { ...champ('b', 's3', 'Intermediate'), matchWins: 5, matchLosses: 1 },
        { ...champ('c', 's3', 'Recreational'), matchWins: 2, matchLosses: 2 },
      ],
      brackets: ['a', 'b', 'c'].map((id) => ({
        id,
        seasonId: 's3',
        isDouble: true,
        drawable: true,
        seeds: { [id]: 7 },
      })),
      regularMatches: [
        ...meetings('c', 'd', 0, 1),
        ...meetings('c', 'e', 0, 1),
        ...meetings('b', 'd', 0, 1),
      ].map((match) => ({ ...match, games: [0, 2] })),
      playoffMatches: [
        play('a', 'd', 'winners', 1, 1, 2),
        play('a', 'e', 'losers', 1),
        play('a', 'd', 'finals', 1),
        play('a', 'd', 'finals', 2),
        ...['f', 'g', 'd', 'e'].map((id, i) => play('b', id, 'winners', i + 1)),
        play('b', 'd', 'finals', 1, 2, 1),
        play('c', 'd', 'winners', 1),
        play('c', 'e', 'finals', 1),
      ],
    };
    const notes = (source: Partial<RecordBookSource>) =>
      tell(source)?.champions?.champions.map(({ note }) => note);
    expect(notes(data)).toEqual([
      'Two finals for title No. 2.',
      'Seeded seventh. Four sweeps, then a 2–1 final.',
      'Swept by both. Beat both for the title.',
    ]);
    expect(
      notes({ ...data, brackets: data.brackets?.map((row) => ({ ...row, seeds: {} })) })?.[1]
    ).toBe('First title on record');
    const missing = data.playoffMatches?.filter((row) => row.bracketId !== 'b' || row.round !== 3);
    expect(notes({ ...data, playoffMatches: missing })?.[1]).toBe('First title on record');
    const dropped = [...(data.seasonStats ?? []), row('d', 's3', 'Hidden2')];
    expect(notes({ ...data, seasonStats: dropped })).toEqual([
      'Kept the title · 2nd on record',
      'First title on record',
      'First title on record',
    ]);
    const corrected = data.playoffMatches?.map((row) =>
      row.bracketId === 'a' && row.matchType === 'finals' && row.round === 2
        ? { ...row, winnerId: 'd' }
        : row
    );
    const revised = tell({ ...data, playoffMatches: corrected });
    expect(revised?.titleRace).toBeNull();
    const changed = revised?.champions;
    expect(changed?.champions.map(({ teamId }) => teamId)).toEqual(['b', 'c']);
    expect(changed?.headline).not.toBe('Three ways to win it.');
  });

  it('counts an old title without calling it kept', () => {
    const story = tell({
      seasonStats: [
        champ('a', 's1', 'Competitive'),
        champ('b', 's2', 'Competitive'),
        champ('a', 's3', 'Competitive'),
      ],
    })?.champions;
    expect(story?.headline).toBe('Aces took the top title.');
    expect(story?.champions[0].note).toBe('2nd title on record');
  });

  it.each([
    ['a new division', 'Recreational', 'Intermediate'],
    ['a split division', 'Intermediate High', 'Intermediate High'],
    ['Hidden', 'Hidden', 'Hidden'],
    ['no division', null, null],
    ['a blank division', ' ', ' '],
  ])('never says kept for %s', (_name, before, after) => {
    const story = tell({
      seasonStats: [champ('a', 's2', before), champ('a', 's3', after)],
    })?.champions;
    expect(story?.champions[0].kept).toBe(false);
  });

  it('gives a Hidden or missing division no tag, puts it last and stays neutral', () => {
    const story = tell({
      seasonStats: [
        champ('a', 's3', 'Hidden2'),
        champ('b', 's3', null),
        champ('c', 's3', 'Recreational'),
      ],
    })?.champions;
    expect(story?.headline).toBe('Fall 2026 champions');
    expect(story?.champions.map(({ teamName, division }) => [teamName, division])).toEqual([
      ['Corn', 'Recreational'],
      ['Aces', null],
      ['Bags', null],
    ]);
  });

  it('puts the Competitive champion above Competitive Low', () => {
    const story = tell({
      seasonStats: [champ('a', 's3', 'Competitive Low'), champ('b', 's3', 'Competitive')],
    })?.champions;
    expect(story?.headline).toBe('Bags took the top title.');
    expect(story?.champions[0].teamName).toBe('Bags');
  });
});

describe('the top title', () => {
  /** One Competitive champion per season, oldest first. */
  const race = (winners: string[]) => {
    const seasons = winners.map((_, index) =>
      season(`t${index}`, `Season ${index + 1}`, `2025-01-${String(index + 1).padStart(2, '0')}`)
    );
    return tell({
      seasons,
      seasonStats: winners.map((teamId, index) => champ(teamId, `t${index}`, 'Competitive')),
    })?.titleRace;
  };

  it('asks who can stop a leader with half the titles who also won last', () => {
    const story = race(['a', 'b', 'a', 'b', 'c', 'a']);
    expect(story).toMatchObject({
      headline: 'Who can stop Aces?',
      summary: '3 of 6 Competitive titles.',
      breakers: 'Bags (Season 2, Season 4) and Corn (Season 5) broke the run.',
    });
    expect(story?.titles.map(({ broke }) => broke)).toEqual([
      false,
      true,
      false,
      true,
      true,
      false,
    ]);
  });

  it('names nobody when nobody broke the run', () => {
    expect(race(['a', 'a'])).toMatchObject({
      summary: '2 of 2 Competitive titles.',
      breakers: null,
    });
  });

  it.each([
    ['a tie for the lead', ['a', 'b', 'b', 'a']],
    ['a leader below half', ['a', 'b', 'c', 'd', 'a']],
    ['a leader who lost the last one', ['a', 'a', 'a', 'b']],
  ])('is an open race with %s', (_name, winners) => {
    const story = race(winners);
    expect(story?.headline).toBe('The race for the top title');
    expect(story?.breakers).toBeNull();
    expect(story?.titles.some(({ broke }) => broke)).toBe(false);
  });

  it('shows the last ten and says so when there are more', () => {
    const story = race(['b', ...Array.from({ length: 10 }, () => 'a')]);
    expect(story?.titles).toHaveLength(10);
    expect(story?.summary).toBe('10 of the last 10 Competitive titles.');
  });

  it('counts only seasons with exactly one Competitive champion', () => {
    const story = tell({
      seasons: [season('s0', 'Winter 2026', '2026-01-08'), S1, S2, S3],
      seasonStats: [
        champ('a', 's0', 'Competitive'),
        champ('b', 's1', 'Competitive Low'),
        champ('b', 's2', 'Competitive'),
        champ('c', 's2', 'Competitive'),
        champ('a', 's3', 'Competitive'),
      ],
    })?.titleRace;
    expect(story?.titles.map(({ seasonName }) => seasonName)).toEqual(['Winter 2026', 'Fall 2026']);
  });

  it('asks no "who can stop" when the last season had no Competitive champion', () => {
    const story = tell({
      seasonStats: [
        champ('a', 's1', 'Competitive'),
        champ('a', 's2', 'Competitive'),
        champ('b', 's3', 'Recreational'),
      ],
    })?.titleRace;
    expect(story?.headline).toBe('The race for the top title');
  });
});

describe('rivalries', () => {
  const lastRows = ['a', 'b', 'c', 'd', 'e'].map((id) => row(id, 's3', 'Competitive'));
  const pairsOf = (story: ReturnType<typeof tell>) =>
    story?.rivalries?.pairs.map(
      ({ first, second, firstWins, secondWins }) =>
        `${first.teamName} ${firstWins}-${secondWins} ${second.teamName}`
    );

  it('puts the smallest gap first, then the most matches, then the newest, then the name', () => {
    const story = tell({
      seasonStats: lastRows,
      regularMatches: [
        ...meetings('d', 'e', 6, 5),
        ...meetings('c', 'b', 5, 5, 's1'),
        ...meetings('c', 'a', 5, 5, 's2'),
        ...meetings('a', 'b', 7, 7),
      ],
    });
    expect(story?.rivalries?.headline).toBe('Dead even');
    expect(pairsOf(story)).toEqual(['Aces 7-7 Bags', 'Aces 5-5 Corn', 'Bags 5-5 Corn']);
  });

  it.each([
    [6, 5, 'Too close to call'],
    [5, 6, 'Too close to call'],
    [6, 4, 'The closest rivalries'],
  ])('heads a %i-%i lead rivalry "%s"', (first, second, headline) => {
    const story = tell({
      seasonStats: lastRows,
      regularMatches: meetings('a', 'b', first, second),
    });
    expect(story?.rivalries?.headline).toBe(headline);
    expect(story?.rivalries?.pairs[0].firstWins).toBe(6);
  });

  it('counts decided playoff matches, even with no season, but no tie and no bye', () => {
    const [tie] = meetings('a', 'b', 1, 0);
    const story = tell({
      seasonStats: lastRows,
      regularMatches: [...meetings('a', 'b', 5, 3), { ...tie, winnerId: null }],
      playoffMatches: [
        playoff('b', 'a', 'b'),
        playoff('b', 'a', 'b', 'no-such-bracket'),
        playoff('a', null, 'a'),
      ],
    });
    expect(pairsOf(story)).toEqual(['Aces 5-5 Bags']);
  });

  it('needs ten matches', () => {
    const story = tell({ seasonStats: lastRows, regularMatches: meetings('a', 'b', 5, 4) });
    expect(story?.rivalries).toBeNull();
  });

  it.each([
    ['Hidden', 'Hidden'],
    ['no', null],
    ['a blank', ''],
  ])('leaves out a team with %s division last season', (_name, division) => {
    const story = tell({
      seasonStats: [row('a', 's3', 'Competitive'), row('b', 's3', division)],
      regularMatches: meetings('a', 'b', 5, 5),
    });
    expect(story?.rivalries).toBeNull();
  });

  it('leaves out a team that did not play last season', () => {
    const story = tell({
      seasonStats: [row('a', 's3', 'Competitive'), row('b', 's2', 'Competitive')],
      regularMatches: meetings('a', 'b', 5, 5, 's2'),
    });
    expect(story?.rivalries).toBeNull();
  });
});

describe('numbers to beat', () => {
  it('names every joint holder of each number, Hidden teams too', () => {
    const numbers = tell({
      seasonStats: [
        row('a', 's2', 'Competitive', { matchWins: 9, powerScore: 0.926 }),
        row('b', 's3', 'Hidden', { matchWins: 9, powerScore: 0.5 }),
        row('c', 's3', 'Recreational', { matchWins: 2, powerScore: 0.926 }),
      ],
      // One stored time each, all won: a run of three for A and for B.
      regularMatches: [...meetings('a', 'd', 3, 0, 's2'), ...meetings('b', 'd', 3, 0)],
    })?.numbers;

    expect(
      numbers?.map(({ value, label, holders }) => [
        value,
        label,
        holders.map(({ team, seasonNames }) => `${team.teamName}, ${seasonNames}`),
      ])
    ).toEqual([
      ['3', 'Straight wins', ['Aces, Summer 2026', 'Bags, Fall 2026']],
      ['92.6', 'Power Score', ['Aces, Summer 2026', 'Corn, Fall 2026']],
      ['9', 'Match wins', ['Aces, Summer 2026', 'Bags, Fall 2026']],
    ]);
    expect(numbers?.[1].scope).toContain('under current weights');
    expect(numbers?.[2].scope).toContain('playoffs included');
  });
});

describe('a number one team holds twice', () => {
  it('names the team once with both seasons', () => {
    const numbers = tell({
      seasonStats: [
        row('a', 's1', 'Competitive', { matchWins: 16 }),
        row('a', 's3', 'Competitive', { matchWins: 16 }),
      ],
    })?.numbers;
    expect(numbers).toHaveLength(1);
    expect(numbers?.[0].holders).toMatchObject([{ seasonNames: 'Spring 2026, Fall 2026' }]);
  });
});

describe('Power Score gains', () => {
  const pair = (
    teamId: string,
    before: number | null,
    after: number | null,
    change: { from?: string; to?: string; oldWins?: number; newWins?: number } = {}
  ) => [
    row(teamId, 's2', change.from ?? 'Recreational', {
      powerScore: before,
      matchWins: change.oldWins ?? 8,
    }),
    row(teamId, 's3', change.to ?? 'Recreational', {
      powerScore: after,
      matchWins: change.newWins ?? 8,
      matchLosses: 1,
    }),
  ];

  it('shows the three biggest, as the difference of the two printed scores', () => {
    const gains = tell({
      seasonStats: [
        ...pair('a', 0.40049, 0.4506), // prints 40.0 -> 45.1: +5.1, not the raw +5.011
        ...pair('b', 0.4, 0.5),
        ...pair('c', 0.4, 0.45),
        ...pair('d', 0.4, 0.44),
      ],
    })?.gains;
    expect(gains?.map(({ team, gain }) => [team.teamName, gain])).toEqual([
      ['Bags', 10],
      ['Aces', 5.1],
      ['Corn', 5],
    ]);
    expect(gains?.[1]).toMatchObject({ before: '40.0', after: '45.1', record: '8–1' });
  });

  it.each([
    ['a drop', pair('a', 0.5, 0.4)],
    ['a gain that prints as zero', pair('a', 0.40001, 0.40002)],
    ['a team that moved division', pair('a', 0.4, 0.6, { to: 'Intermediate' })],
    ['a move the short label hides', pair('a', 0.4, 0.6, { to: 'Recreational High' })],
    ['a Hidden team', pair('a', 0.4, 0.6, { from: 'Hidden', to: 'Hidden' })],
    ['too few matches before', pair('a', 0.4, 0.6, { oldWins: 7 })],
    ['too few matches now', pair('a', 0.4, 0.6, { newWins: 6 })],
    ['no score before', pair('a', null, 0.6)],
    ['no score now', pair('a', 0.4, null)],
    ['a new team', pair('a', 0.4, 0.6).slice(1)],
  ])('leaves out %s', (_name, seasonStats) => {
    // A second team keeps both seasons in the league.
    const others = [row('e', 's2', 'Competitive'), row('e', 's3', 'Competitive')];
    expect(tell({ seasonStats: [...others, ...seasonStats] })?.gains).toEqual([]);
  });

  it('reads one stored division through its case and spaces', () => {
    const seasonStats = pair('a', 0.4, 0.5, {
      from: ' recreational high ',
      to: 'Recreational High',
    });
    expect(tell({ seasonStats })?.gains).toMatchObject([{ team: { teamId: 'a' }, gain: 10 }]);
  });
});

describe('third games', () => {
  /** Ten matches in a season, `third` of them with a third game. */
  const ten = (seasonId: string, third: number, division = 'Competitive') => [
    row('a', seasonId, division, { matchWins: 10, gameWins: 20 }),
    row('b', seasonId, division, { matchLosses: 10, gameWins: third }),
  ];

  it('counts the games the losers won, newest season first, Hidden rows too', () => {
    const story = tell({
      seasonStats: [...ten('s1', 5), ...ten('s2', 1), ...ten('s3', 3, 'Hidden')],
    });
    expect(story?.thirdGames).toMatchObject({
      headline: '30% went the distance',
      text: 'In Fall 2026, 3 of 10 matches went to a third game, the highest share since Spring 2026.',
      seasons: [
        { seasonName: 'Fall 2026', third: 3, matches: 10 },
        { seasonName: 'Summer 2026', third: 1, matches: 10 },
        { seasonName: 'Spring 2026', third: 5, matches: 10 },
      ],
    });
  });

  it.each([
    ['a record', [1, 2, 3], ', the highest share on record.'],
    ['the season before was level', [1, 3, 3], '.'],
    ['the season before had more', [1, 4, 3], '.'],
  ])('ends the sentence right when %s', (_name, counts, ending) => {
    const seasonStats = counts.flatMap((third, index) => ten(`s${index + 1}`, third));
    expect(tell({ seasonStats })?.thirdGames?.text).toBe(
      `In Fall 2026, 3 of 10 matches went to a third game${ending}`
    );
  });

  it('compares shares, not counts', () => {
    // Summer had more third games (6), but of more matches: 20% against 30%.
    const summer = [
      row('a', 's2', 'Competitive', { matchWins: 30, gameWins: 60 }),
      row('b', 's2', 'Competitive', { matchLosses: 30, gameWins: 6 }),
    ];
    const story = tell({ seasonStats: [...ten('s1', 5), ...summer, ...ten('s3', 3)] })?.thirdGames;
    expect(story?.text).toContain('the highest share since Spring 2026.');
  });

  it('claims no record from one season', () => {
    expect(tell({ seasonStats: ten('s3', 3) })?.thirdGames).toMatchObject({
      headline: '30% went the distance',
      text: 'In Fall 2026, 3 of 10 matches went to a third game.',
    });
  });

  it('leaves out a season with a tie or with impossible game counts', () => {
    const [tie] = meetings('a', 'b', 1, 0, 's3');
    const story = tell({
      seasonStats: [...ten('s1', 2), ...ten('s2', -4), ...ten('s3', 3)],
      regularMatches: [{ ...tie, winnerId: null }],
    })?.thirdGames;
    expect(story?.seasons.map(({ seasonName }) => seasonName)).toEqual(['Spring 2026']);
    // The last season is not in the list, so nothing is claimed about it.
    expect(story?.text).toBe('In Spring 2026, 2 of 10 matches went to a third game.');
  });

  it('leaves out a season with more third games than matches', () => {
    const story = tell({ seasonStats: [...ten('s2', 10), ...ten('s3', 11)] })?.thirdGames;
    // One for every match is still possible, so that season stays.
    expect(story?.seasons.map(({ seasonName }) => seasonName)).toEqual(['Summer 2026']);
    expect(story?.headline).toBe('100% went the distance');
  });
});
