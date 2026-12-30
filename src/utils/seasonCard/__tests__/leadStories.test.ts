import { describe, expect, it } from 'vitest';

import type { CardMatch, CardSeason } from '@/types/seasonCard';

import { cardPath, readMoment } from '../momentLink';
import { cardMessage, presentCard } from '../presentCard';
import {
  BRACKET,
  build,
  FALL,
  inBracket,
  keys,
  late,
  lead,
  match,
  option,
  source,
} from './cardFixture';

const REC = { champions: { t1: 'Recreational' } };
const THIRD = { playoffRank: 3 };
const { main } = BRACKET.brackets;
const FIVE = { brackets: { main: { ...main, seeds: { t1: 1, t2: 2, t3: 3, t4: 4, us: 5 } } } };

describe('third place after a losing regular season', () => {
  /** No win in four matches, then two wins on the way to the losers' final. */
  const run = () => [
    match('L 0-2 t1', 1),
    match('L 0-2 t2', 1, late(1)),
    match('L 1-2 t3', 8),
    match('L 0-2 t4', 8, late(8)),
    inBracket('W 2-0 t3', 'winners 1'),
    inBracket('L 0-2 t2', 'winners 2'),
    inBracket('W 2-1 t3', 'losers 3'),
    inBracket('L 0-2 t2', 'losers 4'),
  ];
  const buildRun = (matches: CardMatch[], season: Partial<CardSeason> = THIRD) =>
    build(source(matches, FIVE, season));

  it('leads with the two halves, and hides no loss', () => {
    const matches = run();
    const card = buildRun(matches);
    const story = lead(card);
    expect(story).toMatchObject({
      key: 'third-place',
      headline: '0–4 going in. Third place coming out.',
      text: 'Corn Kitties beat Double Trouble 2–0 and 2–1 in the playoffs and finished third of five.',
      share: 'Two playoff wins, over Double Trouble.',
      link: { label: 'See the bracket' },
    });
    const { strip, record } = presentCard(card, story);
    expect(strip?.spoken).toBe(
      'Regular season by date: loss, loss, loss, loss. Playoffs: win (this one), loss, win (this one), loss.'
    );
    expect(record).toContainEqual(['All', '2–6']);
  });

  it('keeps the facts a player could pick before', () => {
    expect(keys(buildRun(run()))).toEqual(
      expect.arrayContaining(['record', 'first-meeting', 'repeat', 'opening-night'])
    );
  });

  it('needs no scores in the words when every win was a sweep of another team', () => {
    const matches = run();
    Object.assign(matches[6], { opponentId: 't4', games: [2, 0] });
    expect(lead(buildRun(matches)).text).toMatch(/^Corn Kitties swept Double Trouble and Smooth/u);
  });

  it.each<[string, (matches: CardMatch[]) => Partial<CardSeason> | void]>([
    ['the stored place is another one', () => ({ playoffRank: 4 })],
    [
      'the last loss was not in the losers’ final',
      (m) => void m.splice(6, 2, inBracket('L 0-2 t2', 'losers 3')),
    ],
    ['a playoff score is not stored', (m) => void (m[4].games = null)],
    ['rows are missing', () => ({ ...THIRD, matchLosses: 9 })],
    [
      'the regular season was not a losing one',
      (m) => m.slice(0, 2).forEach((entry) => Object.assign(entry, { result: 'W', games: [2, 0] })),
    ],
  ])('says nothing about it when %s', (_why, change) => {
    const matches = run();
    const season = change(matches) ?? THIRD;
    expect(keys(buildRun(matches, season))).not.toContain('third-place');
  });
});

describe('a season that turned after a bad start', () => {
  const start = () => [1, 2, 3, 4].map((night) => match('L 0-2 t2', night));
  const wins = (count: number) =>
    Array.from({ length: count }, (_, index) =>
      match(index % 2 ? 'W 2-1 t3' : 'W 2-0 t4', 8 + index)
    );

  it('leads with it when the record came back to even', () => {
    const [a, b, ...more] = wins(4);
    const card = build(
      source([
        ...start(),
        a,
        b,
        match('L 0-2 t3', 20),
        ...more.slice(0, 1),
        match('W 2-0 t2', 24),
        match('W 2-0 t2', 25),
      ])
    );
    expect(lead(card)).toMatchObject({
      key: 'turnaround',
      headline: '0–4 to start. 5–5 at the end.',
      text: 'The first win came in match five. From there Corn Kitties went 5–1.',
      mark: 'First win',
    });
    expect(presentCard(card, lead(card)).number).toBe('First win: match 5 of 10, regular season');
    // The first win is still there to pick.
    expect(keys(card)).toContain('first-win');
  });

  it('keeps the first win in front when the season stayed a losing one', () => {
    const card = build(source([...start(), ...wins(2)]));
    expect(keys(card)).not.toContain('turnaround');
    expect(card.lead).toBe('first-win');
  });
});

describe('a run of wins', () => {
  const five = (from = 1) =>
    Array.from({ length: 5 }, (_, index) => match(`W 2-0 t${(index % 4) + 1}`, from + index));

  it.each<[string, () => CardMatch[], string]>([
    ['at the start', () => [...five(), match('L 0-2 t2', 20)], '5–0 to start the season.'],
    [
      'at the end',
      () => [match('L 0-2 t2', 1), ...five(5)],
      'Won the last five of the regular season.',
    ],
    [
      'between two losses',
      () => [match('L 0-2 t2', 1), ...five(5), match('L 0-2 t2', 20)],
      'Five wins in a row.',
    ],
  ])('says where it stood: %s', (_where, matches, headline) => {
    expect(lead(build(source(matches())))).toMatchObject({ key: 'streak', headline });
  });

  it('names the later champion that it included', () => {
    const card = build(source([...five(), match('L 0-2 t2', 20)], REC));
    expect(lead(card).text).toBe(
      'The run went from October 1 to October 5. It included a win over Hole Enchilada Dogs, later the Recreational champions.'
    );
  });

  it.each<[string, (matches: CardMatch[]) => unknown]>([
    ['a match has no date', (m) => (m[5].date = null)],
    ['two matches share one time', (m) => (m[1].date = m[0].date)],
    ['one of them was lost', (m) => Object.assign(m[2], { result: 'L', games: [0, 2] })],
  ])('makes no claim when %s', (_why, change) => {
    const matches = [...five(), match('L 0-2 t2', 20)];
    change(matches);
    expect(keys(build(source(matches)))).not.toContain('streak');
  });
});

describe('the close losses of a losing season', () => {
  const close = (count: number) =>
    Array.from({ length: count }, (_, index) => match(`L 1-2 t${(index % 4) + 1}`, 5 + index));

  it('counts them beside all the losses', () => {
    const card = build(source([match('W 2-0 t1', 1), match('L 0-2 t3', 2), ...close(5)], REC));
    expect(lead(card)).toMatchObject({
      key: 'close-losses',
      headline: 'One game short, five times.',
      text: 'Corn Kitties lost six matches. Five of them went to Game 3.',
    });
  });

  it('is no story for a winning team, for four, or beside a loss with no score', () => {
    const wins = Array.from({ length: 6 }, (_, index) => match('W 2-0 t2', 12 + index));
    const unknown = match('L 0-2 t3', 2, { games: null });
    for (const matches of [[...close(5), ...wins], close(4), [unknown, ...close(5)]]) {
      expect(keys(build(source(matches)))).not.toContain('close-losses');
    }
  });
});

describe('every match with the later champions', () => {
  const SUMMER = { ...FALL, id: 'summer', name: 'Summer 2026', startDate: '2026-07-01' };
  const before = (text: string) => match(text, 1, { seasonId: 'summer' });
  const buildBoth = (past: CardMatch[], totals: Partial<CardSeason> = { matchWins: 1 }) => {
    const input = source([...past, match('W 2-1 t1', 14), match('L 0-2 t2', 20)], REC);
    return build({ ...input, seasons: [...input.seasons, { ...SUMMER, ...totals }] });
  };

  it('counts the wins over two seasons, and says how far the count goes', () => {
    const card = buildBoth([before('W 2-0 t1')]);
    expect(lead(card)).toMatchObject({
      key: 'champions-series',
      headline: 'Played the Recreational champions twice. Won twice.',
      text: 'Every match on record up to Fall 2026: Corn Kitties beat Hole Enchilada Dogs 2–0 in Summer 2026 and 2–1 on October 14. Hole Enchilada Dogs went on to win the Recreational title.',
    });
    expect(keys(card)).toContain('champions');
  });

  it.each<[string, CardMatch[], Partial<CardSeason>?]>([
    ['an earlier one was lost', [before('L 0-2 t1')], { matchLosses: 1 }],
    ['an earlier season is not whole', [before('W 2-0 t1')], { matchWins: 1, matchLosses: 3 }],
    ['they never met before', [before('W 2-0 t2')]],
    [
      'a match belongs to no season',
      [before('W 2-0 t1'), match('W 2-0 t2', 1, { seasonId: null })],
    ],
    [
      'a loss belongs to a season with no record of the team',
      [before('W 2-0 t1'), match('L 0-2 t1', 1, { seasonId: 'spring' })],
    ],
  ])('tells this season only when %s', (_why, past, totals) => {
    expect(buildBoth(past, totals).lead).toBe('champions');
  });
});

describe('the choice of the first story', () => {
  const night = (count: number) =>
    Array.from({ length: count }, (_, index) =>
      match('W 2-0 t2', 8, { date: `2026-10-09T0${index}:30:00+00:00` })
    );
  const overDogs = () => match('W 2-0 t1', 15);
  const loss = () => match('L 0-2 t3', 22);

  it('puts three wins of one night over one win, and one win over the usual two', () => {
    expect(build(source([...night(3), loss(), overDogs()], REC)).lead).toBe('night-2026-10-08');
    expect(build(source([...night(2), loss(), overDogs()], REC)).lead).toBe('champions');
  });

  it('says that all of a night were sweeps', () => {
    expect(lead(build(source(night(3)))).headline).toBe('Three matches, three sweeps.');
  });

  it('is the same for the same results in any order of rows', () => {
    const matches = [...night(2), loss(), overDogs()];
    expect(build(source([...matches].reverse(), REC)).lead).toBe(build(source(matches, REC)).lead);
  });

  it('opens a pinned story also when another one leads now', () => {
    const card = build(source([...night(3), loss(), overDogs()], REC));
    for (const pinned of card.options) {
      const params = new URLSearchParams(cardPath('us', card, pinned).split('?')[1]);
      const linked = { key: params.get('moment') ?? '', event: params.get('event') };
      expect(readMoment(card, linked)).toEqual({ option: pinned, change: null });
    }
    expect(readMoment(card, null).option.key).toBe('night-2026-10-08');
  });

  it('ties the winning run to its first match, also with no score, but never to a hidden team', () => {
    const run = [1, 2, 3, 4, 5].map((day) => match('W 2-0 t1', day));
    run[0].games = null;
    const eventOfRun = () => option(build(source([...run, match('L 0-2 t2', 8)])), 'streak').event;
    expect(eventOfRun()).toBe(run[0].id.slice(0, 8));
    run[0].opponentId = null;
    expect(eventOfRun()).toBeUndefined();
  });

  it('keeps the plain record in front of a season with no story', () => {
    const card = build(source([match('L 0-2 t2', 1), match('W 2-1 t3', 8), match('L 0-2 t4', 15)]));
    expect(card.lead).toBe('record');
    expect(cardMessage(presentCard(card, option(card, 'record')))).toContain('1–2 in Fall 2026.');
  });

  it('can name each of these stories after a correction took it away', () => {
    const start = [1, 2, 3, 4].map((day) => match('L 1-2 t2', day));
    const five = [8, 9, 10, 11, 12].map((day) => match('W 2-0 t1', day));
    const cards = [
      build(source([...start, ...five], REC)),
      build(source([...start, match('L 1-2 t2', 5)])),
    ];
    const empty = build(source(start, {}, { matchLosses: 9 }));
    const told = cards.flatMap((card) => card.options).filter(({ evidence }) => evidence);
    expect(told.map(({ key }) => key)).toEqual(
      expect.arrayContaining(['turnaround', 'streak', 'close-losses'])
    );
    for (const { key, label } of told.filter(({ key: name }) => !name.startsWith('night-'))) {
      expect(readMoment(empty, { key, event: null }).change).toContain(`“${label}”`);
    }
    for (const [key, label] of [
      ['third-place', 'The way to third place'],
      ['champions-series', 'Every match with the champions'],
    ]) {
      expect(readMoment(empty, { key, event: null }).change).toContain(`“${label}”`);
    }
  });
});
