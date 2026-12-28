import { describe, expect, it } from 'vitest';

import type { CardMatch, CardSeason, SeasonCardSource } from '@/types/seasonCard';

import { buildSeasonCard, type CardTeam, type SeasonCard } from '../buildSeasonCard';
import { cardMessage, cardPath, matchNumber, patternInWords } from '../cardText';

const FALL: CardSeason = {
  id: 'fall',
  name: 'Fall 2026',
  startDate: '2026-10-01',
  isOver: true,
  divisionName: 'Recreational',
  matchWins: 0,
  matchLosses: 0,
  playoffRank: null,
  isChampion: false,
  isRunnerUp: false,
};

const TEAMS: CardTeam[] = [
  'Corn Kitties',
  'Hole Enchilada Dogs',
  'Sha-Bags',
  'Double Trouble',
  'Smooth Sliders',
].map((name, index) => ({
  id: index === 0 ? 'us' : `t${index}`,
  name,
  logoUrl: null,
  isListed: true,
}));

const DOGS = 't1';

/** 'W 2-0 t1' on a night in October (8:30 PM league time), or in the playoffs. */
let nextId = 0;
const match = (text: string, night: number | null, extra: Partial<CardMatch> = {}): CardMatch => {
  const [result, score, opponentId] = text.split(' ');
  const [us, them] = score.split('-').map(Number);
  nextId += 1;
  return {
    id: `m${nextId}`,
    seasonId: 'fall',
    opponentId,
    result: result as CardMatch['result'],
    games: [us, them],
    date: night === null ? null : `2026-10-${String(night + 1).padStart(2, '0')}T00:30:00+00:00`,
    playoff: night === null ? { group: 'winners', round: 1, isFinal: false } : null,
    ...extra,
  };
};
const late = (night: number) => ({
  date: `2026-10-${String(night + 1).padStart(2, '0')}T01:00:00+00:00`,
});

/** A source whose stored totals agree with its matches, unless `season` says otherwise. */
const source = (
  matches: CardMatch[],
  rest: Partial<SeasonCardSource> = {},
  season: Partial<CardSeason> = {}
): SeasonCardSource => {
  const mine = matches.filter((entry) => entry.seasonId === 'fall');
  const chosen = {
    ...FALL,
    matchWins: mine.filter((entry) => entry.result === 'W').length,
    matchLosses: mine.filter((entry) => entry.result === 'L').length,
    ...season,
  };
  return {
    seasons: [chosen],
    season: chosen,
    matches,
    champions: {},
    droppedOut: [],
    editions: [],
    ...rest,
  };
};

const build = (input: SeasonCardSource, teams = TEAMS): SeasonCard => {
  const result = buildSeasonCard(input, 'us', teams);
  if (result.kind !== 'card') throw new Error(result.kind);
  return result.card;
};
const keys = (card: SeasonCard) => card.options.map((option) => option.key);
const option = (card: SeasonCard, key: string) => {
  const found = card.options.find((entry) => entry.key === key);
  if (!found) throw new Error(`no ${key} in ${keys(card).join(', ')}`);
  return found;
};

const kittiesRegular = () => [
  match('L 0-2 t2', 1),
  match('L 0-2 t3', 1, late(1)),
  match('L 1-2 t4', 8),
  match('L 0-2 t2', 8, late(8)),
  match('W 2-0 t1', 15),
  match('L 0-2 t3', 15, late(15)),
];
const rematch = () => match('L 0-2 t1', null);
const REC_CHAMPION = { champions: { [DOGS]: 'Recreational' } };

describe('the fifth-place team', () => {
  const card = build(
    source([...kittiesRegular(), rematch()].reverse(), REC_CHAMPION, { playoffRank: 5 })
  );

  it('leads with the first win and keeps the full record beside it', () => {
    expect(card).toMatchObject({
      total: '1–6',
      parts: { regular: '1–5', playoffs: '0–1' },
      finish: '5th in the playoffs',
    });
    expect(keys(card)).toEqual(['first-win', 'first-win-ours', 'record']);
    expect(card.options[0]).toMatchObject({
      headline: 'The first win was a sweep.',
      text: 'After four losses, Corn Kitties beat Hole Enchilada Dogs 2–0 on October 15. Hole Enchilada Dogs went on to win the Recreational title.',
      link: { label: 'Open the series', to: '/compare?team1=us&team2=t1' },
    });
    expect(option(card, 'first-win-ours').headline).toBe('Our first win? We swept the champs.');
    expect(option(card, 'record').text).toBe(
      'Corn Kitties finished 1–6: 1–5 in the regular season and 0–1 in the playoffs.'
    );
  });

  it('draws the season in the order it was played, with the same in words', () => {
    const [first] = card.options;
    expect(card.matches.map(({ result }) => result).join('')).toBe('LLLLWLL');
    expect(patternInWords(card.matches, first.matchIds)).toBe(
      'Regular season by date: loss, loss, loss, loss, win (this one), loss. Playoffs: loss.'
    );
    expect(matchNumber(card, first)).toBe('Match 5 of 6 · regular season');
    expect(matchNumber(card, option(card, 'record'))).toBeNull();
  });

  it('gives words to paste and an address that outlives the team name', () => {
    expect(cardMessage(card, card.options[0]).split('\n')).toEqual([
      'Corn Kitties · Fall 2026',
      'The first win was a sweep.',
      card.options[0].text,
      'Record: Regular 1–5, Playoffs 0–1, All 1–6.',
    ]);
    expect(cardPath('us', card, card.options[0])).toBe('/teams/us?card=fall&moment=first-win');
  });
});

describe('the words follow the results', () => {
  it('says nothing about champions before one is confirmed', () => {
    const card = build(source([...kittiesRegular(), rematch()]));
    expect(keys(card)).toEqual(['first-win', 'record']);
    expect(card.options[0].text).not.toContain('title');
  });

  it('drops the sweep when the score is corrected', () => {
    const matches = kittiesRegular();
    matches[4].games = [2, 1];
    const card = build(source(matches, REC_CHAMPION));
    expect(card.options.map(({ headline }) => headline)).toEqual([
      'First win, match five.',
      'Our first win? We beat the champs.',
      '1–5 in Fall 2026.',
    ]);
  });

  it('drops the moment when the win becomes a loss', () => {
    const matches = kittiesRegular();
    matches[4].result = 'L';
    expect(keys(build(source(matches, REC_CHAMPION)))[0]).toBe('record');
  });

  it.each<[string, (matches: CardMatch[]) => Partial<SeasonCardSource>]>([
    ['the opponent dropped out that season', () => ({ ...REC_CHAMPION, droppedOut: [DOGS] })],
    ['the opponent is missing', (matches) => ((matches[4].opponentId = null), REC_CHAMPION)],
    ['the opponent has no team row', (matches) => ((matches[4].opponentId = 'gone'), {})],
    ['the score was not stored', (matches) => ((matches[4].games = null), REC_CHAMPION)],
  ])('names no first win when %s, and still counts it', (_why, change) => {
    const matches = kittiesRegular();
    const card = build(source(matches, change(matches)));
    expect(keys(card)).not.toContain('first-win');
    expect(card.total).toBe('1–5');
    expect(JSON.stringify(card.options)).not.toContain('Dogs');
  });

  it('numbers no match, and calls none the first, when two share one stored time', () => {
    const matches = kittiesRegular();
    matches[5].date = matches[4].date;
    const card = build(source(matches, REC_CHAMPION));
    expect(keys(card)).toEqual(['champions', 'champions-ours', 'record']);
    expect(card.options[0].headline).toBe('Corn Kitties swept the Recreational champions.');
    expect(matchNumber(card, card.options[0])).toBeNull();
  });

  it('prints only the stored total when the rows do not add up to it', () => {
    const card = build(source(kittiesRegular(), REC_CHAMPION, { matchLosses: 9 }));
    expect(card).toMatchObject({ total: '1–9', parts: null, matches: [] });
    expect(keys(card)).toEqual(['record']);
    expect(card.options[0].text).toBe('Corn Kitties finished 1–9, playoffs included.');
  });

  it('makes no card while the season or its playoffs are open, or with nothing played', () => {
    const open = source(kittiesRegular(), {}, { isOver: false });
    expect(buildSeasonCard(open, 'us', TEAMS)).toEqual({ kind: 'open', seasonName: 'Fall 2026' });
    expect(buildSeasonCard(source([]), 'us', TEAMS)).toEqual({ kind: 'none' });
    expect(buildSeasonCard({ ...open, season: null }, 'us', TEAMS)).toEqual({ kind: 'none' });
  });
});

describe('other seasons need other words', () => {
  it('counts Game 3 matches only when the team won every one', () => {
    const matches = [
      match('W 2-1 t1', 1),
      match('W 2-1 t2', 8),
      match('L 0-2 t3', 15),
      match('W 2-1 t4', 22),
    ];
    const card = build(source(matches));
    expect(card.options[0]).toMatchObject({
      key: 'game-3',
      headline: '3–0 when it went to Game 3.',
      treatment: 'ledger',
      matchIds: [matches[0].id, matches[1].id, matches[3].id],
    });
    expect(keys(build(source([...matches, match('L 1-2 t1', 29)])))).not.toContain('game-3');
  });

  it('tells one night when every match of it was won', () => {
    const matches = [
      match('L 0-2 t1', 1),
      match('W 2-1 t2', 8),
      match('W 2-1 t3', 8, late(8)),
      match('W 2-0 t4', 15),
      match('L 0-2 t1', 15, late(15)),
    ];
    expect(build(source(matches)).options[0]).toMatchObject({
      key: 'night-2026-10-08',
      headline: 'Two matches, both won 2–1.',
      text: 'Corn Kitties beat Sha-Bags 2–1 and Double Trouble 2–1 on October 8.',
    });
  });

  describe('a title', () => {
    const final = (text: string, round: number) =>
      match(text, null, { playoff: { group: 'finals', round, isFinal: true } });
    const champion = { isChampion: true, playoffRank: 1 };
    const title = (id: string, startDate: string, divisionName: string): CardSeason => ({
      ...FALL,
      id,
      startDate,
      divisionName,
      isChampion: true,
    });

    it('counts the titles of that division up to that season, never later ones', () => {
      const base = source([final('W 2-0 t1', 1), final('W 2-0 t1', 2)], {}, champion);
      const seasons = [
        title('winter', '2027-01-07', 'Recreational'),
        ...base.seasons,
        title('summer', '2026-06-18', 'Competitive'),
        title('spring', '2026-04-23', 'Recreational'),
      ];
      expect(build({ ...base, seasons }).options[0]).toMatchObject({
        headline: '2nd Recreational title.',
        text: 'Corn Kitties beat Hole Enchilada Dogs 2–0 and 2–0 in the Fall 2026 finals.',
        treatment: 'title',
      });
    });

    it('names no final it cannot prove', () => {
      const lostOne = source([final('L 0-2 t1', 1), final('W 2-0 t1', 2)], {}, champion);
      expect(build(lostOne).options[0].text).toBe(
        'Corn Kitties won the Recreational title in Fall 2026.'
      );
      const unscored = source([final('L 0-2 t1', 1), final('W 2-1 t1', 2)], {}, champion);
      unscored.matches[0].games = null;
      expect(build(unscored).options[0].text).not.toContain('beat');
    });
  });

  it('offers facts, never praise, to a team without a win', () => {
    const before = match('L 0-2 t2', 1, { seasonId: 'spring' });
    const input = source([
      before,
      match('L 0-2 t2', 1),
      match('L 1-2 t3', 1, late(1)),
      match('L 0-2 t2', 8),
    ]);
    const spring = { ...FALL, id: 'spring', startDate: '2026-04-23', matchLosses: 1 };
    const card = build({ ...input, seasons: [...input.seasons, spring] });
    expect(card.options.map(({ headline }) => headline)).toEqual([
      '0–3 in Fall 2026.',
      'First time against Double Trouble.',
      'Two matches with Sha-Bags.',
      'First night: October 1.',
    ]);
  });
});

describe('what the stored rows cannot prove is not said', () => {
  const winless = () => [match('L 0-2 t2', 1), match('L 1-2 t3', 8), match('L 0-2 t2', 15)];
  const withSeason = (input: SeasonCardSource, extra: Partial<CardSeason>) => ({
    ...input,
    seasons: [...input.seasons, { ...FALL, id: 'spring', startDate: '2026-04-23', ...extra }],
  });

  it('says "first time" only when every earlier season is fully on record', () => {
    expect(keys(build(source(winless())))).toContain('first-meeting');
    // Totals with no match rows: they may have met then.
    expect(keys(build(withSeason(source(winless()), { matchLosses: 4 })))).not.toContain(
      'first-meeting'
    );
  });

  it('skips a team it met before with no stored score, and does not miscount it', () => {
    const matches = winless();
    matches[0].games = null;
    const card = build(source(matches));
    expect(option(card, 'first-meeting').headline).toBe('First time against Double Trouble.');
    expect(keys(card)).not.toContain('repeat');
  });

  it('gives no place in the season when one match has no date', () => {
    const matches = kittiesRegular();
    matches[5].date = null;
    const card = build(source(matches, REC_CHAMPION));
    expect(keys(card)).not.toContain('first-win');
    expect(matchNumber(card, card.options[0])).toBeNull();
  });

  it('calls nobody "the" champions when two brackets share a tier', () => {
    const champions = { [DOGS]: 'Intermediate 1', other: 'Intermediate 2' };
    const matches = [match('L 0-2 t2', 1), match('W 2-0 t1', 8)];
    expect(build(source(matches, { champions })).options[0]).toMatchObject({
      headline: 'Corn Kitties swept a division champion.',
      text: 'Corn Kitties beat Hole Enchilada Dogs 2–0 on October 8. Hole Enchilada Dogs went on to win a division title.',
    });
  });

  it('claims no title when the stored place is not first', () => {
    const input = source(kittiesRegular(), {}, { isChampion: true, playoffRank: 3 });
    expect(keys(build(input))).not.toContain('title');
  });

  it('counts no titles when an earlier one has no known division', () => {
    const input = source(kittiesRegular(), {}, { isChampion: true, playoffRank: 1 });
    const card = build(withSeason(input, { isChampion: true, divisionName: null }));
    expect(card.options[0].headline).toBe('Recreational champions.');
  });

  it('tells a tie apart from the record', () => {
    const card = build(source([match('L 0-2 t2', 1), match('T 1-1 t3', 8)]));
    expect(option(card, 'record').text).toBe(
      'Corn Kitties finished 0–1 in the regular season. Ties, not in the record: 1.'
    );
  });
});

describe('published recaps', () => {
  const edition = {
    seasonSlug: 'fall-2026',
    weekNumber: 3,
    weekStartIso: '2026-10-15T04:00:00.000Z',
    weekEndIso: '2026-10-22T04:00:00.000Z',
    line: 'A first win, and it was a sweep.',
    names: { us: 'Corn Kitties', [DOGS]: 'Hole Enchilada Dogs' },
  };

  it('offers the approved line, with a link to its recap and that week’s matches', () => {
    const matches = kittiesRegular();
    const card = build(source(matches, { editions: [edition] }));
    expect(option(card, 'week-3')).toMatchObject({
      text: edition.line,
      matchIds: [matches[4].id, matches[5].id],
      link: { label: 'Week 3 recap', to: '/recap/fall-2026/week-3' },
    });
    expect(keys(build(source(matches)))).not.toContain('week-3');
  });

  it('keeps the names as printed when a team is renamed later', () => {
    const renamed = TEAMS.map((team) => ({ ...team, name: `New ${team.name}` }));
    const card = build(source(kittiesRegular(), { editions: [edition] }), renamed);
    expect(card).toMatchObject({ teamName: 'Corn Kitties', nameToday: 'New Corn Kitties' });
    expect(card.options[0].text).toContain('beat Hole Enchilada Dogs');
  });
});

it('links to no series when either team is not listed on Compare', () => {
  const teams = TEAMS.map((team) => ({ ...team, isListed: team.id !== DOGS }));
  expect(build(source(kittiesRegular(), REC_CHAMPION), teams).options[0].link).toBeNull();
});

describe('a regular-season match with no stored date', () => {
  const noDate = { date: null };

  it('still tells the win over the champions, without a day', () => {
    const matches = [match('W 2-0 t1', 1, noDate), match('L 0-2 t2', 8), match('L 1-2 t3', 15)];
    expect(option(build(source(matches, REC_CHAMPION)), 'champions').text).toBe(
      'Corn Kitties beat Hole Enchilada Dogs 2–0 in the regular season. Hole Enchilada Dogs went on to win the Recreational title.'
    );
  });

  it('still tells a repeat opponent, with a day only where one is stored', () => {
    const matches = [match('L 0-2 t1', 1, noDate), match('L 1-2 t1', 8)];
    expect(option(build(source(matches)), 'repeat').text).toBe(
      'Corn Kitties met Hole Enchilada Dogs two times in Fall 2026: 0–2 in the regular season and 1–2 on October 8.'
    );
  });
});
